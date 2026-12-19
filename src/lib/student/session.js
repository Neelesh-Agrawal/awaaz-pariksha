// Student side of a test: find it by code, find the student by spoken name, join, save, resume,
// submit. Online it calls the Supabase student functions (supabase/student_functions.sql);
// without Supabase it does the same in this browser, so the one-device demo still works.
import { createLocalStore } from '../store/local.js';
import { isDemo } from '../demoMode.js';
import { studentView } from '../store/marksLogic.js';
import { putClip } from '../audioStore.js';

const SESSION_KEY = 'awaazPariksha.studentSession.v1';
const LOCAL_ATTEMPTS = 'awaazPariksha.localAttempts.v1';

// ── name matching for the one-device mode (online, the database does this with pg_trgm) ──
const norm = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
const grams = (s) => {
  const t = `  ${s} `;
  const out = new Set();
  for (let i = 0; i < t.length - 2; i++) out.add(t.slice(i, i + 3));
  return out;
};
export function nameScore(name, spoken) {
  const a = norm(name);
  const b = norm(spoken);
  if (!a || !b) return 0;
  const ga = grams(a);
  // Best match of the name against any stretch of the sentence ("my name is riya sharma").
  const words = b.split(' ');
  let best = 0;
  for (let i = 0; i < words.length; i++) {
    for (let j = i + 1; j <= Math.min(words.length, i + 4); j++) {
      const gb = grams(words.slice(i, j).join(' '));
      let common = 0;
      for (const g of gb) if (ga.has(g)) common++;
      best = Math.max(best, common / (ga.size + gb.size - common));
    }
  }
  return best;
}
export function matchStudents(students, spoken) {
  const said = norm(spoken);
  return students
    .map((s) => {
      const roll = norm(s.roll);
      const rollHit = roll && (said === roll || new RegExp(`(^|\\s)${roll}($|\\s)`).test(said));
      return { student_id: s.id, roll: s.roll, name: s.name, score: rollHit ? 1 : Math.round(nameScore(s.name, spoken) * 100) / 100 };
    })
    .filter((m) => m.score >= 0.3)
    .sort((x, y) => y.score - x.score)
    .slice(0, 3);
}

const totalMinutes = (t) => {
  const d = Number(t.duration_min) || 0;
  if (d <= 0) return 0;
  return t.extra_time === false ? d : d + Math.max(5, Math.ceil((d * 20) / 60 / 5) * 5);
};
const publicQuestions = (qs) => (qs || []).map((q) => ({ type: q.type, text: q.text, marks: q.marks, options: q.type === 'mcq' ? q.options || [] : [] }));
const sha = async (s) => {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
};

