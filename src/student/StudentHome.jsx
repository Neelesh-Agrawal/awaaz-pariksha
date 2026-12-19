// Student home: Take test · Practice · My results. Built for a blind student first.
//
// Start: one key press or tap ANYWHERE (browsers allow no sound before it). From then on it is
// all voice: say the code (in parts is fine), say your name, "Riya Sharma, roll 14? Say yes", and
// the test starts reading Question 1 by itself, on the same page (no second "start").
// Sighted helpers can do everything by click and typing too; nothing needs both.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { getStudentBackend, spokenCode, spokenDigits, saveSession, loadSession, loadHistory, savePracticePaper } from '../lib/student/session.js';
import { parseYesNo, parseLanguage } from '../lib/commandParser.js';
import { studentChoice } from '../lib/voiceNav.js';
import { HOME_PROMPTS, HOME_LANGS, START_WORDS, CONTINUE_WORDS, RESET_WORDS, pickOption } from './homePrompts.js';
import { isDemo, enterDemo, leaveDemo } from '../lib/demoMode.js';
import { speak, listen, stopVoice, canListen, startWake, micAllowed, voiceStatus } from './voice.js';
import { toast } from '../ui/feedback.jsx';
import { navigate, currentPath, onNavigate } from '../lib/nav.js';
import { Masthead, TabBar, MicButton, Empty, StatusBar, useOnline } from '../ui/Shell.jsx';
import Receipt from '../ui/Receipt.jsx';
import { Mic } from '../components/Icons.jsx';
import './student.css';

const LANG_KEY = 'awaazPariksha.homeLang';
const TAB_PATH = { test: '/student', practice: '/student/practice', results: '/student/results' };
const tabFromPath = () => {
  const h = currentPath();
  if (h.startsWith('/student/practice')) return 'practice';
  if (h.startsWith('/student/results')) return 'results';
  return 'test';
};
const fmtNum = (n) => (n == null ? '0' : Number.isInteger(Number(n)) ? String(Number(n)) : Number(n).toFixed(1));
const BUILT_IN = { title: 'Science practice paper' };

