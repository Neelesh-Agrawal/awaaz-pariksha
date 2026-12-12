// Student home: three tabs, Take test · Practice · My results. Every step works three ways:
//   by voice: "Speak with me" (or any key) starts a spoken guide that asks and listens;
//   by keys: 1, 2, 3 pick a tab; the code and name boxes take typing;
//   by click: tabs, buttons and the "Is this you?" list.
// Voice and clicks share one state, so the screen always shows where the spoken guide is.
// Take test: 6-digit code (read back, yes/no) → name or roll number (also the microphone check)
// → "Roll 14, Riya Sharma. Is that you?" → the exam opens.
import React, { useEffect, useRef, useState } from 'react';
import { getStudentBackend, spokenCode, saveSession, loadSession, savePracticePaper } from '../lib/student/session.js';
import { parseYesNo, parseLanguage } from '../lib/commandParser.js';
import { HOME_PROMPTS, START_WORDS } from './homePrompts.js';
import { studentChoice } from '../lib/voiceNav.js';
import { isDemo, enterDemo, leaveDemo } from '../lib/demoMode.js';
import { speak, listen, stopVoice, sayDigits, canListen } from './voice.js';
import { navigate, currentPath, onNavigate } from '../lib/nav.js';
import { Masthead, TabBar, MicButton, PageHead, Empty, StatusBar, useOnline } from '../ui/Shell.jsx';
import Receipt from '../ui/Receipt.jsx';
import './student.css';

const LANG_KEY = 'awaazPariksha.homeLang';
const TAB_HASH = { test: '/student', practice: '/student/practice', results: '/student/results' };
const tabFromHash = () => {
  const h = currentPath();
  if (h.startsWith('/student/practice')) return 'practice';
  if (h.startsWith('/student/results')) return 'results';
  return 'test';
};
const spaced = (code) => (code ? `${code.slice(0, 3)} ${code.slice(3)}` : '');
const minutesText = (t) => (t.total_minutes ? `${t.total_minutes} minutes${t.extra_time !== false ? ', including extra time' : ''}` : 'No time limit');

