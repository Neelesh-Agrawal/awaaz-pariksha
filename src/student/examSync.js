// Connects the exam engine to a joined test (see StudentHome): loads the teacher's paper, uses
// the server's clock, saves the answers online as the student goes (debounced), restores them
// after a crash or on another device, stops the exam when time is up (no "no"), and seals the
// answers on submit, reading the seal code aloud. Practice (/practice) stays fully offline.
import { MODE } from '../lib/engine.js';
import { getStudentBackend, loadSession, saveSession, secondsLeft, loadPracticePaper } from '../lib/student/session.js';
import { attachRecorder } from './recorder.js';

const SAVE_DELAY_MS = 1500;
const HARD_STOP_GRACE_MS = 15000;
const SENDING = { 'en-IN': 'Submitting your answers.', 'hi-IN': 'आपके जवाब जमा हो रहे हैं।', 'ta-IN': 'உங்கள் பதில்கள் சமர்ப்பிக்கப்படுகின்றன.' };
const THANKS = { 'en-IN': 'Your answers are submitted. Thank you.', 'hi-IN': 'आपके जवाब जमा हो गए। धन्यवाद।', 'ta-IN': 'உங்கள் பதில்கள் சமர்ப்பிக்கப்பட்டன. நன்றி.' };
const OFFLINE_END = { 'en-IN': 'Your answers are saved on this device. Please tell your teacher. Thank you.', 'hi-IN': 'आपके जवाब इस डिवाइस पर सेव हैं। कृपया अपने टीचर को बताइए। धन्यवाद।', 'ta-IN': 'உங்கள் பதில்கள் இந்த சாதனத்தில் சேமிக்கப்பட்டன. உங்கள் ஆசிரியரிடம் சொல்லுங்கள். நன்றி.' };
/** The paper in the student's language, when the teacher's paper has a version in it. */
const questionsIn = (s, lang) => {
  const tr = lang && s.translations?.[lang];
  if (!tr || tr.length !== s.questions?.length) return s.questions;
  return s.questions.map((q, i) => ({ ...q, text: tr[i].text || q.text, options: tr[i].options?.length === (q.options || []).length ? tr[i].options : q.options }));
};