// ── one-device backend ──
function localBackend(storage = globalThis.localStorage) {
  const store = createLocalStore(storage);
  const readA = () => {
    try {
      return JSON.parse(storage.getItem(LOCAL_ATTEMPTS) || '{}');
    } catch {
      return {};
    }
  };
  const writeA = (a) => storage.setItem(LOCAL_ATTEMPTS, JSON.stringify(a));
  const check = (attemptId, token) => {
    const all = readA();
    const a = all[attemptId];
    if (!a || a.token !== token) throw new Error('Session not valid. Join the test again.');
    return { all, a };
  };
  const addEvent = async (a, kind, data) => {
    const prev = a.events.length ? a.events[a.events.length - 1].hash : await sha(`awaaz/v1/${a.id}`);
    const seq = a.events.length + 1;
    const at = new Date().toISOString();
    const hash = await sha(`${prev}\n${seq}\n${kind}\n${JSON.stringify(data)}\n${at}`);
    a.events.push({ seq, kind, data, at, prev, hash });
    return { seq, hash };
  };
  return {
    mode: 'local',
    async findTest(code) {
      const t = await store.findTestByCode(code);
      if (!t) return null;
      const cls = (await store.listClasses()).find((c) => c.id === t.class_id);
      return { test_id: t.id, title: t.title, subject: t.subject, language: t.language, duration_min: t.duration_min, extra_time: t.extra_time, total_minutes: totalMinutes(t), questions: t.questions.length, class: cls ? `${cls.name} ${cls.section}`.trim() : null };
    },
    async match(code, spoken) {
      const t = await store.findTestByCode(code);
      if (!t?.class_id) return [];
      return matchStudents(await store.listStudents(t.class_id), spoken);
    },
    async start(code, studentId) {
      const t = await store.findTestByCode(code);
      if (!t) throw new Error('No published test has this code.');
      const students = await store.listStudents(t.class_id);
      if (!students.some((s) => s.id === studentId)) throw new Error('This student is not in the class for this test.');
      const all = readA();
      let a = Object.values(all).find((x) => x.test_id === t.id && x.student_id === studentId);
      const token = `${crypto.randomUUID()}${crypto.randomUUID()}`.replace(/-/g, '');
      if (a?.submitted_at) return { submitted: true, attempt_id: a.id, seal: a.head_hash.slice(0, 8).toUpperCase() };
      if (!a) {
        a = { id: crypto.randomUUID(), test_id: t.id, student_id: studentId, started_at: new Date().toISOString(), events: [] };
        await addEvent(a, 'joined', {});
      }
      a.token = token;
      all[a.id] = a;
      writeA(all);
      return { attempt_id: a.id, token, started_at: a.started_at, server_now: new Date().toISOString(), title: t.title, language: t.language, duration_min: t.duration_min, extra_time: t.extra_time, total_minutes: totalMinutes(t), questions: publicQuestions(t.questions), translations: t.translations || {} };
    },
    async event(attemptId, token, kind, data) {
      const { all, a } = check(attemptId, token);
      if (a.submitted_at) throw new Error('attempt already submitted');
      const t = await store.getTest(a.test_id);
      const mins = totalMinutes(t || {});
      if (mins > 0 && Date.now() > Date.parse(a.started_at) + (mins + 2) * 60000) throw new Error('Time is up.');
      const r = await addEvent(a, kind, data);
      writeA(all);
      return r;
    },
    async resume(attemptId, token) {
      const { a } = check(attemptId, token);
      const t = await store.getTest(a.test_id);
      const snap = [...a.events].reverse().find((e) => e.kind === 'answers');
      return { started_at: a.started_at, server_now: new Date().toISOString(), total_minutes: totalMinutes(t || {}), submitted: !!a.submitted_at, snapshot: snap?.data || null };
    },
    async submit(attemptId, token, data) {
      const { all, a } = check(attemptId, token);
      if (!a.submitted_at) {
        const r = await addEvent(a, 'submit', data || {});
        a.submitted_at = new Date().toISOString();
        a.head_hash = r.hash;
        writeA(all);
      }
      // One device has no server key, so the receipt is shown as not signed.
      const t = await store.getTest(a.test_id);
      const st = t ? (await store.listStudents(t.class_id)).find((x) => x.id === a.student_id) : null;
      const receipt = { v: 1, attempt: a.id, test: t?.title || '', code: t?.code || '', student: st?.name || '', roll: st?.roll || '', submitted_at: a.submitted_at, events: a.events.length, head_hash: a.head_hash, seal: a.head_hash.slice(0, 8).toUpperCase() };
      return { head_hash: a.head_hash, seal: a.head_hash.slice(0, 8).toUpperCase(), receipt };
    },
    /** A recording of one stretch of dictation, kept in this browser. */
    async audio(attemptId, token, clip) {
      check(attemptId, token);
      const path = `${attemptId}/q${clip.q}-${Date.now()}.${clip.ext}`;
      await putClip(path, clip.blob);
      // Read the attempt again after the await, so a save made meanwhile is not lost.
      const { all, a } = check(attemptId, token);
      a.audio = a.audio || [];
      const rows = clip.pieces.length ? clip.pieces : [{ n: 0, from: 0, to: clip.ms }];
      const at = new Date().toISOString();
      for (const p of rows) a.audio.push({ question_no: clip.q, sentence_no: p.n, start_ms: p.from, end_ms: p.to, path, sha256: clip.sha256, created_at: at, delete_after: new Date(Date.now() + 30 * 864e5).toISOString() });
      let chained = false;
      if (!a.submitted_at) {
        await addEvent(a, 'audio', { q: clip.q, path, sha256: clip.sha256, ms: clip.ms });
        chained = true;
      }
      writeA(all);
      return { ok: true, chained };
    },
    /** Practice papers for the class of the test with this code. */
    async practiceList(code) {
      const tests = await store.listTests();
      const t = tests.find((x) => x.code === String(code));
      if (!t) return [];
      return tests.filter((x) => x.class_id === t.class_id && x.practice && x.code).map((x) => ({ code: x.code, title: x.title, subject: x.subject, language: x.language, questions: publicQuestions(x.questions) }));
    },
    /** Saves a finished practice from a class practice paper, so the teacher can see it. */
    async practiceSubmit(attemptId, token, code, data) {
      const { a } = check(attemptId, token);
      const st = (await store.listTests()).find((x) => x.code === String(code) && x.practice);
      const me = st && (await store.listStudents(st.class_id)).find((x) => x.id === a.student_id);
      if (!me) throw new Error('This practice paper is not open for your class.');
      const row = await store.addPracticeAttempt({ test_id: st.id, student_id: a.student_id, data: { answers: data?.answers || [], choices: data?.choices || [], doubts: data?.doubts || [] } });
      return { ok: true, id: row.id };
    },
    /** A paper the teacher opened for practice: questions only. */
    async practice(code) {
      const t = (await store.listTests()).find((x) => x.code === String(code) && x.practice);
      return t ? { title: t.title, subject: t.subject, language: t.language, questions: publicQuestions(t.questions) } : null;
    },
    /** One-device mode has no school server to sign receipts. */
    async verifyReceipt() {
      return null;
    },
    async results(attemptId, token) {
      const { a } = check(attemptId, token);
      const t = await store.getTest(a.test_id);
      return studentView(t || {}, a, await store.listMarks([a.id]));
    },
  };
}