export default function StudentHome() {
  const [tab, setTab] = useState(tabFromHash);
  const [step, setStep] = useState('code'); // code → name → pick → joining
  const [voice, setVoice] = useState('off'); // off | speaking | listening | busy
  const [said, setSaid] = useState('');
  const [heard, setHeard] = useState('');
  const [codeIn, setCodeIn] = useState('');
  const [nameIn, setNameIn] = useState('');
  const [test, setTest] = useState(null);
  const [candidates, setCandidates] = useState([]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [practiceIn, setPracticeIn] = useState('');
  const [chosen, setChosen] = useState(null);
  const [lang, setLang] = useState(() => { try { return localStorage.getItem(LANG_KEY) === 'hi-IN' ? 'hi-IN' : 'en-IN'; } catch { return 'en-IN'; } });
  const langRef = useRef(lang);
  const run = useRef(0);
  const waitRun = useRef(0);
  const verifyReceipt = React.useCallback(async (r) => (await getStudentBackend()).verifyReceipt?.(r), []);
  const greeted = useRef(false);
  const saved = loadSession();
  const demo = isDemo();
  const online = useOnline();
  const serverMode = !!import.meta.env.VITE_SUPABASE_URL && !demo;

  useEffect(() => {
    document.title = 'Awaaz Pariksha · Student';
    const on = () => setTab(tabFromHash());
    const off = onNavigate(on);
    return () => {
      off();
      stopVoice();
    };
  }, []);

  // My results: ask the school server (or this device) for this student's marks.
  const loadResult = async () => {
    const s = loadSession();
    if (!s?.attempt_id || !s?.token) return null;
    try {
      const backend = await getStudentBackend();
      const r = backend.results ? await backend.results(s.attempt_id, s.token) : null;
      setResult(r);
      return r;
    } catch {
      return null;
    }
  };
  useEffect(() => {
    if (tab === 'results') loadResult();
  }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── voice plumbing ──
  const P = () => HOME_PROMPTS[langRef.current];
  const say = async (text, id) => {
    if (id !== run.current) throw new Error('cancelled');
    setSaid(text);
    setVoice('speaking');
    await speak(text, langRef.current);
    if (id !== run.current) throw new Error('cancelled');
    setVoice('busy');
  };
  // Names are heard in English letters (class lists are typed that way); everything else in the chosen language.
  const hear = async (id, lang = langRef.current) => {
    setVoice('listening');
    setHeard('');
    const t = await listen({ lang });
    if (id !== run.current) throw new Error('cancelled');
    setVoice('busy');
    setHeard(t);
    return t;
  };
  const begin = (fn) => {
    const id = ++run.current;
    fn(id)
      .catch((e) => {
        if (e.message !== 'cancelled') setSaid(e.message);
      })
      .finally(() => {
        if (id === run.current) setVoice('off');
      });
  };
  const quiet = () => {
    run.current++;
    stopVoice();
    setVoice('off');
  };
  const showTab = (t) => {
    if (tabFromHash() !== t) navigate(TAB_HASH[t]);
    setTab(t);
  };
  const switchLang = (l) => {
    langRef.current = l;
    setLang(l);
    try { localStorage.setItem(LANG_KEY, l); } catch { /* ignore */ }
  };

  // ── spoken guide ──
  const menu = async (id) => {
    const first = !greeted.current;
    greeted.current = true;
    for (let tries = 0; tries < 3; tries++) {
      await say(first && tries === 0 ? P().welcome : P().menu, id);
      const t = await hear(id);
      const l = parseLanguage(t);
      if (l === 'hi-IN' || l === 'en-IN') {
        if (l !== langRef.current) switchLang(l);
        await say(P().switched, id);
        continue;
      }
      const c = studentChoice(t);
      if (c) return choose(c, id);
    }
    return say(P().menuKeys, id);
  };

  const choose = (c, id) => {
    showTab(c);
    if (c === 'practice') return practiceVoice(id);
    if (c === 'results') return resultsVoice(id);
    if (step === 'name' && test) return askName(test, id);
    return askCode(id);
  };

  const practiceVoice = async (id) => {
    await say(P().practice, id);
    const t = await hear(id);
    const code = spokenCode(t);
    if (code) {
      const p = await findPractice(code);
      if (p) {
        await say(`${P().openingPractice} ${p.title}.`, id);
        savePracticePaper(p);
        navigate('/practice');
        return;
      }
      await say(P().noPractice, id);
      return practiceVoice(id);
    }
    if (START_WORDS.test(t) || parseYesNo(t) === 'yes') {
      await say(P().openingPractice, id);
      savePracticePaper(null);
      navigate('/practice');
      return;
    }
    const c = studentChoice(t);
    if (c && c !== 'practice') return choose(c, id);
    return menu(id);
  };

  const resultsVoice = async (id) => {
    const s = loadSession();
    const r = await loadResult();
    let line;
    if (r?.status === 'published') {
      const got = r.questions.reduce((a, q) => a + (Number(q.marks) || 0), 0);
      const max = r.questions.reduce((a, q) => a + (Number(q.max) || 0), 0);
      line = `${P().scored(r, got, max)} ${r.questions.map((q) => P().qMark(q)).join(' ')}`;
    } else if (s?.submitted || r?.status === 'waiting') {
      const seal = r?.seal || s?.seal;
      line = P().waiting(r?.title || s.title, seal ? sayDigits8(seal) : '');
    } else {
      line = P().noResults;
    }
    await say(`${line} ${P().sayNext}`, id);
    const c = studentChoice(await hear(id));
    if (c && c !== 'results') return choose(c, id);
    return menu(id);
  };

  const askCode = async (id, prefix = '') => {
    setStep('code');
    for (let tries = 0; tries < 4; tries++) {
      await say(`${prefix}${P().sayCode}`, id);
      prefix = '';
      const code = spokenCode(await hear(id));
      if (!code) {
        prefix = P().noDigits;
        continue;
      }
      setCodeIn(code);
      await say(P().heardCode(sayDigits(code)), id);
      if (parseYesNo(await hear(id)) !== 'yes') continue;
      const t = await lookUp(code);
      if (!t) {
        prefix = P().noTest;
        continue;
      }
      await say(P().testInfo(t), id);
      return askName(t, id);
    }
    return say(P().askCode, id);
  };

  const askName = async (t, id) => {
    setStep('name');
    let prefix = '';
    for (let tries = 0; tries < 4; tries++) {
      await say(`${prefix}${P().sayName}`, id);
      prefix = '';
      const spoken = await hear(id, 'en-IN');
      if (!spoken) {
        prefix = P().cantHear;
        continue;
      }
      setNameIn(spoken);
      const list = await findMe(t, spoken);
      for (const m of list) {
        await say(P().isThatYou(m), id);
        if (parseYesNo(await hear(id)) === 'yes') {
          setChosen(m);
          setStep('consent');
          await say(P().consentAsk, id);
          if (parseYesNo(await hear(id)) === 'yes') return join(t, m, id);
          setStep('pick');
          return say(P().noConsent, id);
        }
      }
      prefix = list.length ? P().sorry : P().notFound;
    }
    return say(P().askHelp, id);
  };

  // ── shared steps (voice and click both use these) ──
  const lookUp = async (code) => {
    const backend = await getStudentBackend();
    const t = await backend.findTest(code);
    if (!t) return null;
    const full = { ...t, code };
    setTest(full);
    setCandidates([]);
    setStep('name');
    return full;
  };
  const findMe = async (t, spoken) => {
    const backend = await getStudentBackend();
    const list = await backend.match(t.code, spoken);
    setCandidates(list);
    if (list.length) setStep('pick');
    return list;
  };
  const join = async (t, m, id) => {
    setStep('joining');
    const backend = await getStudentBackend();
    let s = await backend.start(t.code, m.student_id);
    if (s.needs_approval) {
      // Already started on another device: the teacher must allow the move.
      setStep('waiting');
      const line = P().needApproval;
      if (id != null) await say(line, id);
      else setSaid(line);
      s = await waitForTeacher(backend, s, id);
      if (!s) return undefined;
    }
    if (s.submitted) {
      saveSession({ code: t.code, title: t.title, studentName: m.name, roll: m.roll, submitted: true, seal: s.seal });
      setStep('code');
      const line = P().already(sayDigits8(s.seal));
      if (id != null) return say(line, id);
      setSaid(line);
      return;
    }
    saveSession({ ...s, code: t.code, fetchedAt: Date.now(), studentName: m.name, roll: m.roll });
    if (id != null) await say(P().welcomeName(m.name.split(' ')[0]), id);
    navigate('/exam');
  };

  // ── practice: the built-in paper, or one the teacher opened for practice ──
  const startPractice = (paper) => {
    quiet();
    savePracticePaper(paper);
    navigate('/practice');
  };
  const findPractice = async (code) => {
    const backend = await getStudentBackend();
    const p = backend.practice ? await backend.practice(code) : null;
    return p?.questions?.length ? { ...p, code } : null;
  };
  const onPracticeCode = (e) => {
    e.preventDefault();
    act(async () => {
      const code = spokenCode(practiceIn);
      if (!code) return setSaid('Type the 6 digits of the practice code.');
      const p = await findPractice(code);
      if (!p) return setSaid('No practice paper has that code. Ask your teacher to open it for practice.');
      startPractice(p);
    });
  };

  const waitForTeacher = async (backend, req, id) => {
    const mine = ++waitRun.current;
    for (let i = 0; i < 150; i++) { // about 10 minutes
      await new Promise((r) => setTimeout(r, 4000));
      if (mine !== waitRun.current) return null;
      const r = await backend.rejoinStatus(req.request_id, req.request_token).catch(() => ({ pending: true }));
      if (r.pending) continue;
      if (r.refused) {
        setStep('code');
        const line = P().refused;
        if (id != null && id === run.current) await say(line, id).catch(() => {});
        else setSaid(line);
        return null;
      }
      return r;
    }
    setStep('code');
    setSaid(P().askHelp);
    return null;
  };

  // ── clicks and typing ──
  const act = async (fn) => {
    quiet();
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setSaid(e.message);
    } finally {
      setBusy(false);
    }
  };
  const onCode = (e) => {
    e.preventDefault();
    act(async () => {
      const code = spokenCode(codeIn);
      if (!code) return setSaid('Type the 6 digits of the test code.');
      const t = await lookUp(code);
      setSaid(t ? `${t.title}. ${t.questions} questions. ${minutesText(t)}. Now type or say your name.` : 'No published test has that code. Check it with your teacher.');
    });
  };
  const onName = (e) => {
    e.preventDefault();
    act(async () => {
      if (!nameIn.trim()) return setSaid('Type your name or roll number.');
      const list = await findMe(test, nameIn);
      setSaid(list.length ? 'Is this you? Choose your name.' : 'That name is not in this class. Try your roll number.');
    });
  };
  const restart = () => {
    quiet();
    setStep('code');
    setTest(null);
    setCandidates([]);
    setNameIn('');
    setSaid('');
    setHeard('');
  };
  const tryDemo = () =>
    act(async () => {
      const code = await enterDemo();
      window.location.reload();
      return code;
    });

  const micClick = () => {
    if (voice !== 'off') return quiet();
    begin((id) => (greeted.current ? choose(tab, id) : menu(id)));
  };

  // Keys: any key starts the spoken guide; 1, 2, 3 pick a tab; Escape stops speaking.
  useEffect(() => {
    const onKey = (e) => {
      const tag = e.target?.tagName;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') return quiet();
      const c = { 1: 'test', 2: 'practice', 3: 'results' }[e.key];
      if (c) {
        e.preventDefault();
        greeted.current = true;
        return begin((id) => choose(c, id));
      }
      if (['Tab', 'Shift', 'Enter', ' '].includes(e.key) && tag === 'BUTTON') return; // let buttons work
      if (['Tab', 'Shift', 'Control', 'Alt', 'Meta', 'CapsLock'].includes(e.key) || tag === 'A') return;
      if (voice === 'off') {
        e.preventDefault();
        begin((id) => menu(id));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const tabs = [
    { id: 'test', label: 'Take test', href: TAB_HASH.test, hint: 1, onClick: quiet },
    { id: 'practice', label: 'Practice', href: TAB_HASH.practice, hint: 2, onClick: quiet },
    { id: 'results', label: 'My results', href: TAB_HASH.results, hint: 3, onClick: quiet },
  ];

  return (
    <div className="ui-page s-page">
      {demo && (
        <div className="ui-ribbon"><div className="ui-ribbon-in">
          <span>Demo mode: sample class and test, saved in this browser only.</span>
          <button type="button" onClick={() => { leaveDemo(); window.location.reload(); }}>Leave the demo</button>
        </div></div>
      )}
      <Masthead area="student" />
      <TabBar
        tabs={tabs}
        current={tab}
        label="Student"
        aside={
          <div className="s-aside">
            <div className="s-lang" role="group" aria-label="Spoken language">
              <button type="button" aria-pressed={lang === 'en-IN'} onClick={() => { quiet(); switchLang('en-IN'); }}>EN</button>
              <button type="button" lang="hi" aria-pressed={lang === 'hi-IN'} onClick={() => { quiet(); switchLang('hi-IN'); }}>हिं</button>
            </div>
            <MicButton state={voice} onClick={micClick} label={lang === 'hi-IN' ? 'बोलकर चलाएँ' : 'Speak with me'} />
          </div>
        }
      />

      <main className="ui-main" onClick={(e) => { if (e.target === e.currentTarget && voice === 'off') micClick(); }}>
        {!canListen() && (
          <p className="s-problem" role="alert">This browser cannot hear speech. Use Google Chrome for voice, or type and click instead.</p>
        )}

        <div className={`s-voice is-${voice}`} aria-hidden={!said && !heard}>
          <p className="s-said" role="status" aria-live="polite">{said || (voice === 'off' ? 'Press any key, or choose Speak with me, and the app will talk you through it.' : '')}</p>
          {heard && <p className="s-heard">Heard: “{heard}”</p>}
        </div>

        {tab === 'test' && (
          <div className="ui-grid-2">
            <section className="ui-sheet ruled s-join" aria-labelledby="join-h">
              <PageHead eyebrow="Take test" title={step === 'code' ? 'Join your test' : test?.title || 'Join your test'} />
              <ol className="s-steps" aria-label="Steps">
                <li className={step === 'code' ? 'is-now' : 'is-done'}><span>1</span>Test code</li>
                <li className={step === 'name' || step === 'pick' ? 'is-now' : ['joining', 'consent', 'waiting'].includes(step) ? 'is-done' : ''}><span>2</span>Your name</li>
                <li className={step === 'joining' || step === 'consent' || step === 'waiting' ? 'is-now' : ''}><span>3</span>Start</li>
              </ol>
              <h2 id="join-h" className="sr-only">Join your test</h2>

              {step === 'code' && (
                <form className="s-form" onSubmit={onCode}>
                  <label htmlFor="s-code" className="s-label">Your 6-digit test code</label>
                  <div className="s-inline">
                    <input id="s-code" className="s-code-input" inputMode="numeric" autoComplete="off" maxLength={7} placeholder="000 000"
                      value={codeIn} onChange={(e) => setCodeIn(e.target.value.replace(/[^\d ]/g, ''))} />
                    <button className="btn primary big" disabled={busy}>Find my test</button>
                  </div>
                  <p className="s-help">Your teacher gives this code. You can also say it: choose Speak with me.</p>
                  {!demo && (
                    <p className="s-help">Just looking around? <button type="button" className="s-linkbtn" onClick={tryDemo}>Try the demo test</button> with a sample class.</p>
                  )}
                  {demo && <p className="s-help">Demo test code: <strong className="ui-code">427 913</strong>. Try the name Riya Sharma or roll 14.</p>}
                </form>
              )}

              {(step === 'name' || step === 'pick') && test && (
                <div className="s-form">
                  <dl className="s-facts">
                    <div><dt>Class</dt><dd>{test.class || '—'}</dd></div>
                    <div><dt>Questions</dt><dd>{test.questions}</dd></div>
                    <div><dt>Time</dt><dd>{test.total_minutes ? `${test.total_minutes} min` : 'No limit'}{test.total_minutes && test.extra_time !== false ? <span className="s-fact-note">with extra time</span> : null}</dd></div>
                    <div><dt>Code</dt><dd className="ui-code">{spaced(test.code)}</dd></div>
                  </dl>
                  <form onSubmit={onName} className="s-form">
                    <label htmlFor="s-name" className="s-label">Your name or roll number</label>
                    <div className="s-inline">
                      <input id="s-name" autoComplete="off" value={nameIn} onChange={(e) => setNameIn(e.target.value)} placeholder="Riya Sharma" />
                      <button className="btn primary big" disabled={busy}>Find me</button>
                    </div>
                  </form>
                  {step === 'pick' && candidates.length > 0 && (
                    <fieldset className="s-pick">
                      <legend>Is this you?</legend>
                      {candidates.map((m) => (
                        <button key={m.student_id} type="button" className="s-cand" disabled={busy} onClick={() => { quiet(); setChosen(m); setStep('consent'); setSaid(''); }}>
                          <span className="s-roll">Roll {m.roll}</span>
                          <span className="s-cand-name">{m.name}</span>
                          <span className="s-cand-go">This is me →</span>
                        </button>
                      ))}
                    </fieldset>
                  )}
                  <button type="button" className="s-linkbtn" onClick={restart}>Use a different code</button>
                </div>
              )}

              {step === 'consent' && chosen && test && (
                <div className="s-consent-step">
                  <p className="s-label">Before you start, {chosen.name.split(' ')[0]}</p>
                  <ul className="s-consent-list">
                    <li><strong>Your voice is recorded</strong> while you answer, so your teacher can hear your own words. Recordings are deleted after 30 days.</li>
                    <li><strong>Google Chrome</strong> turns your speech into text. Your words are kept exactly as you say them.</li>
                    <li><strong>Your answers are kept</strong> {serverMode ? "on your school's server in India" : 'in this browser (demo)'}, with a sealed record of every save.</li>
                    <li><strong>A computer suggests marks</strong>, and quotes your words. Your teacher decides every mark.</li>
                  </ul>
                  <div className="s-inline">
                    <button type="button" className="btn primary big" disabled={busy} onClick={() => act(() => join(test, chosen))}>I understand, start the test</button>
                    <button type="button" className="btn big" onClick={() => setStep('pick')}>Go back</button>
                  </div>
                </div>
              )}
              {step === 'joining' && <p className="s-label">Opening your test…</p>}
              {step === 'waiting' && (
                <div className="s-waiting" role="status">
                  <p className="s-label">Waiting for your teacher</p>
                  <p className="s-help">You already started this test on another device. Your teacher needs to allow it before you continue here. This page will open the test by itself.</p>
                  <button type="button" className="ui-linkbtn" onClick={() => { waitRun.current++; restart(); }}>Cancel</button>
                </div>
              )}
            </section>

            <aside className="s-side">
              {saved && !saved.submitted && saved.attempt_id && (
                <section className="ui-sheet s-resume" aria-labelledby="resume-h">
                  <p className="ui-section-title">Unfinished test</p>
                  <h2 id="resume-h">{saved.title}</h2>
                  <p className="muted">{saved.studentName}{saved.roll ? ` · Roll ${saved.roll}` : ''}. Your answers are saved.</p>
                  <a className="btn primary" href="/exam">Continue the test</a>
                </section>
              )}
              <section className="ui-sheet" aria-labelledby="how-h">
                <p className="ui-section-title" id="how-h">How it works</p>
                <ol className="s-how">
                  <li><strong>Hear each question.</strong> The app reads it aloud.</li>
                  <li><strong>Answer by speaking.</strong> Your words are written exactly as you say them.</li>
                  <li><strong>Check and fix.</strong> “Awaaz, read my answer”, or “change water to oxygen”.</li>
                  <li><strong>Submit.</strong> You get a seal code that proves what you sent.</li>
                </ol>
                <p className="s-help">Use headphones, in Google Chrome.</p>
              </section>
            </aside>
          </div>
        )}

        {tab === 'practice' && (
          <div className="ui-grid-2">
            <section className="ui-sheet ruled" aria-labelledby="prac-h">
              <PageHead eyebrow="Practice" title="Practice paper" sub="Try the voice exam with no marks and no time pressure. Nothing is sent to anyone." />
              <dl className="s-facts">
                <div><dt>Questions</dt><dd>8</dd></div>
                <div><dt>Written</dt><dd>5</dd></div>
                <div><dt>Multiple choice</dt><dd>3</dd></div>
                <div><dt>Subject</dt><dd>Science</dd></div>
              </dl>
              <h2 id="prac-h" className="sr-only">Practice paper</h2>
              <div className="s-inline">
                <button type="button" className="btn primary big" onClick={() => startPractice(null)}>Start practice</button>
                <span className="s-help">Or say “start” after Speak with me.</span>
              </div>
              <form className="s-form s-teacher-practice" onSubmit={onPracticeCode}>
                <label htmlFor="s-pcode" className="s-label">Practice a paper from your teacher</label>
                <div className="s-inline">
                  <input id="s-pcode" className="s-code-input" inputMode="numeric" autoComplete="off" maxLength={7} placeholder="000 000"
                    value={practiceIn} onChange={(e) => setPracticeIn(e.target.value.replace(/[^\d ]/g, ''))} />
                  <button className="btn big" disabled={busy}>Open paper</button>
                </div>
                <p className="s-help">Use the code your teacher gave for practice. Nothing is marked or sent.</p>
              </form>
            </section>
            <aside className="ui-sheet">
              <p className="ui-section-title">Things you can say</p>
              <ul className="s-say">
                <li><q>Awaaz, read my answer</q></li>
                <li><q>Change carbon dioxide to CO2</q></li>
                <li><q>Awaaz, undo</q></li>
                <li><q>Next question</q> · <q>Go to question 4</q></li>
                <li><q>Read the options</q> · <q>Lock it</q></li>
                <li><q>Time left</q> · <q>Where am I</q></li>
                <li><q>Submit</q></li>
              </ul>
            </aside>
          </div>
        )}

        {tab === 'results' && (
          <section className="ui-sheet ruled" aria-labelledby="res-h">
            <PageHead eyebrow="My results" title="My results" sub="Marks appear here, and are read aloud, after your teacher checks them." />
            <h2 id="res-h" className="sr-only">My results</h2>
            {result?.status === 'published' ? (
              <div className="s-result">
                <div className="s-score">
                  <span className="s-score-num">{fmtNum(result.questions.reduce((a, q) => a + (Number(q.marks) || 0), 0))}</span>
                  <span className="s-score-of">out of {fmtNum(result.questions.reduce((a, q) => a + (Number(q.max) || 0), 0))}</span>
                  <span className="s-score-title">{result.title}</span>
                  {result.seal && <span className="s-help">Seal {result.seal.slice(0, 4)} {result.seal.slice(4)}</span>}
                </div>
                <ol className="s-qmarks">
                  {result.questions.map((q) => (
                    <li key={q.question_no}>
                      <div className="s-qm-head"><span>Question {q.question_no}</span><strong>{fmtNum(q.marks)} / {fmtNum(q.max)}</strong></div>
                      <p className="s-qm-text">{q.text}</p>
                      {q.feedback && <p className="s-qm-fb">{q.feedback}</p>}
                    </li>
                  ))}
                </ol>
                <button type="button" className="btn primary" onClick={() => begin((id) => resultsVoice(id))}>Read my results aloud</button>
                {saved?.receipt && <Receipt receipt={saved.receipt} verify={verifyReceipt} />}
              </div>
            ) : saved?.submitted || result?.status === 'waiting' ? (
              <ul className="ui-rows">
                <li>
                  <div className="ui-row">
                    <div className="ui-row-main">
                      <span className="ui-row-title">{result?.title || saved.title}</span>
                      <span className="ui-row-sub">{saved?.studentName}{saved?.roll ? ` · Roll ${saved.roll}` : ''}</span>
                    </div>
                    <div className="ui-row-end">
                      {(result?.seal || saved?.seal) && <span>Seal <strong className="ui-code">{(result?.seal || saved.seal).slice(0, 4)} {(result?.seal || saved.seal).slice(4)}</strong></span>}
                      <span className="ui-pill warn">Waiting for marks</span>
                    </div>
                  </div>
                </li>
              </ul>
            ) : null}
            {result?.status !== 'published' && (saved?.submitted || result?.status === 'waiting') && saved?.receipt && (
              <div className="s-receipt-wait"><Receipt receipt={saved.receipt} verify={verifyReceipt} /></div>
            )}
            {result?.status === 'published' || saved?.submitted || result?.status === 'waiting' ? null : (
              <Empty title="No results yet">When you submit a test, it appears here with its seal code. Marks follow once your teacher checks them.</Empty>
            )}
          </section>
        )}
      </main>
      <StatusBar
        items={[
          canListen() ? { label: 'Voice ready', tone: 'good' } : { label: 'Speech not available in this browser: type and click instead', tone: 'warn' },
          !online ? { label: 'Offline: answers are kept on this device and sent when the connection returns', tone: 'warn' }
            : serverMode ? { label: 'Connected to the school server', tone: 'good' } : { label: demo ? 'Demo: saved in this browser' : 'Saved in this browser only', tone: '' },
          { label: 'Keys: 1 test · 2 practice · 3 results · Esc stop' },
        ]}
      />
    </div>
  );
}

const fmtNum = (n) => (n == null ? '0' : Number.isInteger(Number(n)) ? String(Number(n)) : Number(n).toFixed(1));
const sayDigits8 = (seal) => `${seal.slice(0, 4).split('').join(' ')}, ${seal.slice(4).split('').join(' ')}`;