export function attachTestSession(engine, path = window.location.pathname) {
  const s = loadSession();

  if (path.startsWith('/practice')) {
    // A practice paper from the teacher (opened from the Practice tab), else the built-in one.
    const p = loadPracticePaper();
    if (p?.questions?.length) {
      if (engine.state.setup.practiceCode !== p.code) {
        engine.applySetup({ title: `Practice: ${p.title}`, questions: p.questions, durationMin: 0, lang: p.language });
        engine.reset();
        engine.set({ setup: { ...engine.state.setup, practiceCode: p.code } });
      }
      // From the student's own class practice list: when they submit, the teacher gets a copy.
      if (p.who?.attempt_id && p.who.token && p.code) {
        let sent = engine.state.submitted;
        const off = engine.subscribe(() => {
          if (sent || !engine.state.submitted) return;
          sent = true;
          off();
          getStudentBackend()
            .then((b) => (b.practiceSubmit ? b.practiceSubmit(p.who.attempt_id, p.who.token, p.code, { answers: engine.state.answers, choices: engine.state.choices }) : null))
            .then((r) => engine.set({ practiceSent: r?.ok ? 'sent' : 'local' }))
            .catch(() => engine.set({ practiceSent: 'failed' }));
        });
      }
    } else if (engine.state.setup.attemptId || engine.state.setup.practiceCode) {
      engine.applySetup({});
    }
    return null;
  }
  if (!path.startsWith('/exam') || !s?.attempt_id || !s.token) return null;

  if (engine.state.setup.attemptId !== s.attempt_id) {
    // The language the student chose on the home screen carries into the test.
    let homeLang = null;
    try {
      homeLang = localStorage.getItem('awaazPariksha.homeLang');
    } catch {
      /* ignore */
    }
    engine.applySetup({ title: s.title, questions: questionsIn(s, homeLang), durationMin: s.duration_min, extraTime: s.extra_time, lang: homeLang || s.language || 'en-IN' });
    // A different attempt (another student on this device, or a new test with the same paper):
    // start from a clean answer sheet. The server copy, if any, is restored below.
    engine.reset();
    engine.set({ setup: { ...engine.state.setup, attemptId: s.attempt_id } });
  }

  let clock = { started_at: s.started_at, server_now: s.server_now, total_minutes: s.total_minutes, fetchedAt: s.fetchedAt || Date.now() };
  const fixTimer = () => {
    const left = secondsLeft(clock, Date.now(), clock.fetchedAt);
    if (left !== null && engine.state.started) engine.set({ timerEndsAt: Date.now() + left * 1000 });
  };
  const startExam = engine.startExam.bind(engine);
  engine.startExam = () => {
    startExam();
    fixTimer();
  };

  // Submitting a joined test: no "print the answer sheet" talk; the server seals it next.
  engine.doSubmit = () => {
    const submittedAt = new Date().toISOString();
    engine.set({ submitted: true, submittedAt, confirm: null, edit: null, pending: null });
    engine.log('exam_submitted', {}, null);
    engine.say(SENDING[engine.state.lang] || SENDING['en-IN'], MODE.SUBMITTED);
  };
  const micOffAfterSpeech = () => {
    const off = () => {
      if (engine.state.mode === MODE.SPEAKING) return setTimeout(off, 300);
      try {
        engine.io.stopListening();
      } catch {
        /* ignore */
      }
      engine.set({ micOff: true });
    };
    setTimeout(off, 600);
  };

  // A submitted test cannot be wiped and taken again on this device.
  const reset = engine.reset.bind(engine);
  engine.reset = () => {
    if (engine.state.submitted) return;
    reset();
  };

  let backend = null;
  let lastSaved = '';
  let timer = null;
  let sealing = false;
  // Words the recogniser was unsure of, so the teacher knows where to listen.
  const doubts = () =>
    engine.state.log
      .filter((x) => x.type === 'dictation_chunk' && x.doubt)
      .slice(-80)
      .map((x) => ({ q: x.q, text: x.text, conf: x.confidence, words: x.doubt.words, heardAs: x.doubt.heardAs }));
  const snapshot = () => ({ answers: engine.state.answers, choices: engine.state.choices, current: engine.state.current, doubts: doubts() });

  const save = () => {
    timer = null;
    if (!backend || engine.state.submitted) return;
    const snap = snapshot();
    const key = JSON.stringify([snap.answers, snap.choices]);
    if (key === lastSaved) return;
    backend
      .event(s.attempt_id, s.token, 'answers', snap)
      .then(() => {
        lastSaved = key;
        engine.set({ syncStatus: 'saved' });
      })
      .catch((e) => {
        engine.set({ syncStatus: 'offline' });
        if (/time is up/i.test(e.message) && !engine.state.submitted) engine.doSubmit();
      });
  };

  const seal = (tries = 0) => {
    backend
      .submit(s.attempt_id, s.token, snapshot())
      .then((r) => {
        saveSession({ ...s, submitted: true, seal: r.seal, receipt: r.receipt || null });
        engine.set({ seal: r.seal });
        // The end: a short thank-you, then the microphone goes off. The seal stays on screen.
        engine.say(THANKS[engine.state.lang] || THANKS['en-IN'], MODE.SUBMITTED);
        micOffAfterSpeech();
      })
      .catch(() => {
        if (tries < 5) setTimeout(() => seal(tries + 1), 4000);
        else {
          engine.say(OFFLINE_END[engine.state.lang] || OFFLINE_END['en-IN'], MODE.SUBMITTED);
          micOffAfterSpeech();
        }
      });
  };

  engine.subscribe(() => {
    const st = engine.state;
    if (!backend) return;
    if (st.submitted) {
      if (!sealing) {
        sealing = true;
        if (timer) clearTimeout(timer);
        seal();
      }
      return;
    }
    // Hard stop: time is up, give the last prompt a moment, then submit without asking.
    if (st.started && st.timerEndsAt && Date.now() >= st.timerEndsAt + HARD_STOP_GRACE_MS) {
      engine.doSubmit();
      return;
    }
    const key = JSON.stringify([st.answers, st.choices]);
    if (key !== lastSaved && !timer) timer = setTimeout(save, SAVE_DELAY_MS);
  });

  // Back online: send whatever was saved on this device while offline.
  window.addEventListener('online', () => {
    lastSaved = '';
    if (!engine.state.submitted) save();
    else if (!engine.state.seal && backend) seal();
  });
  window.addEventListener('offline', () => engine.set({ syncStatus: 'offline' }));

  getStudentBackend().then(async (b) => {
    try {
      const r = await b.resume(s.attempt_id, s.token);
      clock = { ...r, fetchedAt: Date.now() };
      if (r.submitted) {
        saveSession({ ...s, submitted: true });
        if (!engine.state.submitted) engine.set({ submitted: true, submittedAt: new Date().toISOString() });
        sealing = true; // already sealed on the server
      }
      const snap = r.snapshot;
      const empty = !engine.state.answers.some((a) => a.length) && !engine.state.choices.some(Boolean);
      if (snap && empty && Array.isArray(snap.answers)) {
        engine.set({ answers: snap.answers, choices: snap.choices || engine.state.choices, current: snap.current || 0 });
      }
      lastSaved = JSON.stringify([engine.state.answers, engine.state.choices]);
      engine.set({ syncStatus: 'saved' });
      fixTimer();
    } catch (e) {
      engine.set({ syncStatus: 'offline' });
      if (/session not valid/i.test(e.message)) saveSession(null);
    }
    backend = b;
    // Grounding: record each stretch of dictation and seal its hash into the log.
    if (b.audio && !engine.state.submitted) {
      attachRecorder(engine, {
        upload: (clip) => b.audio(s.attempt_id, s.token, clip),
        onState: (recState) => engine.set({ recState }),
      });
    }
  });

  return { session: s };
}