// ── online backend ──
async function onlineBackend(url, key) {
  const { createClient } = await import('@supabase/supabase-js');
  // Students never sign in: no saved auth session, and a separate storage key from the teacher's.
  const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, storageKey: 'awaaz-student' } });
  const call = async (fn, args) => {
    const { data, error } = await sb.rpc(fn, args);
    if (error) throw new Error(error.message);
    return data;
  };
  return {
    mode: 'online',
    findTest: (code) => call('student_find_test', { code }),
    match: (code, spoken) => call('student_match', { code, spoken }),
    start: (code, studentId) => call('student_start', { code, student_id: studentId }),
    event: (attemptId, token, kind, data) => call('student_event', { attempt_id: attemptId, token, kind, data, client_time: new Date().toISOString() }),
    resume: (attemptId, token) => call('student_resume', { attempt_id: attemptId, token }),
    submit: (attemptId, token, data) => call('student_submit', { attempt_id: attemptId, token, data: data || {} }),
    results: (attemptId, token) => call('student_results', { attempt_id: attemptId, token }),
    verifyReceipt: (receipt) => call('verify_receipt', { receipt }),
    practice: (code) => call('student_practice', { code }),
    practiceList: (code) => call('student_practice_list', { code }),
    practiceSubmit: (attemptId, token, code, data) => call('student_practice_submit', { attempt_id: attemptId, token, code, data: data || {} }),
    rejoinStatus: (requestId, token) => call('student_rejoin_status', { request_id: requestId, request_token: token }),
    async audio(attemptId, token, clip) {
      const path = `${attemptId}/q${clip.q}-${Date.now()}.${clip.ext}`;
      const { error } = await sb.storage.from('audio').upload(path, clip.blob, { contentType: clip.blob.type || 'audio/webm', upsert: false });
      if (error) throw new Error(error.message);
      return call('student_audio', { attempt_id: attemptId, token, question_no: clip.q, path, sha256: clip.sha256, duration_ms: Math.round(clip.ms), pieces: clip.pieces });
    },
  };
}

let backendPromise = null;
export function getStudentBackend() {
  if (!backendPromise) {
    const url = import.meta.env?.VITE_SUPABASE_URL;
    const key = import.meta.env?.VITE_SUPABASE_ANON_KEY;
    backendPromise = url && key && !isDemo() ? onlineBackend(url, key) : Promise.resolve(localBackend());
  }
  return backendPromise;
}
export { localBackend as createLocalStudentBackend };

// ── the saved session on this device, so a crash or reload can continue ──
export function saveSession(s) {
  try {
    if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else localStorage.removeItem(SESSION_KEY);
    if (s?.attempt_id && s.token) remember(s);
  } catch {
    /* ignore */
  }
}

// Every test taken on this device, so "My results" can show all of them (not just the last one).
const HISTORY_KEY = 'awaazPariksha.studentHistory.v1';
function remember(s) {
  const list = loadHistory().filter((h) => h.attempt_id !== s.attempt_id);
  const keep = { attempt_id: s.attempt_id, token: s.token, code: s.code, title: s.title, studentName: s.studentName, roll: s.roll, submitted: !!s.submitted, seal: s.seal || null, receipt: s.receipt || null, at: new Date().toISOString() };
  localStorage.setItem(HISTORY_KEY, JSON.stringify([keep, ...list].slice(0, 30)));
}
export function loadHistory() {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
  } catch {
    return [];
  }
}
export function loadSession() {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
  } catch {
    return null;
  }
}