export default function StudentHome() {
  const [tab, setTab] = useState(tabFromPath);
  const [started, setStarted] = useState(false); // the one tap or key press that allows sound
  const [step, setStep] = useState('code'); // code → name → pick → joining | waiting
  const [voice, setVoice] = useState('off');
  const [said, setSaid] = useState('');
  const [heard, setHeard] = useState('');
  const [codeIn, setCodeIn] = useState('');
  const [nameIn, setNameIn] = useState('');
  const [test, setTest] = useState(null);
  const [candidates, setCandidates] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [papers, setPapers] = useState([]);
  const [lang, setLang] = useState(() => {
    try {
      const l = localStorage.getItem(LANG_KEY);
      return HOME_PROMPTS[l] ? l : 'en-IN';
    } catch {
      return 'en-IN';
    }
  });
  const langRef = useRef(lang);
  const run = useRef(0);
  const waitRun = useRef(0);
  const saved = loadSession();
  const demo = isDemo();
  const online = useOnline();
  const serverMode = !!import.meta.env.VITE_SUPABASE_URL && !demo;
  const P = () => HOME_PROMPTS[langRef.current];
  const verifyReceipt = useCallback(async (r) => (await getStudentBackend()).verifyReceipt?.(r), []);
  const unfinished = saved && !saved.submitted && saved.attempt_id ? saved : null;

  useEffect(() => {
    document.title = 'Awaaz Pariksha · Student';
    const off = onNavigate(() => setTab(tabFromPath()));
    return () => {
      off();
      stopVoice();
    };
  }, []);

  // ── data for Practice and My results ──
  // Every test taken on this device, newest first, each with its result from the school (or this browser).
  const loadResult = async () => {
    const list = loadHistory();
    const cur = loadSession();
    if (cur?.attempt_id && cur.token && !list.some((h) => h.attempt_id === cur.attempt_id)) list.unshift(cur);
    if (!list.length) {
      setResult([]);
      return [];
    }
    try {
      const backend = await getStudentBackend();
      const rows = await Promise.all(list.map(async (h) => ({ h, r: backend.results ? await backend.results(h.attempt_id, h.token).catch(() => null) : null })));
      setResult(rows);
      return rows;
    } catch {
      setResult([]);
      return [];
    }
  };
  const loadPapers = async () => {
    const s = loadSession();
    if (!s?.code) return [];
    try {
      const backend = await getStudentBackend();
      const list = backend.practiceList ? await backend.practiceList(s.code) : [];
      setPapers(list || []);
      return list || [];
    } catch {
      return [];
    }
  };
  useEffect(() => {
    if (tab === 'results') loadResult();
    if (tab === 'practice') loadPapers();
  }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── voice plumbing ──
  const say = async (text, id) => {
    if (id !== run.current) throw new Error('cancelled');
    setSaid(text);
    setVoice('speaking');
    await speak(text, langRef.current);
    if (id !== run.current) throw new Error('cancelled');
    setVoice('busy');
  };
  // Names are heard in English letters (class lists are typed that way); the rest in the chosen language.
  const hear = async (id, lang2 = langRef.current) => {
    setVoice('listening');
    setHeard('');
    const t = await listen({ lang: lang2 });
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
    if (tabFromPath() !== t) navigate(TAB_PATH[t]);
    setTab(t);
  };
  const switchLang = (l) => {
    langRef.current = l;
    setLang(l);
    try {
      localStorage.setItem(LANG_KEY, l);
    } catch {
      /* ignore */
    }
  };
  // A language saved earlier on a device that can't speak it (or moved to another device): back to English.
  useEffect(() => {
    if (langRef.current === 'en-IN') return;
    voiceStatus(langRef.current).then((v) => {
      if (v === 'no') switchLang('en-IN');
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  /** The language buttons: the same check as by voice, so nobody is switched into silence. */
  const pickLang = async (l) => {
    quiet();
    if (l !== langRef.current && (await voiceStatus(l)) === 'no') {
      toast(`This device can’t speak ${HOME_PROMPTS['en-IN'].langName[l]} yet. On Windows add the voice in Settings › Time & language › Speech; Android phones usually have it. Staying in ${HOME_PROMPTS['en-IN'].langName[langRef.current]}.`, 'error');
      return;
    }
    switchLang(l);
  };
  /** Words that work at any point: change language, go to practice or results. */
  const anywhere = async (t, id) => {
    const l = parseLanguage(t);
    if (HOME_PROMPTS[l] && t.split(/\s+/).length <= 3) {
      if (l !== langRef.current && (await voiceStatus(l)) === 'no') {
        // Switching would leave a blind student in silence: say why, in the current language, and stay.
        await say(P().needVoice(P().langName[l]), id);
        return 'again';
      }
      if (l !== langRef.current) switchLang(l);
      await say(P().switched, id);
      return 'again';
    }
    const c = studentChoice(t);
    if (c === 'practice' && !spokenDigits(t)) return () => practiceVoice(id);
    if (c === 'results' && !spokenDigits(t)) return () => resultsVoice(id);
    return null;
  };

  // ── the spoken guide ──
  const askCode = async (id, opening) => {
    showTab('test');
    setStep('code');
    let digits = '';
    let silent = 0;
    let prompt = opening || P().sayCode;
    for (let turn = 0; turn < 12; turn++) {
      if (prompt) await say(prompt, id);
      prompt = '';
      const t = await hear(id);
      if (!t) {
        silent++;
        if (silent >= 3) return say(P().askHelp, id);
        prompt = silent === 1 ? P().codeHelp : P().cantHear;
        continue;
      }
      silent = 0;
      if (unfinished && CONTINUE_WORDS.test(t)) return continueTest();
      const other = await anywhere(t, id);
      if (other === 'again') {
        prompt = digits ? P().goOn(digits) : P().sayCode;
        continue;
      }
      if (other) return other();
      if (RESET_WORDS.test(t) && !spokenDigits(t)) {
        digits = '';
        setCodeIn('');
        prompt = P().sayCode;
        continue;
      }
      const got = spokenDigits(t);
      if (!got) {
        prompt = P().codeHelp;
        continue;
      }
      digits = (digits + got).slice(0, 6);
      setCodeIn(digits);
      if (digits.length < 6) {
        prompt = P().goOn(digits);
        continue;
      }
      const found = await lookUp(digits);
      if (!found) {
        prompt = P().notFound(digits);
        digits = '';
        continue;
      }
      return askName(found, id, P().found(found));
    }
    return say(P().askHelp, id);
  };

  const askName = async (t, id, opening) => {
    setStep('name');
    let prompt = opening || P().sayName;
    let silent = 0;
    for (let turn = 0; turn < 8; turn++) {
      if (prompt) await say(prompt, id);
      prompt = '';
      const spoken = await hear(id, 'en-IN');
      if (!spoken) {
        silent++;
        if (silent >= 3) return say(P().askHelp, id);
        prompt = P().cantHear;
        continue;
      }
      silent = 0;
      const other = await anywhere(spoken, id);
      if (other === 'again') {
        prompt = P().sayName;
        continue;
      }
      if (other) return other();
      let tryName = spoken;
      for (let pass = 0; pass < 2; pass++) {
        setNameIn(tryName);
        const list = await findMe(t, tryName);
        if (!list.length) {
          prompt = P().nameNotFound(t.class);
          break;
        }
        // One identity check: "Riya Sharma, roll 14? Say yes, or say your name again."
        await say(P().isThatYou(list[0]), id);
        const reply = await hear(id);
        if (parseYesNo(reply) === 'yes' || START_WORDS.test(reply)) return join(t, list[0], id);
        if (!reply || parseYesNo(reply) === 'no') {
          prompt = P().sayName;
          break;
        }
        tryName = reply; // they said a name again: try that one
        prompt = P().sayName;
      }
    }
    return say(P().askHelp, id);
  };

  const practiceVoice = async (id) => {
    showTab('practice');
    const list = await loadPapers();
    await say(P().practiceIntro(list), id);
    // The same numbers as on screen: the class's papers first, then the built-in paper.
    const titles = [...list.map((p) => p.title), `${BUILT_IN.title} built in`];
    for (let turn = 0; turn < 3; turn++) {
      const t = await hear(id);
      const k = pickOption(t, titles, spokenDigits);
      if (k >= 0) return startPractice(k < list.length ? list[k] : null, id);
      if ((START_WORDS.test(t) || parseYesNo(t) === 'yes') && !list.length) return startPractice(null, id);
      if ((START_WORDS.test(t) || parseYesNo(t) === 'yes') && list.length === 1) return startPractice(list[0], id);
      const c = studentChoice(t);
      if (c === 'test') return askCode(id);
      if (c === 'results') return resultsVoice(id);
      if (t) await say(P().practiceIntro(list), id);
    }
    return undefined;
  };

  const resultsVoice = async (id) => {
    showTab('results');
    const rows = (await loadResult()) || [];
    const published = rows.filter((x) => x.r?.status === 'published');
    const waiting = rows.filter((x) => x.r?.status === 'waiting' || (x.h.submitted && x.r?.status !== 'published'));
    const parts = published.map(({ r }) => {
      const got = r.questions.reduce((a, q) => a + (Number(q.marks) || 0), 0);
      const max = r.questions.reduce((a, q) => a + (Number(q.max) || 0), 0);
      return `${P().scored(r, got, max)} ${r.questions.map((q) => P().qMark(q)).join(' ')}`;
    });
    waiting.forEach(({ h, r }) => parts.push(P().waiting(r?.title || h.title)));
    await say(`${parts.length ? parts.join(' ') : P().noResults} ${P().sayNext}`, id);
    const t = await hear(id);
    const c = studentChoice(t);
    if (c === 'practice') return practiceVoice(id);
    if (c === 'test' || spokenDigits(t)) return askCode(id);
    return undefined;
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
  const goToExam = (path = '/exam') => {
    try {
      sessionStorage.setItem('awaazPariksha.autostart', '1');
    } catch {
      /* ignore */
    }
    navigate(path);
  };
  const continueTest = () => {
    quiet();
    goToExam();
  };
  const join = async (t, m, id) => {
    setStep('joining');
    const backend = await getStudentBackend();
    let s = await backend.start(t.code, m.student_id);
    if (s.needs_approval) {
      setStep('waiting');
      if (id != null) await say(P().needApproval, id);
      else setSaid(P().needApproval);
      s = await waitForTeacher(backend, s, id);
      if (!s) return undefined;
    }
    if (s.submitted) {
      saveSession({ code: t.code, title: t.title, studentName: m.name, roll: m.roll, submitted: true, seal: s.seal });
      setStep('code');
      if (id != null) return say(P().already, id);
      setSaid(P().already);
      return undefined;
    }
    saveSession({ ...s, code: t.code, fetchedAt: Date.now(), studentName: m.name, roll: m.roll });
    if (id != null) await say(P().starting(m.name.split(' ')[0]), id);
    goToExam();
    return undefined;
  };
  const waitForTeacher = async (backend, req, id) => {
    const mine = ++waitRun.current;
    for (let i = 0; i < 150; i++) {
      await new Promise((r) => setTimeout(r, 4000));
      if (mine !== waitRun.current) return null;
      const r = await backend.rejoinStatus(req.request_id, req.request_token).catch(() => ({ pending: true }));
      if (r.pending) continue;
      if (r.refused) {
        setStep('code');
        if (id != null && id === run.current) await say(P().refused, id).catch(() => {});
        else setSaid(P().refused);
        return null;
      }
      return r;
    }
    setStep('code');
    setSaid(P().askHelp);
    return null;
  };
  const startPractice = async (paper, id) => {
    // A class paper remembers who is practising, so the teacher gets a copy when it is submitted.
    const s = loadSession();
    const who = paper?.code && s?.attempt_id && s.token ? { attempt_id: s.attempt_id, token: s.token, name: s.studentName || '' } : null;
    savePracticePaper(paper && paper.questions ? { ...paper, who } : null);
    if (id != null) await say(P().practiceGo(paper?.title || BUILT_IN.title), id).catch(() => {});
    else quiet();
    goToExam('/practice');
  };

  // ── clicks and typing ──
  const act = async (fn) => {
    quiet();
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const onCode = (e) => {
    e.preventDefault();
    act(async () => {
      const code = spokenCode(codeIn);
      if (!code) return setError('Type the 6 digits of the test code.');
      const t = await lookUp(code);
      if (!t) return setError('No test has that code. Check it with your teacher.');
      return undefined;
    });
  };
  const onName = (e) => {
    e.preventDefault();
    act(async () => {
      if (!nameIn.trim()) return setError('Type your name or roll number.');
      const list = await findMe(test, nameIn);
      if (!list.length) setError('That name is not in this class. Try your roll number.');
      return undefined;
    });
  };
  const restart = () => {
    quiet();
    waitRun.current++;
    setStep('code');
    setTest(null);
    setCandidates([]);
    setNameIn('');
    setSaid('');
    setHeard('');
    setError('');
  };

  // ── starting: one key press or tap anywhere ──
  const startVoice = () => {
    setStarted(true);
    begin(async (id) => {
      const t = tabFromPath();
      if (t === 'practice') return practiceVoice(id);
      if (t === 'results') return resultsVoice(id);
      if (unfinished) return askCode(id, P().resume(unfinished.title));
      // The welcome lists exactly the other languages this device can speak, in the current language.
      const others = HOME_LANGS.map((l) => l.code).filter((c) => c !== langRef.current);
      const can = await Promise.all(others.map((c) => voiceStatus(c)));
      const names = others.filter((c, k) => can[k] !== 'no').map((c) => P().langName[c]);
      const hello = `${P().welcome}${names.length ? ` ${P().offer(names)}` : ''}`;
      return askCode(id, hello.trim());
    });
  };
  const micClick = () => {
    if (voice !== 'off') return quiet();
    setStarted(true);
    begin((id) => (tab === 'practice' ? practiceVoice(id) : tab === 'results' ? resultsVoice(id) : step !== 'code' && test ? askName(test, id) : askCode(id)));
    return undefined;
  };
  // Wake word: after the first start, saying "Awaaz" wakes the guide again (no click needed).
  const wakeRef = useRef(null);
  wakeRef.current = (rest) => {
    setStarted(true);
    const c = studentChoice(rest);
    begin((id) => (c === 'practice' ? practiceVoice(id) : c === 'results' ? resultsVoice(id) : tab === 'practice' ? practiceVoice(id) : tab === 'results' ? resultsVoice(id) : step !== 'code' && test ? askName(test, id) : askCode(id)));
  };
  useEffect(() => {
    if (!started || voice !== 'off' || !canListen()) return undefined;
    let stop = () => {};
    let cancelled = false;
    micAllowed().then((ok) => {
      if (!ok || cancelled) return;
      stop = startWake({ lang: langRef.current, onWake: (rest) => wakeRef.current(rest) });
    });
    return () => {
      cancelled = true;
      stop();
    };
  }, [started, voice, lang]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') return quiet();
      if (started) return undefined;
      const tag = e.target?.tagName;
      if (['Tab', 'Shift'].includes(e.key) || e.ctrlKey || e.metaKey || e.altKey) return undefined;
      if (tag === 'BUTTON' && e.target.dataset.skipVoice) return undefined;
      e.preventDefault();
      startVoice();
      return undefined;
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const tabs = [
    { id: 'test', label: 'Take test', href: TAB_PATH.test, onClick: quiet },
    { id: 'practice', label: 'Practice', href: TAB_PATH.practice, onClick: quiet },
    { id: 'results', label: 'My results', href: TAB_PATH.results, onClick: quiet },
  ];

  // Before the first key or tap, a tap on any empty part of the page starts the voice guide.
  const tapToStart = (e) => {
    if (started || e.target.closest('a, button, input, select, textarea, summary, label, details')) return;
    startVoice();
  };
  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
    <div className="ui-page s-page" onClick={tapToStart}>
      {demo && (
        <div className="ui-ribbon"><div className="ui-ribbon-in">
          <span>Demo: sample class in this browser. Code 427 913 · try “Riya Sharma” or “roll 14”.</span>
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
              <label className="s-lang-pick">
                <span className="sr-only">Spoken language</span>
                <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h9M8.5 3v2M6 5c0 4 3 7 7 8M11 5c-1 4-4 7-8 8M13 21l4-9 4 9M14.5 18h5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                <select value={lang} onChange={(e) => pickLang(e.target.value)} aria-label="Spoken language">
                  {HOME_LANGS.map((l) => <option key={l.code} value={l.code}>{l.native}</option>)}
                </select>
              </label>
            </div>
            <MicButton state={voice} onClick={micClick} label="Voice" />
          </div>
        }
      />

      <main className="ui-main s-main" id="main">
        {!started && (
          <button type="button" className="s-startbar" autoFocus onClick={(e) => { e.stopPropagation(); startVoice(); }}>
            <span className="s-startbar-dot" aria-hidden="true"><Mic size={26} /></span>
            <span>
              <strong>Press any key or tap anywhere to start</strong>
              <span lang="hi">शुरू करने के लिए कोई भी बटन दबाइए या स्क्रीन छुइए</span>
            </span>
          </button>
        )}
        {(said || heard) && (
          <div className={`s-voice is-${voice}`}>
            <p className="s-said" role="status" aria-live="polite">{said}</p>
            {heard && <p className="s-heard">Heard: “{heard}”</p>}
          </div>
        )}

        <div className="s-layout">
        <div className="s-col">
        {tab === 'test' && (
          <section className="s-card" aria-labelledby="join-h">
            {unfinished && step === 'code' && (
              <div className="s-resume">
                <span>Unfinished: <strong>{unfinished.title}</strong> ({unfinished.studentName})</span>
                <button type="button" className="btn primary" onClick={continueTest}>Continue the test</button>
              </div>
            )}

            <ol className="s-steps" aria-label="Steps">
              <li className={step === 'code' ? 'is-now' : 'is-done'}><span>1</span>Test code</li>
              <li className={step === 'name' || step === 'pick' ? 'is-now' : ['joining', 'waiting'].includes(step) ? 'is-done' : ''}><span>2</span>Your name</li>
              <li className={['joining', 'waiting'].includes(step) ? 'is-now' : ''}><span>3</span>Start</li>
            </ol>
            {step === 'code' && (
              <form className="s-form" onSubmit={onCode} noValidate>
                <h1 id="join-h" className="s-title">Your test code</h1>
                <div className="s-inline">
                  <input id="s-code" aria-label="6-digit test code" aria-invalid={!!error} aria-describedby={error ? 's-err' : undefined}
                    className="s-code-input" inputMode="numeric" autoComplete="off" maxLength={7} placeholder="000 000"
                    value={codeIn} onChange={(e) => { setError(''); setCodeIn(e.target.value.replace(/[^\d ]/g, '')); }} />
                  <button className="btn primary big" disabled={busy}>Find my test</button>
                </div>
                {error && <p className="s-error" id="s-err" role="alert">{error}</p>}
                {!demo && <p className="s-help">Just looking? <button type="button" className="ui-linkbtn" onClick={() => act(async () => { await enterDemo(); window.location.reload(); })}>Try the demo test</button></p>}
              </form>
            )}

            {(step === 'name' || step === 'pick') && test && (
              <div className="s-form">
                <p className="s-kicker">{test.title}{test.class ? ` · ${test.class}` : ''} · {test.questions} questions{test.total_minutes ? ` · ${test.total_minutes} min` : ''}</p>
                <form onSubmit={onName} className="s-form" noValidate>
                  <h1 id="join-h" className="s-title">Your name</h1>
                  <div className="s-inline">
                    <input id="s-name" aria-label="Your name or roll number" aria-invalid={!!error} aria-describedby={error ? 's-err' : undefined}
                      autoComplete="off" value={nameIn} onChange={(e) => { setError(''); setNameIn(e.target.value); }} placeholder="Name or roll number" />
                    <button className="btn primary big" disabled={busy}>Find me</button>
                  </div>
                  {error && <p className="s-error" id="s-err" role="alert">{error}</p>}
                </form>
                {step === 'pick' && candidates.length > 0 && (
                  <div className="s-pick" role="group" aria-label="Is this you?">
                    {candidates.map((m) => (
                      <button key={m.student_id} type="button" className="s-cand" disabled={busy} onClick={() => act(() => join(test, m))}>
                        <span className="s-cand-name">{m.name}</span>
                        <span className="s-roll">Roll {m.roll}</span>
                        <span className="s-cand-go">Start test →</span>
                      </button>
                    ))}
                  </div>
                )}
                <button type="button" className="ui-linkbtn" onClick={restart}>Use a different code</button>
              </div>
            )}

            {step === 'joining' && <p className="s-title" role="status">Starting your test…</p>}
            {step === 'waiting' && (
              <div className="s-waiting" role="status">
                <p className="s-title">Waiting for your teacher</p>
                <p className="s-help">This test was started on another device. Your teacher needs to allow it here. The test opens by itself.</p>
                <button type="button" className="ui-linkbtn" onClick={restart}>Cancel</button>
              </div>
            )}
          </section>
        )}
        {tab === 'test' && step === 'code' && (
          <ul className="s-ready" aria-label="Before you start">
            <li>
              <span className="s-ready-ico" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" strokeWidth="1.8" /><circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M12 8.8h8M9.2 13.6 5.2 6.7M14.8 13.6 10.8 20.5" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg></span>
              <span><strong>Google Chrome</strong><span>Voice works best in Chrome on a laptop or desktop.</span></span>
            </li>
            <li>
              <span className="s-ready-ico" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24"><path d="M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v5H5a1 1 0 0 1-1-1zM20 14h-3v5h2a1 1 0 0 0 1-1z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /></svg></span>
              <span><strong>A headset with a mic</strong><span>It keeps other voices out of your answer.</span></span>
            </li>
            <li>
              <span className="s-ready-ico" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24"><path d="M12 3l7 3v5.5c0 4.2-3 7.5-7 9.5-4-2-7-5.3-7-9.5V6z M9 12l2 2 4-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" /></svg></span>
              <span><strong>Your answers are safe</strong><span>Saved as you speak. A reload brings them back.</span></span>
            </li>
          </ul>
        )}

        {tab === 'practice' && (
          <section className="s-card" aria-labelledby="prac-h">
            <h1 id="prac-h" className="s-title">Practice</h1>
            <p className="s-help">No time limit and no results to publish. {papers.length ? 'Your teacher can see your practice on their papers, so they can help you. The built-in paper stays on this device.' : 'The built-in paper stays on this device.'} Say or tap a number.</p>
            <ul className="s-papers">
              {papers.map((p, i) => (
                <li key={p.code}>
                  <button type="button" className="s-paper" onClick={() => startPractice(p)}>
                    <span className="s-paper-n">{i + 1}</span>
                    <span className="s-paper-main"><strong>{p.title}</strong><span>From your teacher · {p.questions.length} questions</span></span>
                    <span className="s-cand-go">Start →</span>
                  </button>
                </li>
              ))}
              <li>
                <button type="button" className="s-paper" onClick={() => startPractice(null)}>
                  <span className="s-paper-n">{papers.length + 1}</span>
                  <span className="s-paper-main"><strong>{BUILT_IN.title}</strong><span>Built in · 8 questions · learn the voice commands</span></span>
                  <span className="s-cand-go">Start →</span>
                </button>
              </li>
            </ul>
          </section>
        )}

        {tab === 'results' && (
          <section className="s-card" aria-labelledby="res-h">
            <h1 id="res-h" className="s-title">My results</h1>
            {!result ? (
              <p className="s-help">Loading…</p>
            ) : !result.length ? (
              <Empty title="Nothing yet">After a test, your marks appear here and are read aloud.</Empty>
            ) : (
              <>
                <ul className="s-results">
                  {result.map(({ h, r }) => {
                    const pub = r?.status === 'published';
                    const got = pub ? r.questions.reduce((a, q) => a + (Number(q.marks) || 0), 0) : 0;
                    const max = pub ? r.questions.reduce((a, q) => a + (Number(q.max) || 0), 0) : 0;
                    return (
                      <li key={h.attempt_id} className={`s-res s-report${pub ? ' is-pub' : ''}`}>
                        <div className="s-res-head">
                          {pub && <ScoreRing got={got} max={max} />}
                          <div className="s-res-meta">
                            <p className="s-res-k">Result</p>
                            <p className="s-res-title">{r?.title || h.title}</p>
                            <p className="s-help">{h.studentName}{h.roll ? ` · Roll ${h.roll}` : ''}{h.at ? ` · ${new Date(h.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}` : ''}</p>
                          </div>
                          {pub ? <p className="s-res-score"><strong>{fmtNum(got)}</strong><span> / {fmtNum(max)}</span></p>
                            : <span className="ui-pill warn">{r?.status === 'not_submitted' ? 'Not submitted' : 'Waiting for marks'}</span>}
                        </div>
                        {pub && (
                          <ol className="s-qmarks s-qbars" aria-label="Marks and feedback for each question">
                            {r.questions.map((q) => {
                              const pct = Number(q.max) ? Math.round((Number(q.marks) / Number(q.max)) * 100) : 0;
                              return (
                                <li key={q.question_no}>
                                  <div className="s-qm-head"><span>Question {q.question_no}</span><strong>{fmtNum(q.marks)} / {fmtNum(q.max)}</strong></div>
                                  <div className={`s-bar${pct >= 75 ? ' is-good' : pct >= 40 ? ' is-mid' : ' is-low'}`} aria-hidden="true"><i style={{ width: `${pct}%` }} /></div>
                                  {q.feedback && <p className="s-qm-fb">{q.feedback}</p>}
                                </li>
                              );
                            })}
                          </ol>
                        )}
                        {h.receipt && (
                          <details className="s-more s-receipt-row">
                            <summary><span className="s-seal" aria-hidden="true">✓</span> Sealed{h.receipt.seal ? ` · ${h.receipt.seal}` : ''} · receipt for teachers and parents</summary>
                            <Receipt receipt={h.receipt} verify={verifyReceipt} />
                          </details>
                        )}
                      </li>
                    );
                  })}
                </ul>
                <button type="button" className="btn primary" onClick={() => begin((id) => resultsVoice(id))}>Read my results aloud</button>
              </>
            )}
          </section>
        )}

        </div>
        <Faq tab={tab} />
        </div>
      </main>
      <StatusBar
        items={[
          canListen() ? { label: 'Voice ready', tone: 'good' } : { label: 'Speech needs Google Chrome: type and click instead', tone: 'warn' },
          !online ? { label: 'Offline: answers stay on this device and are sent later', tone: 'warn' }
            : serverMode ? { label: 'Connected to the school', tone: 'good' } : { label: demo ? 'Demo: saved in this browser' : 'Saved in this browser only' },
        ]}
      />
    </div>
  );
}

/** A ring that fills to the share of marks, with the percentage in the middle. */
function ScoreRing({ got, max }) {
  const pct = max ? Math.max(0, Math.min(1, got / max)) : 0;
  const r = 30;
  const c = 2 * Math.PI * r;
  return (
    <svg className="s-ring" width="76" height="76" viewBox="0 0 76 76" aria-hidden="true">
      <circle cx="38" cy="38" r={r} fill="none" stroke="var(--line)" strokeWidth="7" />
      <circle cx="38" cy="38" r={r} fill="none" stroke={pct >= 0.75 ? 'var(--green)' : pct >= 0.4 ? 'var(--brand)' : '#b8372b'} strokeWidth="7" strokeLinecap="round"
        strokeDasharray={`${c * pct} ${c}`} transform="rotate(-90 38 38)" />
      <text x="38" y="43" textAnchor="middle" fontSize="16" fontWeight="700" fill="var(--ink)">{Math.round(pct * 100)}%</text>
    </svg>
  );
}

const SAY = (
  <ul className="s-say">
    <li><q>Awaaz, read my answer</q></li>
    <li><q>Change carbon dioxide to CO2</q></li>
    <li><q>their, T H E R E</q> (spell a word)</li>
    <li><q>Awaaz, undo</q></li>
    <li><q>Next question</q> · <q>Go to question 4</q></li>
    <li><q>Read the options</q> · <q>Option B</q> · <q>Lock it</q></li>
    <li><q>Time left</q> · <q>Where am I</q> · <q>Submit</q></li>
  </ul>
);
const FAQ = {
  how: ['How does a test work?', (
    <ol className="s-how">
      <li><strong>Hear each question.</strong> The app reads it aloud.</li>
      <li><strong>Answer by speaking.</strong> Your words are written exactly as you say them.</li>
      <li><strong>Check and fix.</strong> “Awaaz, read my answer”, or “change water to oxygen”.</li>
      <li><strong>Submit.</strong> Say “submit”, then “yes”. Your answers are sealed and sent to your teacher.</li>
    </ol>
  )],
  say: ['What can I say during a test?', SAY],
  fix: ['I said a wrong word. How do I fix it?', <p>Say “Awaaz”, then the change: “change water to oxygen”, “delete the word green”, or “undo”. The app reads the new sentence back so you know it worked.</p>],
  spell: ['A word sounds like another one. How do I get the right one?', <p>Spell it straight after the word: “he was their, T H E R E”. The letters become the word, and the sound-alike word before it is replaced, so your answer says “there”. You can also spell after a pause, or say “Awaaz, change their to T H E R E”.</p>],
  start: ['How does a student start without seeing the screen?', <p>Press any key, or tap anywhere that is not a button: browsers allow no sound before that first touch. Then the student says the test code (in parts is fine), their name, and “yes”. The test starts by itself. After that, saying “Awaaz” wakes the voice guide.</p>],
  lang: ['Which languages can I use?', <p>English, हिंदी, தமிழ், മലയാളം, తెలుగు or ಕನ್ನಡ: pick one at the top, or say its name at any time. The app switches only if this device has a voice for it, so nobody is left in silence (Android phones usually have them all). In Malayalam, Telugu and Kannada the questions are read and answered in your language, and the app’s instructions are in English for now. Hinglish is kept exactly as you say it.</p>],
  change: ['Does the computer change my answer?', <p>Never. Your words are kept exactly as spoken, and every answer, fix and choice is sealed in a record that can’t be edited. A computer may suggest marks, but your teacher decides each one.</p>],
  practice: ['Who sees my practice?', <p>Practice has no time limit and no results to publish. If you practise a paper from your teacher, your teacher can see your answers so they can help you. The built-in practice paper stays on this device and is sent to nobody. Practice is the best way to learn the voice commands before a test.</p>],
  results: ['How are my marks decided, and when do I get them?', <p>Your teacher checks every answer. A computer suggests marks and quotes your own words; your teacher decides. Your marks come here after your teacher publishes them. Say “my results” any time to hear them.</p>],
  noise: ['It is noisy here. What helps?', <p>A headset with a microphone close to your mouth. The app hears everyone near the microphone, so in a busy room a headset makes the biggest difference.</p>],
};
const FAQ_ORDER = {
  test: ['how', 'start', 'say', 'fix', 'spell', 'lang', 'change', 'noise'],
  practice: ['practice', 'say', 'fix', 'spell', 'lang', 'noise'],
  results: ['results', 'change', 'start', 'lang'],
};

/** Questions and answers under the main task: numbered cards, one open at a time, opening smoothly. */
function Faq({ tab }) {
  const keys = FAQ_ORDER[tab] || FAQ_ORDER.test;
  const [open, setOpen] = useState(null);
  return (
    <section className="s-faq" aria-labelledby="faq-h">
      <div className="s-faq-intro">
        <span className="s-faq-mark" aria-hidden="true"><i /><i /><i /><i /><i /></span>
        <p className="s-faq-kicker">Help</p>
        <h2 id="faq-h">Questions, answered</h2>
        <p>For students, teachers and parents. Anything else, ask your teacher.</p>
      </div>
      <div className="s-faq-list">
        {keys.map((k, n) => {
          const [q, a] = FAQ[k];
          const on = open === k;
          return (
            <div key={k} className={`s-faq-item${on ? ' is-open' : ''}`}>
              <h3>
                <button type="button" aria-expanded={on} aria-controls={`faq-${k}`} id={`faq-${k}-q`} onClick={() => setOpen(on ? null : k)}>
                  <span className="s-faq-n" aria-hidden="true">{String(n + 1).padStart(2, '0')}</span>
                  <span className="s-faq-q">{q}</span>
                  <svg className="s-faq-chev" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </button>
              </h3>
              <div className="s-faq-wrap" id={`faq-${k}`} role="region" aria-labelledby={`faq-${k}-q`} inert={on ? undefined : ''} aria-hidden={!on}>
                <div className="s-faq-a">{a}</div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