/** Seconds left on the server's clock (null when there is no time limit). */
export function secondsLeft({ started_at, server_now, total_minutes }, now = Date.now(), fetchedAt = now) {
  if (!total_minutes) return null;
  const end = Date.parse(started_at) + total_minutes * 60000;
  const skew = Date.parse(server_now) - fetchedAt; // server time minus this device's time
  return Math.max(0, Math.round((end - (now + skew)) / 1000));
}

/** Turns spoken digits ("four two seven nine one three", "427 913") into a 6-digit code, or ''. */
const DIGIT_WORDS = { zero: '0', oh: '0', o: '0', one: '1', two: '2', to: '2', too: '2', three: '3', four: '4', for: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ek: '1', do: '2', teen: '3', char: '4', chaar: '4', paanch: '5', panch: '5', chhe: '6', che: '6', saat: '7', aath: '8', nau: '9', shunya: '0', 'एक': '1', 'दो': '2', 'तीन': '3', 'चार': '4', 'पांच': '5', 'पाँच': '5', 'छह': '6', 'छः': '6', 'सात': '7', 'आठ': '8', 'नौ': '9', 'शून्य': '0', 'பூஜ்ஜியம்': '0', 'பூஜ்யம்': '0', 'ஒன்று': '1', 'ஒண்ணு': '1', 'ஒன்னு': '1', 'இரண்டு': '2', 'ரெண்டு': '2', 'மூன்று': '3', 'மூணு': '3', 'நான்கு': '4', 'நாலு': '4', 'ஐந்து': '5', 'அஞ்சு': '5', 'ஆறு': '6', 'ஏழு': '7', 'எட்டு': '8', 'ஒன்பது': '9',
  'പൂജ്യം': '0', 'ഒന്ന്': '1', 'രണ്ട്': '2', 'മൂന്ന്': '3', 'നാല്': '4', 'അഞ്ച്': '5', 'ആറ്': '6', 'ഏഴ്': '7', 'എട്ട്': '8', 'ഒമ്പത്': '9', 'ഒൻപത്': '9',
  'సున్నా': '0', 'ఒకటి': '1', 'రెండు': '2', 'మూడు': '3', 'నాలుగు': '4', 'ఐదు': '5', 'ఆరు': '6', 'ఏడు': '7', 'ఎనిమిది': '8', 'తొమ్మిది': '9',
  'ಸೊನ್ನೆ': '0', 'ಒಂದು': '1', 'ಎರಡು': '2', 'ಮೂರು': '3', 'ನಾಲ್ಕು': '4', 'ಐದು': '5', 'ಆರು': '6', 'ಏಳು': '7', 'ಎಂಟು': '8', 'ಒಂಬತ್ತು': '9' };
/** Every digit said, in order: "four two seven", "427", "double four", "चार दो" → "427", "44", "42". */
export function spokenDigits(text) {
  const words = String(text || '')
    .toLowerCase()
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x966))
    .replace(/[௦-௯]/g, (d) => String(d.charCodeAt(0) - 0xbe6))
    .replace(/[൦-൯]/g, (d) => String(d.charCodeAt(0) - 0xd66))
    .replace(/[౦-౯]/g, (d) => String(d.charCodeAt(0) - 0xc66))
    .replace(/[೦-೯]/g, (d) => String(d.charCodeAt(0) - 0xce6))
    .replace(/(\d)/g, ' $1 ')
    .split(/[\s,.\-:;]+/)
    .filter(Boolean);
  let out = '';
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const times = { double: 2, triple: 3, डबल: 2, ट्रिपल: 3, இரட்டை: 2, டபுள்: 2 }[w];
    if (times && i + 1 < words.length) {
      const d = /^\d$/.test(words[i + 1]) ? words[i + 1] : DIGIT_WORDS[words[i + 1]] || '';
      if (d) {
        out += d.repeat(times);
        i++;
        continue;
      }
    }
    out += /^\d$/.test(w) ? w : DIGIT_WORDS[w] || '';
  }
  return out;
}

export function spokenCode(text) {
  const out = spokenDigits(text);
  return /^\d{6}$/.test(out) ? out : '';
}

// ── a teacher's practice paper, handed to the practice screen (this tab only) ──
const PRACTICE_KEY = 'awaazPariksha.practicePaper.v1';
export function savePracticePaper(p) {
  try {
    if (p) sessionStorage.setItem(PRACTICE_KEY, JSON.stringify(p));
    else sessionStorage.removeItem(PRACTICE_KEY);
  } catch {
    /* ignore */
  }
}
export function loadPracticePaper() {
  try {
    return JSON.parse(sessionStorage.getItem(PRACTICE_KEY) || 'null');
  } catch {
    return null;
  }
}
