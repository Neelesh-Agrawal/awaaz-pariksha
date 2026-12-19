// Teacher dashboard: tabs for Classes · Tests · Results · Analytics, opened at /teacher.
// AI-drafted question papers that the teacher edits, approves and publishes with a 6-digit code.
// The AI only drafts. Nothing reaches a student until the teacher publishes.
// Everything is clickable; the Voice button adds spoken navigation ("open class 8 B",
// "publish this test", "how did the class do"), parsed by plain rules in lib/voiceNav.js.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getStore } from '../lib/store/index.js';
import { navigate, currentPath, onNavigate } from '../lib/nav.js';
import { parseClassList } from '../lib/classList.js';
import { seedDemo, DEMO_REQUEST, DEMO_SCHOOL } from '../lib/demoData.js';
import { validatePaper, normalizePaperInput } from '../../shared/paperAgent.js';
import { parsePaper } from '../lib/paperParser.js';
import { fileToText } from '../lib/pdfText.js';
import { OPTION_LETTERS } from '../data/questions.js';
import { answerText } from '../lib/sentences.js';
import { totalOf } from '../../shared/markAgent.js';
import { sha256Hex } from '../lib/audioStore.js';
import Receipt from '../ui/Receipt.jsx';
import { teacherCommand, newTestCommand, classPageCommand, testPageCommand, splitCommands, TEACHER_VOICE_HELP } from '../lib/voiceNav.js';
import { isDemo, enterDemo, leaveDemo } from '../lib/demoMode.js';
import { speak, listen, stopVoice, canListen, startWake, micAllowed } from '../student/voice.js';
import { BrandMark, VoiceDock, PageHead, Empty, Stat, StatusBar, useOnline, useAiStatus } from '../ui/Shell.jsx';
import { toast, confirmDialog } from '../ui/feedback.jsx';
import { SignIn, Onboard, Profile } from './pages/Account.jsx';
import ClassPage from './pages/ClassPage.jsx';
import { gradeOf, splitClass, KINDS, kindOf, kindLabel, inKind, dueText, subjectsOf } from './util.js';
import NewTest from './pages/NewTest.jsx';
import PracticePage from './pages/PracticePage.jsx';
import BankPage from './pages/BankPage.jsx';
import TestPage from './pages/TestPage.jsx';
import './teacher.css';
import './pages/pages.css';
import { TeacherFrame, Overview, OverviewSkeleton, Icon, Modal, todoList } from './Frame.jsx';

const LANGS = [
  ['en-IN', 'English'],
  ['hi-IN', 'Hindi'],
  ['ta-IN', 'Tamil'],
  ['ml-IN', 'Malayalam'],
  ['te-IN', 'Telugu'],
  ['kn-IN', 'Kannada'],
];
const className = (c) => (c ? `${c.name}${c.section ? ` ${c.section}` : ''}` : 'No class');
const clean2 = (x) => String(x || '').toLowerCase().replace(/\s+/g, ' ').trim();
const go = (path) => {
  navigate(`/teacher${path === '/' ? '' : path}`);
};
const when = (iso) => (iso ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—');
const spacedCode = (c) => (c ? c.replace(/(\d{3})(\d{3})/, '$1 $2') : '—');

function useRoute() {
  const read = () => currentPath().replace(/^\/teacher/, '') || '/';
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => setRoute(read());
    return onNavigate(on);
  }, []);
  return route;
}

/** Which tab a route belongs to. */
const tabOf = (route) => {
  if (/^\/(tests|new|test\/)/.test(route)) return 'tests';
  if (/^\/(results|practice\/)/.test(route)) return 'results';
  if (/^\/analytics/.test(route)) return 'analytics';
  if (/^\/bank/.test(route)) return 'bank';
  if (/^\/(classes|class\/)/.test(route)) return 'classes';
  if (route === '/profile') return 'profile';
  return 'overview';
};

/** One line per published test, for "how did the class do". */
export function summarise({ tests, classes, attempts, counts, marks = [], students = {} }) {
  const live = tests.filter((t) => t.status === 'published');
  if (!live.length) return 'No published tests yet.';
  return live
    .map((t) => {
      const mine = attempts.filter((a) => a.test_id === t.id);
      const done = mine.filter((a) => a.submitted_at).length;
      const size = counts[t.class_id] ?? 0;
      const cls = classes.find((c) => c.id === t.class_id);
      const writing = mine.length - done;
      const ins = testInsights(t, attempts, marks, students);
      let line = `${t.title}${cls ? `, ${className(cls)}` : ''}: ${done} of ${size} submitted${writing ? `, ${writing} still writing` : ''}.`;
      if (ins.marked) {
        line += ` Average ${fmt(ins.avg)} out of ${ins.max}.`;
        const weak = [...ins.perQ].filter((q) => q.pct != null).sort((a, b) => a.pct - b.pct)[0];
        if (weak && weak.pct < 70) line += ` Weakest: question ${weak.n}, ${weak.pct} percent.`;
        if (ins.topMissed[0]) line += ` Most missed point: ${String(ins.topMissed[0].point).replace(/[.\s]+$/, '')}.`;
        if (ins.needHelp.length) line += ` ${ins.needHelp.length} ${ins.needHelp.length === 1 ? 'student needs' : 'students need'} help: ${ins.needHelp.slice(0, 3).map((x) => x.student?.name).filter(Boolean).join(', ')}.`;
      }
      return line;
    })
    .join(' ');
}

export default function TeacherApp() {
  const [store, setStore] = useState(null);
  const [session, setSession] = useState(undefined);
  const [me, setMe] = useState(null);
  const [data, setData] = useState({ classes: [], tests: [], attempts: [], counts: {}, students: {}, marks: [], loaded: false });
  const [voice, setVoice] = useState('off');
  const [dock, setDock] = useState({ said: '', heard: '' });
  const say = useCallback((msg) => toast(msg, /could not|failed|error|not allowed|cannot|denied|refused/i.test(msg) ? 'error' : 'good'), []);
  const route = useRoute();
  const demo = isDemo();
  const online = useOnline();
  const aiOn = useAiStatus();

  const refresh = useCallback(async (s) => {
    const st = s || store;
    const sess = await st.getSession();
    setSession(sess);
    setMe(sess?.onboarded ? await st.me() : null);
  }, [store]);

  const reload = useCallback(async () => {
    if (!store || !me) return;
    const classes = await store.listClasses();
    const [tests, attempts] = await Promise.all([store.listTests(), store.listAttempts ? store.listAttempts() : []]);
    const counts = {};
    const students = {};
    await Promise.all(classes.map(async (c) => {
      students[c.id] = await store.listStudents(c.id);
      counts[c.id] = students[c.id].length;
    }));
    const rejoins = store.listRejoinRequests ? await store.listRejoinRequests() : [];
    const done = attempts.filter((a) => a.submitted_at).map((a) => a.id);
    const marks = done.length && store.listMarks ? await store.listMarks(done) : [];
    const practice = store.listPracticeAttempts ? await store.listPracticeAttempts().catch(() => []) : [];
    setData({ classes, tests, attempts, counts, students, marks, rejoins, practice, loaded: true });
  }, [store, me]);

  useEffect(() => {
    document.title = 'Teacher · Awaaz Pariksha';
    getStore()
      .then(async (s) => {
        setStore(s);
        await refresh(s);
      })
      .catch((e) => say(e.message));
    return () => stopVoice();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { reload().catch((e) => say(e.message)); }, [reload, route, say]);
  // Results and Analytics stay live: new submissions appear without a reload.
  useEffect(() => {
    if (!['results', 'analytics'].includes(tabOf(route)) && !data.rejoins?.length) return undefined;
    const timer = setInterval(() => {
      if (!document.hidden) reload().catch(() => {});
    }, 8000);
    return () => clearInterval(timer);
  }, [route, reload, data.rejoins?.length]);
  // Recordings older than 30 days are deleted when the school's dashboard opens.
  useEffect(() => {
    if (store && me && store.cleanupAudio) store.cleanupAudio().catch(() => {});
  }, [store, me]);

  // ── voice: stays on, listens, acts, says what happened, listens again ──
  // The rules understand the usual phrasings; when they do not, the AI picks one of the actions
  // on screen (/api/command). "Stop" or the Voice button (Alt+V) turns it off.
  const voiceRun = useRef(0);
  const dataRef = useRef(data);
  const routeRef = useRef(route);
  const lastClass = useRef(null); // the class created or opened by voice, for \"…for it\"
  dataRef.current = data;
  routeRef.current = route;
  const talk = async (text, id) => {
    if (id !== voiceRun.current) return;
    setDock((d) => ({ ...d, said: text }));
    setVoice('speaking');
    await speak(text, 'en-IN');
  };
  const voiceOff = (msg = '') => {
    voiceRun.current++;
    stopVoice();
    setVoice('off');
    if (msg) setDock({ said: msg, heard: '' });
  };
  const aiActions = () => {
    const d = dataRef.current;
    const list = [
      { id: 'go:/classes', label: 'Open the Classes tab' },
      { id: 'go:/tests', label: 'Open the Tests tab' },
      { id: 'go:/results', label: 'Open the Results tab' },
      { id: 'go:/analytics', label: 'Open the Analytics tab' },
      { id: 'go:/new', label: 'Create a new test' },
      { id: 'go:/classes', label: 'Create or add a new class' },
      { id: 'go:/profile', label: 'Open my profile' },
      { id: 'summary', label: 'Tell me how the class did' },
      { id: 'help', label: 'Tell me what I can say' },
      { id: 'publish', label: 'Publish the open test' },
      { id: 'unpublish', label: 'Unpublish the open test' },
      { id: 'suggestMarks', label: 'Let the AI suggest marks' },
      { id: 'approveAll', label: 'Approve all suggested marks' },
      { id: 'setMark', label: 'Give a number of marks to question q' },
      { id: 'acceptMark', label: 'Accept the suggested mark for question q' },
      { id: 'readAnswer', label: "Read the student's answer to question q" },
      { id: 'playAnswer', label: "Play the student's voice for question q" },
      { id: 'nextStudent', label: 'Next student' },
      { id: 'prevStudent', label: 'Previous student' },
      { id: 'publishResults', label: 'Publish results to students' },
      { id: 'stopVoice', label: 'Stop listening' },
      { id: 'signout', label: 'Sign out' },
    ];
    const r = routeRef.current;
    if (/^\/test\//.test(r)) {
      list.unshift(
        { id: 'tp:add', label: 'Add a question to the test that is open now' },
        { id: 'tp:add-mcq', label: 'Add a multiple-choice question to the open test' },
        { id: 'tp:guides', label: 'Write the marking guides for the open test with AI' },
        { id: 'tp:summary', label: 'Tell me about the open test (questions, marks)' },
        { id: 'tp:save', label: 'Save the open test' },
      );
      list.find((x) => x.id === 'go:/new').label = 'Make a brand-new, separate test (not this one)';
    }
    if (/^\/class\//.test(r)) list.unshift({ id: 'class:read', label: 'Tell me the students in the open class' }, { id: 'class:help', label: 'Add or remove students in the open class' });
    for (const c of d.classes) list.push({ id: `go:/class/${c.id}`, label: `Open class ${className(c)}` });
    for (const t of d.tests) {
      list.push({ id: `go:/test/${t.id}`, label: `Open the test "${t.title}"` });
      list.push({ id: `go:/results/${t.id}`, label: `Results of "${t.title}"` });
    }
    return list;
  };
  const askAi = async (heard) => {
    try {
      const actions = aiActions();
      const r = await fetch('/api/command', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: heard, actions }) });
      const out = await r.json();
      if (!out?.id || out.id === 'none') return null;
      if (out.id.startsWith('tp:')) return { type: 'tp', op: out.id === 'tp:add-mcq' ? 'add' : out.id.slice(3), kind: out.id === 'tp:add-mcq' ? 'mcq' : 'text', count: 1, text: '', ai: true };
      if (out.id === 'class:read') return { type: 'classRead', ai: true };
      if (out.id === 'class:help') return { type: 'classSay', say: 'Say add, then each roll number and name. For example: add roll 1 Neelesh, roll 2 Aryan. Or say remove roll 2.', ai: true };
      if (out.id.startsWith('go:')) {
        const path = out.id.slice(3);
        const named = { '/new': 'a new test', '/profile': 'your profile', '/classes': 'Classes', '/tests': 'Tests', '/results': 'Results', '/analytics': 'Analytics' }[path];
        const label = named || actions.find((x) => x.id === out.id)?.label.replace(/^Open (the )?/, '') || '';
        return { type: 'go', path: out.id.slice(3), label, ai: true };
      }
      return { type: out.id, q: out.q || undefined, marks: out.marks, ai: true };
    } catch {
      return null;
    }
  };
  /** Carries out one command; resolves with what to say. */
  const perform = (cmd) => {
    const d = dataRef.current;
    const r = routeRef.current;
    if (cmd.type === 'help') {
      if (/^\/class\//.test(r)) return 'On a class page you can say: add roll 1 Neelesh, roll 2 Aryan. Remove roll 2. How many students. Or go anywhere: open the tests, new test for this class.';
      if (/^\/test\//.test(r)) return 'On a test you can say: add a question. Add a multiple choice question. Question 3 should be, then the question. Question 2 is worth 4 marks. Make question 3 multiple choice. Option A of question 3 is, then the text. The correct answer for question 3 is B. Remove question 4. Read question 2. Write the marking guides with AI. How many questions. Publish this test.';
      if (r === '/new') return 'Say the class, the subject and the chapters, like class 8 B, subject science, chapters photosynthesis. Then the number of questions, marks and time if you want. Then say draft it with AI.';
      return TEACHER_VOICE_HELP;
    }
    if (cmd.type === 'tp' || /^class(Add|Remove|Read|Say)$/.test(cmd.type)) {
      return new Promise((resolve) => {
        const detail = { ...cmd, handled: false, done: resolve };
        window.dispatchEvent(new CustomEvent('awaaz:page', { detail }));
        if (!detail.handled) resolve(cmd.type === 'tp' ? 'Open a test first.' : 'Open a class first.');
      });
    }
    if (cmd.type === 'newTest') {
      return new Promise((resolve) => {
        const detail = { ...cmd, handled: false, done: resolve };
        window.dispatchEvent(new CustomEvent('awaaz:newtest', { detail }));
        if (!detail.handled) resolve('Open New test first.');
      });
    }
    if (cmd.type === 'go') {
      if (cmd.path === '/new') {
        window.__awaazNewTest = cmd.prefill || null;
        go(cmd.path);
        const c = cmd.prefill && d.classes.find((x) => x.id === cmd.prefill.classId);
        return `New test${c ? ` for ${className(c)}` : ''}. Say ${c ? '' : 'the class, '}the subject and the chapters, then say draft it with AI.`;
      }
      go(cmd.path);
      return `Opening ${cmd.label}.`;
    }
    if (cmd.type === 'summary') {
      go('/analytics');
      return summarise(d);
    }
    if (cmd.type === 'publish' || cmd.type === 'unpublish') {
      if (!/^\/test\//.test(r)) return 'Open a test first, then say publish.';
      window.dispatchEvent(new CustomEvent('awaaz:teacher', { detail: cmd.type }));
      return cmd.type === 'publish' ? 'Publishing. Please confirm on screen.' : 'Unpublishing.';
    }
    if (['approveAll', 'setMark', 'acceptMark', 'readAnswer', 'playAnswer', 'nextStudent', 'prevStudent', 'publishResults', 'suggestMarks'].includes(cmd.type)) {
      return new Promise((resolve) => {
        const detail = { ...cmd, handled: false, done: resolve };
        window.dispatchEvent(new CustomEvent('awaaz:mark', { detail }));
        if (!detail.handled) resolve(cmd.type === 'publishResults' || cmd.type === 'suggestMarks' ? 'Open a test in Results first.' : "Open a student's answers in Results first.");
        setTimeout(() => resolve(''), 60000);
      });
    }
    if (cmd.type === 'student') {
      navigate('/student');
      return '';
    }
    if (cmd.type === 'createClass') {
      const dup = d.classes.find((c) => gradeOf(c.name).key === gradeOf(cmd.name).key && clean2(c.section || '') === clean2(cmd.section || ''));
      if (dup) {
        lastClass.current = dup.id;
        go(`/class/${dup.id}`);
        return `${className(dup)} is already there. Opening it.`;
      }
      return store
        .createClass({ name: d.classes.find((c) => gradeOf(c.name).key === gradeOf(cmd.name).key)?.name || cmd.name, section: cmd.section })
        .then(async (c) => {
          await reload();
          lastClass.current = c.id;
          go(`/class/${c.id}`);
          toast(`Added ${className(c)}.`);
          return `Created ${className(c)}. Now add the students: upload or paste the list.`;
        })
        .catch((e) => e.message || 'Could not create the class.');
    }
    if (cmd.type === 'signout') {
      // Say it first, then stop listening: the sign-in screen has no voice loop.
      return talk('Signing out. Goodbye.', voiceRun.current).then(() => {
        voiceOff();
        signOut();
        return '';
      });
    }
    return '';
  };
  const onMic = async (initial = '') => {
    if (typeof initial !== 'string') initial = '';
    if (voice !== 'off') return voiceOff('Voice is off.');
    if (!canListen()) return setDock({ said: 'This browser cannot hear speech. Use Google Chrome, or click instead.', heard: '' });
    const id = ++voiceRun.current;
    let quietTurns = 0;
    setDock({ said: 'Listening. Say what you want, like “open class 8 B”. Say “stop” to end.', heard: '' });
    while (id === voiceRun.current) {
      setVoice('listening');
      const heard = initial || (await listen({ lang: 'en-IN', timeoutMs: 10000 }));
      initial = '';
      if (id !== voiceRun.current) return undefined;
      if (!heard) {
        quietTurns++;
        if (quietTurns >= 3) return voiceOff('Voice turned off after a quiet minute. Press Voice (Alt+V) to talk again.');
        continue;
      }
      quietTurns = 0;
      setDock({ said: '', heard });
      setVoice('busy');
      // Several instructions at once ("create class 8 B and then a new test for it"): one by one, in order.
      const parts = splitCommands(heard);
      let stopNow = false;
      for (let k = 0; k < parts.length && id === voiceRun.current; k++) {
        const part = parts[k];
        // The class on screen counts as "this class" too.
        const onClass = (routeRef.current.match(/^\/class\/([^/]+)/) || [])[1];
        const ctx = { classes: dataRef.current.classes, tests: dataRef.current.tests, lastClassId: onClass || lastClass.current };
        // On the New test page, the form's own words come first ("class 8 B" selects it there).
        const r0 = routeRef.current;
        let cmd = r0 === '/new' ? newTestCommand(part, ctx) : /^\/class\//.test(r0) ? classPageCommand(part) : /^\/test\//.test(r0) ? testPageCommand(part) : null;
        if (!cmd) cmd = teacherCommand(part, ctx);
        // In a noisy room the microphone also hears other people. Long talk that names nothing on this
        // dashboard is background chatter: show it, don't send it to the AI, don't answer it.
        const chatter = !cmd && parts.length === 1 && part.split(/\s+/).length > 9 && !/\b(open|show|go|class|test|result|analytic|mark|publish|create|new|sign|log|help|stop|student|question|approve|accept|read|play)\w*/i.test(part);
        if (chatter) {
          setDock({ said: 'That sounded like other people talking, so I ignored it. A headset helps in a noisy room.', heard });
          break;
        }
        if (!cmd) cmd = await askAi(part);
        if (id !== voiceRun.current) return undefined;
        if (!cmd) {
          await talk(parts.length > 1 ? `Sorry, I did not get: ${part}.` : 'Sorry, I did not get that. Say help to hear what you can say.', id);
          break;
        }
        if (cmd.type === 'stopVoice') {
          stopNow = true;
          break;
        }
        if (cmd.type === 'go' && /^\/class\//.test(cmd.path)) lastClass.current = cmd.path.split('/')[2];
        const msg = await perform(cmd);
        if (msg) await talk(msg, id);
        // Let the page change before the next instruction (it may belong to the new page).
        if (k < parts.length - 1) await new Promise((r) => setTimeout(r, 350));
      }
      if (stopNow) return voiceOff('Voice is off.');
    }
    return undefined;
  };
  useEffect(() => {
    const onKey = (e) => {
      if (e.altKey && (e.key === 'v' || e.key === 'V')) {
        e.preventDefault();
        onMic();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  // Wake word: saying "Awaaz" (or "Awaaz, open class 8 B") starts voice, no click needed.
  // Only while voice is idle, and only once the microphone is already allowed.
  const onMicRef = useRef(onMic);
  onMicRef.current = onMic;
  useEffect(() => {
    if (voice !== 'off' || !me || !canListen()) return undefined;
    let stop = () => {};
    let cancelled = false;
    micAllowed().then((ok) => {
      if (!ok || cancelled) return;
      stop = startWake({ onWake: (rest) => onMicRef.current(rest) });
    });
    return () => {
      cancelled = true;
      stop();
    };
  }, [voice, me]);

  const signOut = async () => {
    if (demo) {
      leaveDemo();
      window.location.reload();
      return;
    }
    await store.signOut();
    await refresh();
    go('/');
  };

  const ribbon = demo && (
    <div className="ui-ribbon"><div className="ui-ribbon-in">
      <span>Demo mode: a sample school saved in this browser only. Students can join test 427 913 in this browser.</span>
      <button type="button" onClick={() => { leaveDemo(); window.location.reload(); }}>Leave the demo</button>
    </div></div>
  );

  if (!store || session === undefined || !me) {
    return (
      <div className="auth">
        <aside className="auth-side" aria-label="About Awaaz Pariksha">
          <a className="auth-brand" href="/"><BrandMark size={34} /><span>Awaaz Pariksha</span></a>
          <div className="auth-pitch">
            <p className="auth-k">For teachers, schools and NGOs</p>
            <h2>The exam room, by voice.</h2>
            <ul>
              <li><Icon name="spark" size={18} /> Draft a paper from your chapters in minutes</li>
              <li><Icon name="seal" size={18} /> Students answer by voice; every answer is sealed</li>
              <li><Icon name="check" size={18} /> AI suggests marks with proof. You decide every one</li>
              <li><Icon name="analytics" size={18} /> See what to teach again, and who needs help</li>
            </ul>
          </div>
          <p className="auth-foot"><a href="/privacy">Privacy</a> · <a href="/student">Student app</a> · <a href="/">Website</a></p>
        </aside>
        <main className="auth-main" id="main">
          {ribbon}
          <div className="auth-in">
            {!store || session === undefined ? <div className="tf-skel" style={{ height: 380, width: '100%' }} aria-label="Loading" />
              : !session ? <SignIn store={store} onDone={() => refresh()} />
                : <Onboard store={store} onDone={() => refresh()} />}
          </div>
        </main>
      </div>
    );
  }

  const tab = tabOf(route);
  const todo = data.loaded ? todoList(data, settledRows) : [];
  const toMark = todo.filter((x) => x.key[0] === 'u' || x.key[0] === 'c').length;

  let page;
  const m = route.match(/^\/(class|test|results)\/([\w-]+)$/);
  const mr = route.match(/^\/results\/([\w-]+)\/([\w-]+)$/);
  const mp = route.match(/^\/practice\/([\w-]+)$/);
  if (mp) page = <PracticePage store={store} id={mp[1]} data={data} reload={reload} />;
  else if (route === '/new') page = <NewTest store={store} />;
  else if (route === '/profile') page = <Profile store={store} me={me} onSignOut={signOut} onSaved={() => refresh()} />;
  else if (mr) page = <MarkReview store={store} testId={mr[1]} attemptId={mr[2]} data={data} say={say} reload={reload} />;
  else if (m?.[1] === 'class') page = <ClassPage store={store} id={m[2]} reload={reload} />;
  else if (m?.[1] === 'test') page = <TestPage store={store} id={m[2]} reload={reload} />;
  else if (m?.[1] === 'results') page = <ResultsDetail store={store} id={m[2]} data={data} say={say} reload={reload} />;
  else if (tab === 'tests') page = <TestsTab data={data} />;
  else if (tab === 'results') page = <ResultsTab data={data} />;
  else if (tab === 'analytics') page = <AnalyticsTab data={data} />;
  else if (tab === 'bank') page = <BankPage store={store} data={data} />;
  else if (tab === 'classes') page = <ClassesTab store={store} data={data} say={say} reload={reload} />;
  else page = data.loaded ? <Overview me={me} data={data} todo={todo} settled={settledRows} /> : <OverviewSkeleton />;

  return (
    <TeacherFrame
      me={me}
      demo={demo}
      tab={tab}
      route={route}
      data={data}
      todoCount={toMark}
      voice={voice}
      onMic={onMic}
      onSignOut={signOut}
      onLeaveDemo={() => { leaveDemo(); window.location.reload(); }}
      footer={(
      <StatusBar
        items={[
          !online ? { label: 'Offline: changes cannot be saved until the connection returns', tone: 'warn' }
            : store.mode === 'online' ? { label: 'School database connected', tone: 'good' } : { label: demo ? 'Demo school: saved in this browser' : 'Saved in this browser only', tone: '' },
          aiOn === null ? { label: 'Checking the AI…' } : aiOn ? { label: 'AI drafting and mark suggestions on', tone: 'good' }
            : { label: 'AI off: upload or type papers; multiple choice is still marked, written answers by hand', tone: 'warn' },
          canListen() ? { label: 'Voice commands ready', tone: 'good' } : { label: 'Voice needs Google Chrome; everything also works by click', tone: 'warn' },
        ]}
      />
      )}
    >
      <RejoinRequests store={store} data={data} say={say} reload={reload} />
      <div className="tf-page" key={route}>{page}</div>
      <VoiceDock
        state={voice}
        said={dock.said}
        heard={dock.heard}
        hint="Say “Awaaz” any time, or press Voice (Alt+V). Try “open class 8 B”, “how did the class do”."
        onMic={onMic}
        onClose={voice === 'off' ? () => setDock({ said: '', heard: '' }) : undefined}
      />
    </TeacherFrame>
  );
}


/** "Riya wants to continue on another device": the teacher allows or refuses. */
function RejoinRequests({ store, data, say, reload }) {
  const list = data.rejoins || [];
  if (!list.length) return null;
  const who = (r) => {
    const a = data.attempts.find((x) => x.id === r.attempt_id);
    const t = a && data.tests.find((x) => x.id === a.test_id);
    const s = a && t && (data.students[t.class_id] || []).find((x) => x.id === a.student_id);
    return { name: s?.name || 'A student', roll: s?.roll, test: t?.title || 'a test' };
  };
  const decide = async (r, allow) => {
    try {
      await store.decideRejoin(r.id, allow);
      say(allow ? `${who(r).name} can continue on the new device. The old device stops saving.` : `Refused. ${who(r).name} stays on the first device.`);
      reload();
    } catch (e) {
      say(e.message);
    }
  };
  return (
    <section className="ui-sheet t-rejoin" aria-label="Rejoin requests" role="alert">
      <p className="ui-section-title">Asking to continue on another device</p>
      <ul>
        {list.map((r) => {
          const w = who(r);
          return (
            <li key={r.id}>
              <span><strong>{w.name}</strong>{w.roll ? ` · Roll ${w.roll}` : ''} · {w.test} · {when(r.created_at)}</span>
              <span className="t-row">
                <button type="button" className="btn primary t-small" onClick={() => decide(r, true)}>Allow</button>
                <button type="button" className="btn t-small" onClick={() => decide(r, false)}>Refuse</button>
              </span>
            </li>
          );
        })}
      </ul>
      <p className="muted small">Allow only if you can see it is the same student, for example after their laptop broke.</p>
    </section>
  );
}

// ───────────────────────────── Classes tab ─────────────────────────────

const initialsOf = (name = '') => name.split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase();

const nextSection = (list) => {
  const used = new Set(list.map((c) => (c.section || '').toUpperCase()));
  for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') if (!used.has(ch)) return ch;
  return '';
};

function ClassesTab({ store, data, say, reload }) {
  const [adding, setAdding] = useState(null); // null, or { name, section } to start the dialog with
  const [q, setQ] = useState('');
  const { classes, counts, loaded, tests, attempts } = data;
  useEffect(() => {
    if (loaded && window.location.hash === '#add') setAdding({});
  }, [loaded]);
  if (!loaded) return <div className="tf-skel" style={{ height: 320 }} />;
  const totalStudents = Object.values(counts).reduce((a, b) => a + (b || 0), 0);
  const stat = (c) => ({
    live: tests.filter((t) => t.class_id === c.id && t.status === 'published').length,
    sub: attempts.filter((a) => a.submitted_at && tests.some((t) => t.id === a.test_id && t.class_id === c.id)).length,
    kids: counts[c.id] ?? 0,
  });
  const words = q.trim().toLowerCase().replace(/\s+/g, ' ');
  const matches = (c) => !words || className(c).toLowerCase().includes(words) || `${gradeOf(c.name).num}${c.section}`.toLowerCase() === words.replace(/\s/g, '');
  const groups = [];
  for (const c of classes) {
    const g = gradeOf(c.name);
    let grp = groups.find((x) => x.key === g.key);
    if (!grp) groups.push((grp = { key: g.key, num: g.num, all: [] }));
    grp.all.push({ c, ...stat(c) });
  }
  groups.sort((a, b) => a.num - b.num || a.key.localeCompare(b.key));
  for (const g of groups) {
    g.all.sort((a, b) => (a.c.section || '').localeCompare(b.c.section || '', 'en', { numeric: true }));
    g.shown = g.all.filter((x) => matches(x.c));
  }
  const visible = groups.filter((g) => g.shown.length);
  const close = () => {
    setAdding(null);
    if (window.location.hash === '#add') window.history.replaceState(null, '', window.location.pathname);
  };
  return (
    <>
      <div className="tl-head">
        <div>
          <h1>Classes</h1>
          <p>{classes.length ? `${groups.length} ${groups.length === 1 ? 'grade' : 'grades'} · ${classes.length} ${classes.length === 1 ? 'section' : 'sections'} · ${totalStudents} students. ` : ''}Students join a test by saying their name or roll number, which is matched to their class list.</p>
        </div>
        <div className="tl-actions"><button type="button" className="btn primary" onClick={() => setAdding({})}><Icon name="plus" size={18} /> Add class</button></div>
      </div>
      {classes.length > 0 && (
        <>
          <div className="tl-bar">
            <label className="tl-find"><Icon name="search" size={18} /><span className="sr-only">Find a class</span><input type="search" placeholder="Find a class, like 6B" value={q} onChange={(e) => setQ(e.target.value)} /></label>
            {groups.length > 1 && (
              <nav className="cg-jump" aria-label="Jump to a grade">
                {groups.map((g) => <a key={g.key} href={`#grade-${g.num}`} onClick={(e) => { e.preventDefault(); document.getElementById(`grade-${g.num}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}>{g.num < 1000 ? g.num : g.key}</a>)}
              </nav>
            )}
          </div>
          <div className="cg-list">
            {visible.map((g) => {
              const kids = g.all.reduce((a, x) => a + x.kids, 0);
              return (
                <section key={g.key} id={`grade-${g.num}`} className="cg-grade" aria-labelledby={`grade-h-${g.num}`}>
                  <header className="cg-head">
                    <h2 id={`grade-h-${g.num}`}>{g.key}</h2>
                    <span className="cg-meta">{g.all.length} {g.all.length === 1 ? 'section' : 'sections'} · {kids} {kids === 1 ? 'student' : 'students'}</span>
                  </header>
                  <ul className="cg-secs">
                    {g.shown.map(({ c, kids: n, live, sub }) => (
                      <li key={c.id}>
                        <a className="cg-sec" href={`/teacher/class/${c.id}`} aria-label={`${className(c)}: ${n} students, ${live} live tests, ${sub} submitted`}>
                          <span className="cg-letter">{c.section || '–'}</span>
                          <span className="cg-stats">
                            <span>{n ? <><b>{n}</b> students</> : <span className="tl-warn">No students yet</span>}</span>
                            <span><b>{live}</b> live · <b>{sub}</b> submitted</span>
                          </span>
                        </a>
                      </li>
                    ))}
                    {!words && (
                      <li>
                        <button type="button" className="cg-sec cg-add" onClick={() => setAdding({ name: g.all[0].c.name, section: nextSection(g.all.map((x) => x.c)) })}>
                          <Icon name="plus" size={18} /><span>Add section{nextSection(g.all.map((x) => x.c)) ? ` ${nextSection(g.all.map((x) => x.c))}` : ''}</span>
                        </button>
                      </li>
                    )}
                  </ul>
                </section>
              );
            })}
            {!visible.length && <p className="tf-muted">No class matches “{q}”.</p>}
          </div>
        </>
      )}
      {!classes.length && (
        <Empty
          title="No classes yet"
          action={
            <span className="t-row">
              <button type="button" className="btn primary" onClick={() => setAdding({})}>Add a class</button>
              <button type="button" className="btn" onClick={async () => { try { const r = await seedDemo(store); say(`Demo class and backup test added. Test code ${r.code}.`); reload(); } catch (e) { say(e.message); } }}>
                Add the demo class and backup test
              </button>
            </span>
          }
        >
          Add your first class, then paste or upload its list of students. Or start with a ready demo class.
        </Empty>
      )}
      {adding && <AddClassDialog store={store} classes={classes} say={say} onClose={close} start={adding} />}
    </>
  );
}

function AddClassDialog({ store, classes, say, onClose, start = {} }) {
  const [name, setName] = useState(start.name || '');
  const [section, setSection] = useState(start.section || '');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return setErr('Enter the class, for example “Class 8” or “8B”.');
    const { name: n, section: sec } = splitClass(name, section);
    // A new section joins its grade under the grade's existing name ("Class 6", not "6").
    const g = gradeOf(n);
    const same = classes.find((c) => gradeOf(c.name).key === g.key);
    const finalName = same && g.num < 1000 ? same.name : n;
    if (classes.some((c) => gradeOf(c.name).key === g.key && (c.section || '').toLowerCase() === sec.toLowerCase())) return setErr(`${finalName}${sec ? ` ${sec}` : ''} is already in your list.`);
    setBusy(true);
    try {
      const c = await store.createClass({ name: finalName, section: sec });
      say(`Added ${className(c)}.`);
      onClose();
      go(`/class/${c.id}`);
    } catch (e2) {
      setErr(e2.message);
      setBusy(false);
    }
  };
  return (
    <Modal title={start.name ? `Add a section to ${start.name}` : 'Add a class'} onClose={onClose}>
      <form onSubmit={submit} noValidate className="tf-dlg-form">
        <div className="tf-dlg-row">
          <label className="field">Class<input required placeholder="e.g. Class 8, or 8B" value={name} onChange={(e) => { setErr(''); setName(e.target.value); }} /></label>
          <label className="field">Section<input placeholder="Optional, e.g. B" value={section} autoFocus={!!start.name} onChange={(e) => { setErr(''); setSection(e.target.value); }} /></label>
        </div>
        {err && <p className="tf-dlg-err" role="alert">{err}</p>}
        <p className="tf-muted" style={{ margin: 0 }}>Sections of the same class sit together. Next you add its students: one by one, by pasting a list, or from a file.</p>
        <div className="tf-dlg-actions">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={busy}>{busy ? 'Adding…' : 'Add class'}</button>
        </div>
      </form>
    </Modal>
  );
}

// ───────────────────────────── Tests tab ─────────────────────────────

/** Tabs for each type of work, with counts. Shared by Tests and Results. */
function KindTabs({ list, tab, setTab, label }) {
  const count = (k) => list.filter((t) => inKind(t, k)).length;
  return (
    <div className="wk-tabs" role="tablist" aria-label={label}>
      {[{ key: 'all', plural: 'All' }, ...KINDS].map((k) => (
        <button key={k.key} type="button" role="tab" aria-selected={tab === k.key} className={tab === k.key ? 'on' : ''} onClick={() => setTab(k.key)}>
          {k.plural}<span>{count(k.key)}</span>
        </button>
      ))}
    </div>
  );
}
/** Subject and class filters, remembered for the visit. */
function WorkFilters({ tests, classes, subject, setSubject, classId, setClassId }) {
  const subjects = subjectsOf(tests);
  return (
    <>
      {subjects.length > 0 && (
        <label className="tl-sort"><span>Subject</span>
          <select value={subject} onChange={(e) => setSubject(e.target.value)}>
            <option value="">All subjects</option>
            {subjects.map((x) => <option key={x} value={x.toLowerCase()}>{x}</option>)}
          </select>
        </label>
      )}
      {classes.length > 1 && (
        <label className="tl-sort"><span>Class</span>
          <select value={classId} onChange={(e) => setClassId(e.target.value)}>
            <option value="">All classes</option>
            {[...classes].sort((x, y) => gradeOf(x.name).num - gradeOf(y.name).num || (x.section || '').localeCompare(y.section || '')).map((c) => <option key={c.id} value={c.id}>{className(c)}</option>)}
          </select>
        </label>
      )}
    </>
  );
}
const useSessionState = (key, init) => {
  const [v, setV] = useState(() => sessionStorage.getItem(key) ?? init);
  return [v, (x) => { sessionStorage.setItem(key, x); setV(x); }];
};

function TestsTab({ data }) {
  const { tests, classes, attempts, loaded } = data;
  const [tab, setTab] = useSessionState('awaaz.work.tab', 'all');
  const [subject, setSubject] = useSessionState('awaaz.work.subject', '');
  const [classId, setClassId] = useSessionState('awaaz.work.class', '');
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const byId = useMemo(() => Object.fromEntries(classes.map((c) => [c.id, c])), [classes]);
  if (!loaded) return <div className="tf-skel" style={{ height: 320 }} />;
  const words = q.trim().toLowerCase();
  const base = tests
    .filter((t) => !subject || String(t.subject || '').trim().toLowerCase() === subject)
    .filter((t) => !classId || t.class_id === classId)
    .filter((t) => !words || `${t.title} ${t.subject} ${className(byId[t.class_id])} ${t.code || ''} ${kindLabel(t)}`.toLowerCase().includes(words));
  const inTab = base.filter((t) => inKind(t, tab));
  const n = { all: inTab.length, published: inTab.filter((t) => t.status === 'published').length };
  n.draft = n.all - n.published;
  const shown = inTab.filter((t) => filter === 'all' || (filter === 'published' ? t.status === 'published' : t.status !== 'published'));
  const newKind = tab === 'all' ? 'test' : tab;
  const filtered = subject || classId || words;
  return (
    <>
      <div className="tl-head">
        <div>
          <h1>Tests and homework</h1>
          <p>Tests, homework, assessments and practice papers. The AI drafts a paper from your chapters, or you upload or type one. You check every question, then publish it with a 6-digit code.</p>
        </div>
        <div className="tl-actions"><a className="btn primary" href={`/teacher/new${newKind === 'test' ? '' : `?kind=${newKind}`}`}><Icon name="plus" size={18} /> New {KINDS.find((k) => k.key === newKind).label.toLowerCase()}</a></div>
      </div>
      {tests.length ? (
        <>
          <KindTabs list={base} tab={tab} setTab={setTab} label="Type of work" />
          <div className="tl-bar">
            <div className="tl-filter" role="group" aria-label="Show">
              {[['all', 'All'], ['published', 'Published'], ['draft', 'Drafts']].map(([k, l]) => (
                <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}>{l}<span>{n[k]}</span></button>
              ))}
            </div>
            <WorkFilters tests={tests} classes={classes} subject={subject} setSubject={setSubject} classId={classId} setClassId={setClassId} />
            <label className="tl-find"><Icon name="search" size={18} /><span className="sr-only">Find</span><input type="search" placeholder="Find by title, class or code" value={q} onChange={(e) => setQ(e.target.value)} /></label>
            {filtered && <button type="button" className="ui-linkbtn" onClick={() => { setSubject(''); setClassId(''); setQ(''); }}>Clear filters</button>}
          </div>
          <div className="tl-table-card">
            <table className="tl-table">
              <thead><tr><th>Paper</th><th>Class</th><th>Questions</th><th>Status</th><th>Code</th><th>Submitted</th></tr></thead>
              <tbody>
                {shown.map((t) => {
                  const done = attempts.filter((a) => a.test_id === t.id && a.submitted_at).length;
                  const marks = (t.questions || []).reduce((a, x) => a + (Number(x.marks) || 0), 0);
                  const due = ['homework', 'assessment'].includes(kindOf(t)) && t.due_at ? dueText(t.due_at) : '';
                  return (
                    <tr key={t.id}>
                      <td className="tl-title">
                        <a href={`/teacher/test/${t.id}`}>{t.title || 'Untitled paper'}</a>
                        <small><span className={`wk-kind is-${kindOf(t)}`}>{kindLabel(t)}</span>{[t.subject, t.duration_min ? `${t.duration_min} min` : null, due, kindOf(t) !== 'practice' && t.practice ? 'open for practice' : null].filter(Boolean).map((x) => ` · ${x}`).join('')}</small>
                      </td>
                      <td data-label="Class">{className(byId[t.class_id])}</td>
                      <td data-label="Questions" className="tl-num">{(t.questions || []).length} · {marks} marks</td>
                      <td data-label="Status"><span className={`tl-status ${t.status === 'published' ? 'is-live' : 'is-draft'}`}>{t.status === 'published' ? 'Published' : 'Draft'}</span></td>
                      <td data-label="Code" className="tl-num ui-code">{t.status === 'published' ? spacedCode(t.code) : '—'}</td>
                      <td data-label="Submitted" className="tl-num">{done || '—'}</td>
                    </tr>
                  );
                })}
                {!shown.length && (
                  <tr className="tl-empty-row"><td colSpan={6}>
                    {filtered ? 'Nothing matches these filters.' : `No ${tab === 'all' ? 'papers' : KINDS.find((k) => k.key === tab).plural.toLowerCase()} yet.`}{' '}
                    {!filtered && tab !== 'all' && <a href={`/teacher/new?kind=${tab}`}>Create one</a>}
                  </td></tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <Empty title="Nothing here yet" action={<a className="btn primary" href="/teacher/new">Create the first test</a>}>
          Ask the AI to draft a test, homework or practice paper from your chapters, upload a PDF, or type the questions.
        </Empty>
      )}
    </>
  );
}

// ───────────────────────────── Results tab ─────────────────────────────

/** Papers students practised, with how many practices and students, newest first. */
function PracticeSummary({ data, subject, classId }) {
  const { tests, classes, practice = [] } = data;
  const papers = tests
    .filter((t) => practice.some((p) => p.test_id === t.id))
    .filter((t) => (!subject || String(t.subject || '').trim().toLowerCase() === subject) && (!classId || t.class_id === classId))
    .map((t) => {
      const mine = practice.filter((p) => p.test_id === t.id);
      return { t, n: mine.length, people: new Set(mine.map((p) => p.student_id)).size, last: mine[0]?.submitted_at, marked: mine.filter((p) => p.marks).length };
    })
    .sort((a, b) => String(b.last).localeCompare(String(a.last)));
  return (
    <section className="pr-summary" aria-labelledby="pr-sum-h">
      <h2 id="pr-sum-h">Practice by students</h2>
      {papers.length ? (
        <div className="tl-table-card">
          <table className="tl-table">
            <thead><tr><th>Paper</th><th>Practices</th><th>Students</th><th>Marked</th><th>Last</th></tr></thead>
            <tbody>
              {papers.map(({ t, n, people, last, marked }) => (
                <tr key={t.id}>
                  <td className="tl-title"><a href={`/teacher/practice/${t.id}`}>{t.title}</a><small><span className={`wk-kind is-${kindOf(t)}`}>{kindLabel(t)}</span> · {className(classes.find((c) => c.id === t.class_id))}</small></td>
                  <td data-label="Practices" className="tl-num">{n}</td>
                  <td data-label="Students" className="tl-num">{people}</td>
                  <td data-label="Marked" className="tl-num">{marked || '—'}</td>
                  <td data-label="Last">{when(last)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="tf-muted">No practice yet. Open a paper for practice (or make a practice paper) and students who have joined a test of that class see it in Practice. Their finished practice shows here.</p>}
    </section>
  );
}

function ResultsTab({ data }) {
  const { tests, classes, attempts, counts, marks, loaded } = data;
  const [tab, setTab] = useSessionState('awaaz.results.tab', 'all');
  const [subject, setSubject] = useSessionState('awaaz.work.subject', '');
  const [classId, setClassId] = useSessionState('awaaz.work.class', '');
  if (!loaded) return <div className="tf-skel" style={{ height: 320 }} />;
  const live = tests.filter((t) => t.status === 'published' || attempts.some((a) => a.test_id === t.id));
  const base = live.filter((t) => (!subject || String(t.subject || '').trim().toLowerCase() === subject) && (!classId || t.class_id === classId));
  const shown = base.filter((t) => inKind(t, tab));
  return (
    <>
      <div className="tl-head">
        <div>
          <h1>Results</h1>
          <p>Who has joined and submitted each test, and what is left to mark. Every submission is sealed: its code proves the answers were not changed afterwards.</p>
        </div>
        <span className="ui-pill live">Live</span>
      </div>
      {live.length > 0 && (
        <>
          <KindTabs list={base} tab={tab} setTab={setTab} label="Type of work" />
          <div className="tl-bar"><WorkFilters tests={live} classes={classes} subject={subject} setSubject={setSubject} classId={classId} setClassId={setClassId} /></div>
        </>
      )}
      {shown.length ? (
        <div className="tl-table-card">
          <table className="tl-table">
            <thead><tr><th>Test</th><th>Submitted</th><th>Writing</th><th>Marking</th><th>Results</th></tr></thead>
            <tbody>
              {shown.map((t) => {
                const mine = attempts.filter((a) => a.test_id === t.id);
                const subs = mine.filter((a) => a.submitted_at);
                const size = counts[t.class_id] || 0;
                const pct = size ? Math.min(100, Math.round((subs.length / size) * 100)) : 0;
                const cls = classes.find((c) => c.id === t.class_id);
                const qn = (t.questions || []).length;
                const settled = subs.filter((a) => settledRows(marks.filter((m) => m.attempt_id === a.id), qn)).length;
                const left = subs.length - settled;
                return (
                  <tr key={t.id}>
                    <td className="tl-title"><a href={`/teacher/results/${t.id}`}>{t.title}</a><small><span className={`wk-kind is-${kindOf(t)}`}>{kindLabel(t)}</span> · {className(cls)} · code {spacedCode(t.code)}</small></td>
                    <td data-label="Submitted"><span className="tl-mini"><span className="ov-t-bar" aria-hidden="true"><i style={{ width: `${pct}%` }} /></span><span className="tl-num"><strong>{subs.length}</strong>/{size}</span></span></td>
                    <td data-label="Writing" className="tl-num">{mine.length - subs.length ? <span className="tl-status is-writing">{mine.length - subs.length}</span> : '—'}</td>
                    <td data-label="Marking">{!subs.length ? <span className="muted">—</span> : left ? <span className="tl-status is-draft">{left} to mark</span> : <span className="tl-status is-live">All marked</span>}</td>
                    <td data-label="Results">{t.results_published_at ? <span className="tl-status is-live">Published</span> : <span className="muted">Not published</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        live.length ? <p className="tf-muted">Nothing matches these filters.</p> : <Empty title="No results yet" action={<a className="btn" href="/teacher/tests">Go to tests</a>}>Publish a test and share its code. Results appear here as students join and submit.</Empty>
      )}
      {(tab === 'all' || tab === 'practice') && <PracticeSummary data={data} subject={subject} classId={classId} />}
    </>
  );
}

// ───────────────────────────── Results: one test, then one student's answers ─────────────────────────────

/** Voice marking commands from the Voice button, for the page that can act on them. */
function useMarkCommands(ref) {
  useEffect(() => {
    const on = (e) => {
      const d = e.detail;
      const r = ref.current?.(d);
      if (r === false || r === undefined) return;
      d.handled = true;
      Promise.resolve(r).then((msg) => msg && d.done(msg)).catch((err) => d.done(err.message));
    };
    window.addEventListener('awaaz:mark', on);
    return () => window.removeEventListener('awaaz:mark', on);
  }, []);
}

const markState = (rows, qCount) => {
  if (!rows.length) return 'none';
  if (settledRows(rows, qCount)) return 'done';
  return 'suggested';
};
const settledRows = (rows, qCount) => rows.length >= qCount && rows.every((r) => r.status !== 'suggested' && r.teacher_marks != null);
const fmt = (n) => (n == null ? '—' : Number.isInteger(Number(n)) ? String(n) : Number(n).toFixed(1));
const testMax = (t) => (t.questions || []).reduce((a, q) => a + (Number(q.marks) || 0), 0);

/** Asks /api/mark for one attempt and saves the checked suggestions. */
async function suggestMarks(store, test, attemptId) {
  const sub = await store.getSubmission(attemptId);
  if (!sub) throw new Error('No answers were saved for this student.');
  const answers = (sub.answers || []).map((chunks) => answerText(chunks || []));
  const r = await fetch('/api/mark', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ questions: test.questions, answers, choices: sub.choices || [], doubts: sub.doubts || [], subject: test.subject, language: test.language }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.error) throw new Error(d.error || `The marking service answered ${r.status}.`);
  await store.saveAiMarks(attemptId, d.marks);
  return d;
}

function ResultsDetail({ store, id, data, say, reload }) {
  const markRef = useRef(null);
  useMarkCommands(markRef);
  const [students, setStudents] = useState(null);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const t = data.tests.find((x) => x.id === id);
  useEffect(() => {
    if (t?.class_id) store.listStudents(t.class_id).then(setStudents);
    else setStudents([]);
  }, [store, t?.class_id]);
  if (!data.loaded || students === null) return <p className="muted">Loading…</p>;
  if (!t) return <p>Test not found. <a href="/teacher/results">Back to results</a></p>;
  const qCount = (t.questions || []).length;
  const max = testMax(t);
  const mine = data.attempts.filter((a) => a.test_id === id);
  const subs = mine.filter((a) => a.submitted_at);
  const rowsOf = (aid) => data.marks.filter((m) => m.attempt_id === aid);
  const rows = students.map((s) => ({ s, a: mine.find((a) => a.student_id === s.id) }));
  const done = subs.length;
  const writing = mine.length - done;
  const unmarked = subs.filter((a) => !rowsOf(a.id).length);
  const allSettled = subs.length > 0 && subs.every((a) => settledRows(rowsOf(a.id), qCount));
  const published = !!t.results_published_at;
  const marked = subs.filter((a) => settledRows(rowsOf(a.id), qCount));
  const avg = marked.length ? marked.reduce((s, a) => s + totalOf(rowsOf(a.id)), 0) / marked.length : null;

  const suggestAll = async () => {
    setBusy('ai');
    setMsg('');
    let n = 0;
    try {
      for (const a of unmarked) {
        setMsg(`Suggesting marks: ${n + 1} of ${unmarked.length}…`);
        await suggestMarks(store, t, a.id);
        n++;
      }
      say(`Suggested marks for ${n} ${n === 1 ? 'student' : 'students'}. Open each one to check and approve.`);
      setMsg('');
    } catch (e) {
      setMsg(`${n ? `${n} done. ` : ''}${e.message}`);
    } finally {
      setBusy('');
      reload();
    }
  };
  markRef.current = (d) => {
    if (d.type === 'suggestMarks') {
      if (!unmarked.length) return 'Every submission already has suggested marks.';
      return suggestAll().then(() => `Suggested marks for ${unmarked.length} ${unmarked.length === 1 ? 'student' : 'students'}. Open each one to check.`);
    }
    if (d.type === 'publishResults') {
      if (published) return 'Results are already published.';
      if (!allSettled) return 'Approve every mark first. Then say publish results.';
      return publish(true).then(() => 'Results published.');
    }
    return false;
  };
  const publish = async (on) => {
    if (on && !(await confirmDialog({ title: `Publish results for ${t.title}?`, body: 'Each student can then hear their own marks and feedback in My results.', confirm: 'Publish results' }))) return;
    try {
      await store.publishResults(t.id, on);
      say(on ? 'Results published. Students can hear them in My results.' : 'Results hidden from students again.');
      reload();
    } catch (e) {
      setMsg(e.message);
    }
  };

  return (
    <>
      <a className="ui-back" href="/teacher/results">← All results</a>
      <PageHead
        eyebrow="Results · live"
        title={t.title}
        sub={`${className(data.classes.find((c) => c.id === t.class_id))} · code ${spacedCode(t.code)} · out of ${max}`}
        actions={
          <>
            {unmarked.length > 0 && (
              <button type="button" className="btn" disabled={!!busy} onClick={suggestAll}>
                {busy === 'ai' ? 'Suggesting…' : `Suggest marks with AI (${unmarked.length})`}
              </button>
            )}
            {published ? (
              <button type="button" className="btn" onClick={() => publish(false)}>Hide results</button>
            ) : (
              <button type="button" className="btn primary" disabled={!allSettled} title={allSettled ? '' : 'Approve every mark first'} onClick={() => publish(true)}>
                Publish results
              </button>
            )}
          </>
        }
      />
      {msg && <p className="t-note" role="status">{msg}</p>}
      {published && <p className="t-status">Results are published. Students hear their marks in My results.</p>}
      <div className="ui-stats">
        <Stat value={done} label="Submitted" tone="good" />
        <Stat value={writing} label="Still writing" />
        <Stat value={Math.max(0, students.length - mine.length)} label="Not started" tone={students.length - mine.length ? 'warn' : undefined} />
        <Stat value={`${marked.length}/${done}`} label="Marked" />
        <Stat value={avg == null ? '—' : `${fmt(avg)}/${max}`} label="Average score" />
      </div>
      <section className="ui-sheet t-table-wrap" aria-label="Students">
        <table className="t-table">
          <thead><tr><th>Roll</th><th>Name</th><th>Status</th><th>Submitted</th><th>Seal</th><th>Marks</th><th><span className="sr-only">Open</span></th></tr></thead>
          <tbody>
            {rows.map(({ s, a }) => {
              const mr = a ? rowsOf(a.id) : [];
              const st = markState(mr, qCount);
              return (
                <tr key={s.id}>
                  <td>{s.roll}</td>
                  <td><strong>{s.name}</strong></td>
                  <td>{a?.submitted_at ? <span className="ui-pill good">Submitted</span> : a ? <span className="ui-pill live">Writing</span> : <span className="ui-pill">Not started</span>}</td>
                  <td>{when(a?.submitted_at)}</td>
                  <td className="ui-code">{a?.seal ? `${a.seal.slice(0, 4)} ${a.seal.slice(4)}` : '—'}</td>
                  <td>
                    {!a?.submitted_at ? <span className="muted">—</span>
                      : st === 'none' ? <span className="muted">Not marked</span>
                        : <span><strong>{fmt(totalOf(mr))}</strong>/{max} {st === 'done' ? <span className="ui-pill good plain">Approved</span> : <span className="ui-pill warn plain">To check</span>}</span>}
                  </td>
                  <td>{a?.submitted_at && <a className="btn quiet t-small" href={`/teacher/results/${t.id}/${a.id}`}>{st === 'done' ? 'View' : 'Mark'}</a>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </>
  );
}

const FILLER = /\b(um+|uh+|umm+|hmm+|erm*|ah+)\b/gi;
const escapeRe = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/**
 * The student's words exactly as sent: quoted evidence highlighted, filler sounds struck
 * through (not removed), and words the recogniser was unsure of underlined, with what else it heard.
 */
function AnswerText({ text, quotes, doubts = [] }) {
  if (!text) return <p className="t-answer-empty">No answer.</p>;
  const marks = [];
  const low = text.toLowerCase();
  for (const q of quotes) {
    const k = low.indexOf(String(q).toLowerCase().trim());
    if (q && k >= 0) marks.push([k, k + String(q).trim().length]);
  }
  marks.sort((a, b) => a[0] - b[0]);
  const parts = [];
  let at = 0;
  for (const [s0, e] of marks) {
    if (s0 < at) continue;
    parts.push({ t: text.slice(at, s0) }, { t: text.slice(s0, e), hit: true });
    at = e;
  }
  parts.push({ t: text.slice(at) });
  const unsure = [...new Set(doubts.flatMap((d) => d.words || []))].filter((w) => w.replace(/[^\p{L}\p{N}]/gu, '').length > 1);
  const heardAs = Object.fromEntries(doubts.flatMap((d) => (d.words || []).map((w) => [w.toLowerCase(), (d.heardAs || []).join(', ')])));
  const re = new RegExp(`(\\b(?:um+|uh+|umm+|hmm+|erm*|ah+)\\b${unsure.length ? `|${unsure.map((w) => `(?<![\\p{L}\\p{N}])${escapeRe(w)}(?![\\p{L}\\p{N}])`).join('|')}` : ''})`, 'giu');
  const decorate = (t, key) =>
    t.split(re).map((bit, i) => {
      if (i % 2 === 0) return bit;
      if (FILLER.test(bit)) {
        FILLER.lastIndex = 0;
        return <span key={`${key}-${i}`} className="t-filler" title="Filler sound, not marked">{bit}</span>;
      }
      FILLER.lastIndex = 0;
      const also = heardAs[bit.toLowerCase()];
      return <span key={`${key}-${i}`} className="t-doubt" title={also ? `The recogniser was unsure. It also heard: ${also}` : 'The recogniser was unsure of this word'}>{bit}</span>;
    });
  return (
    <>
      <div className="t-answer">
        <p>{parts.map((p, i) => (p.hit ? <mark key={i}>{decorate(p.t, i)}</mark> : <React.Fragment key={i}>{decorate(p.t, i)}</React.Fragment>))}</p>
      </div>
      {unsure.length > 0 && (
        <p className="t-doubt-note">
          <strong>Listen before marking:</strong> the recogniser was unsure of {unsure.map((w, i) => (
            <React.Fragment key={w}>{i ? ', ' : ''}<q>{w}</q>{heardAs[w.toLowerCase()] ? ` (also heard “${heardAs[w.toLowerCase()]}”)` : ''}</React.Fragment>
          ))}. Don't cut marks for a recognition slip if the meaning is clear.
        </p>
      )}
    </>
  );
}

/** The student's own voice for one question: each clip, checked against its sealed hash. */
function Recordings({ store, clips, q }) {
  const [loaded, setLoaded] = useState({});
  const players = useRef({});
  const paths = [...new Set(clips.map((c) => c.path))];
  useEffect(() => {
    let alive = true;
    const urls = [];
    (async () => {
      for (const path of paths) {
        try {
          const blob = await store.audioBlob(path);
          if (!blob) {
            if (alive) setLoaded((l) => ({ ...l, [path]: { gone: true } }));
            continue;
          }
          const url = URL.createObjectURL(blob);
          urls.push(url);
          const hash = await sha256Hex(blob);
          const want = clips.find((c) => c.path === path)?.sha256;
          if (alive) setLoaded((l) => ({ ...l, [path]: { url, ok: hash === want } }));
        } catch {
          if (alive) setLoaded((l) => ({ ...l, [path]: { gone: true } }));
        }
      }
    })();
    return () => {
      alive = false;
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [store, paths.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const on = (e) => {
      if (e.detail?.q !== q) return;
      const el = players.current[paths[0]];
      el?.scrollIntoView({ block: 'center' });
      el?.play().catch(() => {});
    };
    window.addEventListener('awaaz:play', on);
    return () => window.removeEventListener('awaaz:play', on);
  }, [q, paths.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!paths.length) return null;
  const playAt = (path, ms) => {
    const el = players.current[path];
    if (!el) return;
    el.currentTime = Math.max(0, (ms - 700) / 1000); // a little before, so the first word is not cut
    el.play().catch(() => {});
  };
  const mmss = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`;
  return (
    <div className="t-rec">
      <p className="t-rec-title">The student's voice <span className="muted">· {paths.length} {paths.length === 1 ? 'recording' : 'recordings'}</span></p>
      {paths.map((path) => {
        const st = loaded[path];
        const parts = clips.filter((c) => c.path === path && c.sentence_no > 0);
        const expires = clips.find((c) => c.path === path)?.delete_after;
        return (
          <div key={path} className="t-rec-clip">
            {st?.gone ? (
              <p className="muted small">{expires && Date.parse(expires) < Date.now() ? 'Deleted after 30 days. Its hash stays in the log.' : 'This recording could not be loaded.'}</p>
            ) : st?.url ? (
              <>
                <div className="t-rec-bar">
                  <audio controls preload="metadata" src={st.url} ref={(el) => { players.current[path] = el; }} />
                  {st.ok ? <span className="ui-pill good plain" title="The file's SHA-256 matches the hash sealed in the log">Matches its seal</span> : <span className="ui-pill warn plain">Hash does not match</span>}
                </div>
                {parts.length > 0 && (
                  <ul className="t-rec-parts">
                    {parts.map((c) => (
                      <li key={`${c.sentence_no}-${c.start_ms}`}>
                        <button type="button" onClick={() => playAt(path, c.start_ms)} aria-label={`Play sentence ${c.sentence_no}, from ${mmss(c.start_ms)}`}>▶ Sentence {c.sentence_no} · {mmss(c.start_ms)}</button>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            ) : (
              <p className="muted small">Loading the recording…</p>
            )}
          </div>
        );
      })}
    </div>
  );
}

function MarkReview({ store, testId, attemptId, data, say, reload }) {
  const markRef = useRef(null);
  useMarkCommands(markRef);
  const [sub, setSub] = useState(undefined);
  const [student, setStudent] = useState(null);
  const [events, setEvents] = useState([]);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [draft, setDraft] = useState({});
  const [clips, setClips] = useState([]);
  const verifyReceipt = useCallback((r) => store.verifyReceipt?.(r), [store]);
  const t = data.tests.find((x) => x.id === testId);
  const a = data.attempts.find((x) => x.id === attemptId);
  useEffect(() => {
    if (!a) return;
    store.getSubmission(attemptId).then(setSub).catch((e) => setMsg(e.message));
    store.listEvents?.(attemptId).then(setEvents).catch(() => {});
    store.listAudio?.(attemptId).then(setClips).catch(() => {});
    if (t?.class_id) store.listStudents(t.class_id).then((ss) => setStudent(ss.find((s) => s.id === a.student_id) || null));
  }, [store, attemptId, a?.id, t?.class_id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!data.loaded || sub === undefined) return <p className="muted">{msg || 'Loading…'}</p>;
  if (!t || !a) return <p>Not found. <a href="/teacher/results">Back to results</a></p>;

  const questions = t.questions || [];
  const rows = data.marks.filter((m) => m.attempt_id === attemptId);
  const rowOf = (n) => rows.find((r) => r.question_no === n);
  const answers = (sub?.answers || []).map((chunks) => answerText(chunks || []));
  const choices = sub?.choices || [];
  const max = testMax(t);
  const done = settledRows(rows, questions.length);
  const subs = data.attempts.filter((x) => x.test_id === testId && x.submitted_at);
  const pos = subs.findIndex((x) => x.id === attemptId);
  const prev = subs[pos - 1];
  const next = subs[pos + 1];
  const chainOk = events.every((e, i) => i === 0 || e.prev_hash === events[i - 1].hash);
  const published = !!t.results_published_at;

  const run = async (what, fn) => {
    setBusy(what);
    setMsg('');
    try {
      await fn();
      await reload();
    } catch (e) {
      setMsg(e.message);
      toast(e.message, 'error');
    } finally {
      setBusy('');
    }
  };
  const suggest = () => run('ai', async () => {
    const d = await suggestMarks(store, t, attemptId);
    say(d.ai ? `Marks suggested in ${Math.round((d.ms || 0) / 100) / 10} seconds. Check each one.` : 'AI marking is off: multiple choice is marked; mark the written answers yourself.');
  });
  const setMark = (n, patch) => run(`q${n}`, async () => {
    const max = Number(questions[n - 1]?.marks) || 0;
    const before = rowOf(n);
    const row = await store.setMark(attemptId, n, patch, max);
    setDraft((d) => ({ ...d, [n]: undefined }));
    if (patch.teacher_marks !== undefined) {
      const accepted = before?.ai_marks != null && Number(patch.teacher_marks) === Number(before.ai_marks);
      toast(accepted ? `Question ${n}: suggested mark accepted (${fmt(patch.teacher_marks)}/${fmt(max)}).` : `Question ${n}: mark saved (${fmt(patch.teacher_marks)}/${fmt(max)}).`);
    } else if (patch.comment !== undefined) toast(`Question ${n}: note to the student saved.`);
    return row;
  });
  markRef.current = (d) => {
    const n = d.q;
    const q = n ? questions[n - 1] : null;
    if (n && !q) return `There is no question ${n}.`;
    if (d.type === 'approveAll') return run('all', async () => store.approveAllMarks(attemptId)).then(() => 'All suggested marks approved.');
    if (d.type === 'suggestMarks') return suggest().then(() => 'Marks suggested. Check each one.');
    if (d.type === 'nextStudent' || d.type === 'prevStudent') {
      const to = d.type === 'nextStudent' ? next : prev;
      if (!to) return d.type === 'nextStudent' ? 'This is the last student.' : 'This is the first student.';
      navigate(`/teacher/results/${testId}/${to.id}`);
      return d.type === 'nextStudent' ? 'Next student.' : 'Previous student.';
    }
    if (d.type === 'setMark') {
      const max = Number(q.marks) || 0;
      if (d.marks > max) return `Question ${n} is out of ${max}.`;
      return setMark(n, { teacher_marks: d.marks }).then(() => `Question ${n}: ${d.marks} out of ${max}. Saved.`);
    }
    if (d.type === 'acceptMark') {
      const r = rowOf(n);
      if (r?.ai_marks == null) return `There is no suggested mark for question ${n}. Say, give question ${n}, and the marks.`;
      return setMark(n, { teacher_marks: Number(r.ai_marks) }).then(() => `Question ${n}: accepted, ${r.ai_marks} out of ${q.marks}.`);
    }
    if (d.type === 'readAnswer') {
      if (q.type === 'mcq') {
        const c = choices[n - 1];
        return c?.sel == null ? `Question ${n}: no option chosen.` : `Question ${n}: the student chose ${OPTION_LETTERS[c.sel]}, ${q.options[c.sel]}.`;
      }
      return answers[n - 1] ? `Question ${n}. ${answers[n - 1]}` : `Question ${n}: no answer.`;
    }
    if (d.type === 'playAnswer') {
      const has = clips.some((c) => c.question_no === n);
      if (!has) return `There is no recording for question ${n}.`;
      window.dispatchEvent(new CustomEvent('awaaz:play', { detail: { q: n } }));
      return '';
    }
    return false;
  };

  return (
    <>
      <a className="ui-back" href={`/teacher/results/${testId}`}>← {t.title}</a>
      <PageHead
        eyebrow={`Roll ${student?.roll ?? '—'} · submitted ${when(a.submitted_at)}`}
        title={student?.name || 'Student'}
        sub={<>Seal <strong className="ui-code">{a.seal ? `${a.seal.slice(0, 4)} ${a.seal.slice(4)}` : '—'}</strong> · {rows.length ? <>suggested {fmt(rows.reduce((s, r) => s + (Number(r.ai_marks) || 0), 0))}, final <strong>{fmt(totalOf(rows))}</strong> out of {max}</> : `out of ${max}`}</>}
        actions={
          <>
            {prev && <a className="btn quiet" href={`/teacher/results/${testId}/${prev.id}`}>← Previous</a>}
            {next && <a className="btn quiet" href={`/teacher/results/${testId}/${next.id}`}>Next →</a>}
          </>
        }
      />
      {msg && <p className="t-error" role="alert">{msg}</p>}
      {published && <p className="t-note">Results are published. Changing a mark here changes what this student hears.</p>}

      {!rows.length ? (
        <section className="ui-sheet t-suggest">
          <div>
            <h2>Not marked yet</h2>
            <p className="muted">The AI suggests marks for each marking point and quotes the words that earn them. Quotes are checked against the answer. You approve or change every mark.</p>
          </div>
          <button type="button" className="btn primary big" disabled={!!busy || !sub} onClick={suggest}>{busy === 'ai' ? 'Suggesting… (up to a minute)' : 'Suggest marks with AI'}</button>
        </section>
      ) : !done && (
        <section className="ui-sheet t-suggest">
          <p><strong>{rows.filter((r) => r.status === 'suggested').length} marks to check.</strong> Read each answer, then accept or change the mark.</p>
          <div className="t-row">
            <button type="button" className="btn" disabled={!!busy} onClick={suggest}>Suggest again</button>
            <button type="button" className="btn primary" disabled={!!busy} onClick={() => run('all', async () => { await store.approveAllMarks(attemptId); say('All suggested marks approved.'); })}>Approve all suggested marks</button>
          </div>
        </section>
      )}

      <ol className="t-review">
        {questions.map((q, i) => {
          const n = i + 1;
          const r = rowOf(n);
          const det = r?.ai_detail || {};
          const qmax = Number(q.marks) || 0;
          const val = draft[n] !== undefined ? draft[n] : r?.teacher_marks ?? r?.ai_marks ?? '';
          return (
            <li key={n} className={`ui-sheet t-rq ${r?.status === 'suggested' ? 'is-todo' : ''}`}>
              <div className="t-rq-head">
                <p className="ui-section-title">Question {n} · {q.type === 'mcq' ? 'Multiple choice' : 'Written'} · {qmax} {qmax === 1 ? 'mark' : 'marks'}</p>
                {r && <span className={`ui-pill ${r.status === 'suggested' ? 'warn' : 'good'}`}>{r.status === 'suggested' ? 'To check' : r.status === 'changed' ? 'Changed by you' : 'Approved'}</span>}
              </div>
              <p className="t-rq-q">{q.text}</p>

              {q.type === 'mcq' ? (
                <ul className="t-opts">
                  {(q.options || []).map((o, j) => (
                    <li key={j} className={`${choices[i]?.sel === j ? 'is-chosen' : ''} ${q.answer_index === j ? 'is-correct' : ''}`}>
                      <span className="t-opt-letter">{OPTION_LETTERS[j]}</span> {o}
                      {choices[i]?.sel === j && <span className="t-opt-tag">Student{choices[i]?.locked ? ' (locked)' : ' (not locked)'}</span>}
                      {q.answer_index === j && <span className="t-opt-tag good">Correct</span>}
                    </li>
                  ))}
                  {choices[i]?.sel == null && <li className="muted">No option chosen.</li>}
                </ul>
              ) : (
                <AnswerText text={answers[i]} quotes={[...(det.points || []), ...(det.extra || [])].map((p) => p.evidence).filter(Boolean)} doubts={(sub?.doubts || []).filter((d) => d.q === n)} />
              )}
              <Recordings store={store} q={n} clips={clips.filter((c) => c.question_no === n)} />

              {(det.points || []).length > 0 && (
                <table className="t-table t-points">
                  <thead><tr><th>Marking point</th><th>Marks</th><th>Evidence in the answer</th></tr></thead>
                  <tbody>
                    {det.points.map((p, k) => (
                      <tr key={k}>
                        <td>{p.point}{p.reason && <span className="t-reason">{p.reason}</span>}</td>
                        <td className="t-num"><strong>{fmt(p.awarded)}</strong>/{fmt(p.max)}</td>
                        <td>{p.evidence ? <q>{p.evidence}</q> : <span className="muted">—</span>}{p.flag && <span className="t-flag">{p.flag}</span>}</td>
                      </tr>
                    ))}
                    {(det.extra || []).map((p, k) => (
                      <tr key={`x${k}`} className="t-extra">
                        <td><span className="t-extra-tag">Not in the guide</span> {p.point}{p.reason && <span className="t-reason">{p.reason}</span>}</td>
                        <td className="t-num"><strong>{fmt(p.awarded)}</strong></td>
                        <td>{p.evidence ? <q>{p.evidence}</q> : <span className="muted">—</span>}{p.flag && <span className="t-flag">{p.flag}</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {det.overall && <p className="t-overall"><span>Understanding</span>{det.overall}</p>}
              {(det.flags || []).filter((f) => !/^Point \d/.test(f)).map((f) => <p key={f} className="t-flag">{f}</p>)}
              {det.feedback && <p className="t-feedback"><span>Feedback for the student</span>{det.feedback}</p>}

              <form className="t-markbar" onSubmit={(e) => { e.preventDefault(); setMark(n, { teacher_marks: val === '' ? null : Number(val) }); }}>
                <label className="field">
                  <span>Final mark (out of {qmax})</span>
                  <input type="number" min={0} max={qmax} step={0.5} value={val} onChange={(e) => setDraft((d) => ({ ...d, [n]: e.target.value }))} />
                </label>
                <label className="field grow">
                  <span>Note to the student (optional)</span>
                  <input defaultValue={r?.comment || ''} onBlur={(e) => { if (e.target.value !== (r?.comment || '')) setMark(n, { comment: e.target.value }); }} placeholder={det.feedback ? 'Leave empty to use the feedback above' : ''} />
                </label>
                <button className="btn primary" disabled={busy === `q${n}` || val === ''}>
                  {r?.status === 'suggested' && Number(val) === Number(r?.ai_marks) ? 'Accept' : 'Save mark'}
                </button>
              </form>
            </li>
          );
        })}
      </ol>

      {a.receipt && <section className="ui-sheet"><Receipt receipt={a.receipt} verify={verifyReceipt} /></section>}
      <details className="ui-sheet t-audit">
        <summary>
          Tamper-evident log: {events.length} events · {events.length ? (chainOk ? <span className="ui-pill good plain">Chain intact</span> : <span className="ui-pill warn plain">Chain broken</span>) : '—'}
        </summary>
        <p className="muted small">Every save is linked to the one before it by a SHA-256 hash. Changing any earlier answer would break every link after it. The seal code is the start of the last hash.</p>
        <table className="t-table">
          <thead><tr><th>#</th><th>What</th><th>When</th><th>Hash</th></tr></thead>
          <tbody>{events.map((e) => <tr key={e.seq}><td>{e.seq}</td><td>{e.kind}</td><td>{when(e.at)}</td><td className="ui-code t-hash">{String(e.hash).slice(0, 16)}…</td></tr>)}</tbody>
        </table>
      </details>
    </>
  );
}

// ───────────────────────────── Analytics tab ─────────────────────────────

/** Per test: average per question, and the marking points most often missed. */
const maxOf = (qs) => qs.reduce((s0, q) => s0 + (Number(q.marks) || 0), 0);
function testInsights(test, attempts, marks, studentsByClass) {
  const subs = attempts.filter((a) => a.test_id === test.id && a.submitted_at);
  const qs = test.questions || [];
  const rowsOf = (aid) => marks.filter((m) => m.attempt_id === aid);
  const marked = subs.filter((a) => settledRows(rowsOf(a.id), qs.length));
  const perQ = qs.map((q, i) => {
    const got = marked.map((a) => rowsOf(a.id).find((r) => r.question_no === i + 1)).filter(Boolean);
    const max = Number(q.marks) || 0;
    const avg = got.length ? got.reduce((s, r) => s + (Number(r.teacher_marks ?? r.ai_marks) || 0), 0) / got.length : null;
    const blank = got.filter((r) => r.ai_detail?.kind === 'empty' || (r.ai_detail?.kind === 'mcq' && r.ai_detail?.chosen == null)).length;
    return { n: i + 1, text: q.text, concept: q.concept || '', max, avg, blank, answered: got.length - blank, pct: avg == null || !max ? null : Math.round((avg / max) * 100) };
  });
  const missed = new Map();
  for (const a of marked) {
    for (const r of rowsOf(a.id)) {
      for (const p of r.ai_detail?.points || []) {
        const key = `${r.question_no}|${p.point}`;
        const m = missed.get(key) || { q: r.question_no, point: p.point, missed: 0, seen: 0 };
        m.seen++;
        if ((Number(p.awarded) || 0) < (Number(p.max) || 0)) m.missed++;
        missed.set(key, m);
      }
    }
  }
  // By concept (from each question's "concept tested").
  const concepts = new Map();
  perQ.forEach((q) => {
    if (q.avg == null) return;
    const key = q.concept || `Question ${q.n}`;
    const c = concepts.get(key) || { concept: key, got: 0, max: 0, qs: [] };
    c.got += q.avg;
    c.max += q.max;
    c.qs.push(q.n);
    concepts.set(key, c);
  });
  const byConcept = [...concepts.values()].map((c) => ({ ...c, pct: c.max ? Math.round((c.got / c.max) * 100) : 0 })).sort((a, b) => a.pct - b.pct);
  // Students who need help: marked, under half marks; with their weakest question.
  const roster = Object.fromEntries((studentsByClass?.[test.class_id] || []).map((x) => [x.id, x]));
  const needHelp = marked
    .map((a) => {
      const rows = rowsOf(a.id);
      const total = totalOf(rows);
      const weakest = rows
        .map((r) => ({ n: r.question_no, pct: (Number(qs[r.question_no - 1]?.marks) || 0) ? (Number(r.teacher_marks ?? r.ai_marks) || 0) / Number(qs[r.question_no - 1].marks) : 1 }))
        .sort((x, y) => x.pct - y.pct)[0];
      return { a, student: roster[a.student_id], total, pct: maxOf(qs) ? Math.round((total / maxOf(qs)) * 100) : 0, weakest: weakest ? qs[weakest.n - 1]?.concept || `Question ${weakest.n}` : '' };
    })
    .filter((x) => x.pct < 50)
    .sort((x, y) => x.pct - y.pct);
  // How often the teacher changed the AI's suggestion.
  const settledRowsAll = marked.flatMap((a) => rowsOf(a.id)).filter((r) => r.ai_marks != null && r.teacher_marks != null);
  const changed = settledRowsAll.filter((r) => Number(r.teacher_marks) !== Number(r.ai_marks));
  const aiCheck = {
    total: settledRowsAll.length,
    changed: changed.length,
    up: changed.filter((r) => Number(r.teacher_marks) > Number(r.ai_marks)).length,
    down: changed.filter((r) => Number(r.teacher_marks) < Number(r.ai_marks)).length,
  };
  const topMissed = [...missed.values()].filter((m) => m.missed).sort((x, y) => y.missed / y.seen - x.missed / x.seen || y.missed - x.missed).slice(0, 4);
  const max = qs.reduce((s, q) => s + (Number(q.marks) || 0), 0);
  const avg = marked.length ? marked.reduce((s, a) => s + totalOf(rowsOf(a.id)), 0) / marked.length : null;
  return { subs: subs.length, marked: marked.length, perQ, topMissed, avg, max, byConcept, needHelp, aiCheck };
}

/** A small ring chart: value of total, with a big number in the middle. */
function Ring({ value, total, label, size = 92 }) {
  const pct = total ? Math.max(0, Math.min(1, value / total)) : 0;
  const r = 38;
  const c = 2 * Math.PI * r;
  return (
    <svg className="an-ring" width={size} height={size} viewBox="0 0 92 92" role="img" aria-label={label}>
      <circle cx="46" cy="46" r={r} fill="none" stroke="var(--paper-2)" strokeWidth="9" />
      <circle cx="46" cy="46" r={r} fill="none" stroke="var(--brand)" strokeWidth="9" strokeLinecap="round" strokeDasharray={`${c * pct} ${c}`} transform="rotate(-90 46 46)" />
      <text x="46" y="52" textAnchor="middle" className="an-ring-text">{Math.round(pct * 100)}%</text>
    </svg>
  );
}

const PERIODS = [
  { key: 'all', label: 'All time', days: 0 },
  { key: '7', label: 'Last 7 days', days: 7 },
  { key: '30', label: 'Last 30 days', days: 30 },
  { key: '90', label: 'Last 3 months', days: 90 },
];
const AN_TABS = [
  { key: 'summary', label: 'Summary' },
  { key: 'paper', label: 'By paper' },
  { key: 'student', label: 'By student' },
  { key: 'topic', label: 'By topic' },
];
const pctOf = (got, max) => (max ? Math.round((got / max) * 100) : null);

/** Every marked answer sheet in these papers: { t, a, student, got, max, pct, rows }. */
function markedSheets(papers, attempts, marks, students) {
  const out = [];
  for (const t of papers) {
    const qs = t.questions || [];
    const max = maxOf(qs);
    const roster = students?.[t.class_id] || [];
    for (const a of attempts.filter((x) => x.test_id === t.id && x.submitted_at)) {
      const rows = marks.filter((m) => m.attempt_id === a.id);
      if (!settledRows(rows, qs.length)) continue;
      const got = totalOf(rows);
      out.push({ t, a, student: roster.find((x) => x.id === a.student_id), got, max, pct: pctOf(got, max), rows });
    }
  }
  return out;
}

/** Topics across papers: each question's "concept tested", averaged over marked sheets. */
function topicRows(sheets) {
  const m = new Map();
  for (const sh of sheets) {
    (sh.t.questions || []).forEach((q, i) => {
      const r = sh.rows.find((x) => x.question_no === i + 1);
      if (!r) return;
      const key = (q.concept || q.chapter || '').trim() || 'No topic set';
      const row = m.get(key.toLowerCase()) || { topic: key, got: 0, max: 0, answers: 0, papers: new Set(), chapter: q.chapter || '' };
      row.got += Number(r.teacher_marks ?? r.ai_marks) || 0;
      row.max += Number(q.marks) || 0;
      row.answers++;
      row.papers.add(sh.t.id);
      m.set(key.toLowerCase(), row);
    });
  }
  return [...m.values()].map((r) => ({ ...r, papers: r.papers.size, pct: pctOf(r.got, r.max) })).sort((x, y) => (x.pct ?? 101) - (y.pct ?? 101));
}

/** One row per student across papers: how many, average share, first and last, weakest topic. */
function studentRowsOf(sheets) {
  const m = new Map();
  for (const sh of sheets) {
    const id = sh.a.student_id;
    const row = m.get(id) || { id, student: sh.student, classId: sh.t.class_id, list: [] };
    row.list.push(sh);
    m.set(id, row);
  }
  return [...m.values()].map((r) => {
    const list = [...r.list].sort((x, y) => Date.parse(x.a.submitted_at) - Date.parse(y.a.submitted_at));
    const got = list.reduce((s0, x) => s0 + x.got, 0);
    const max = list.reduce((s0, x) => s0 + x.max, 0);
    const weak = topicRows(list).find((x) => x.pct != null && x.topic !== 'No topic set');
    return { ...r, list, n: list.length, pct: pctOf(got, max), first: list[0]?.pct, last: list[list.length - 1], weakest: weak?.topic || '' };
  });
}

function Bar({ pct }) {
  return <span className="an2-bar" aria-hidden="true"><span style={{ width: `${pct || 0}%` }} className={pct != null && pct < 50 ? 'low' : ''} /></span>;
}

function AnalyticsTab({ data }) {
  const { tests, classes, attempts, counts, marks, loaded, practice = [] } = data;
  const [view, setView] = useSessionState('awaaz.an.view', 'summary');
  const [kind, setKind] = useSessionState('awaaz.an.kind', 'all');
  const [subject, setSubject] = useSessionState('awaaz.work.subject', '');
  const [classId, setClassId] = useSessionState('awaaz.work.class', '');
  const [period, setPeriod] = useSessionState('awaaz.an.period', 'all');
  const [pick, setPick] = useState('');
  const [find, setFind] = useState('');
  const [sort, setSort] = useState('low');
  if (!loaded) return <p className="muted">Loading…</p>;
  const live = tests.filter((t) => t.status === 'published');
  if (!live.length) {
    return (
      <>
        <PageHead title="Analytics" />
        <Empty title="Nothing to show yet">Publish a test or homework. As students submit and you approve marks, this page shows how each class did, who needs help and which topics to teach again.</Empty>
      </>
    );
  }
  const days = PERIODS.find((p) => p.key === period)?.days || 0;
  const since = days ? Date.now() - days * 864e5 : 0;
  const papers = live
    .filter((t) => inKind(t, kind))
    .filter((t) => !subject || String(t.subject || '').trim().toLowerCase() === subject)
    .filter((t) => !classId || t.class_id === classId)
    .filter((t) => !since || Date.parse(t.published_at || t.updated_at || t.created_at || 0) >= since || attempts.some((a) => a.test_id === t.id && Date.parse(a.submitted_at || 0) >= since));
  const sheets = markedSheets(papers, attempts, marks, data.students);
  const subsAll = attempts.filter((a) => a.submitted_at && papers.some((t) => t.id === a.test_id));
  // Practice papers are not handed in, so they do not count as seats.
  const seats = papers.filter((t) => kindOf(t) !== 'practice').reduce((s0, t) => s0 + (counts[t.class_id] || 0), 0);
  const avgPct = sheets.length ? Math.round(sheets.reduce((s0, x) => s0 + (x.pct || 0), 0) / sheets.length) : null;
  const topics = topicRows(sheets);
  const people = studentRowsOf(sheets);
  const prac = practice.filter((p) => papers.some((t) => t.id === p.test_id) && (!since || Date.parse(p.submitted_at) >= since));
  const filtered = kind !== 'all' || subject || classId || period !== 'all';
  const perPaper = papers.map((t) => {
    const mine = sheets.filter((x) => x.t.id === t.id);
    const subs = subsAll.filter((a) => a.test_id === t.id).length;
    return { t, subs, size: counts[t.class_id] || 0, marked: mine.length, pct: mine.length ? Math.round(mine.reduce((s0, x) => s0 + (x.pct || 0), 0) / mine.length) : null };
  });
  const clsName = (id) => className(classes.find((c) => c.id === id));

  return (
    <div className="an2">
      <div className="an2-head">
        <div>
          <p className="an2-eyebrow">Analytics</p>
          <h1>How your classes are doing</h1>
        </div>
      </div>
      <div className="tl-bar an3-filters" role="group" aria-label="Filters">
        <label className="tl-sort"><span>Type</span>
          <select value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="all">All work</option>
            {KINDS.map((k) => <option key={k.key} value={k.key}>{k.plural}</option>)}
          </select>
        </label>
        <WorkFilters tests={live} classes={classes} subject={subject} setSubject={setSubject} classId={classId} setClassId={setClassId} />
        <label className="tl-sort"><span>When</span>
          <select value={period} onChange={(e) => setPeriod(e.target.value)}>
            {PERIODS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
          </select>
        </label>
        {filtered && <button type="button" className="ui-linkbtn" onClick={() => { setKind('all'); setSubject(''); setClassId(''); setPeriod('all'); }}>Clear filters</button>}
      </div>
      <div className="wk-tabs" role="tablist" aria-label="View">
        {AN_TABS.map((x) => <button key={x.key} type="button" role="tab" aria-selected={view === x.key} className={view === x.key ? 'on' : ''} onClick={() => setView(x.key)}>{x.label}</button>)}
      </div>

      {!papers.length ? (
        <section className="an2-card an2-empty"><h2>Nothing matches these filters</h2><p className="muted">Change or clear the filters above.</p></section>
      ) : view === 'summary' ? (
        <>
          <div className="an2-kpis">
            <section className="an2-card an2-kpi" aria-label="Papers">
              <p className="an2-label">Papers</p>
              <p className="an2-big">{papers.length}</p>
              <p className="an2-cap">{KINDS.map((k) => ({ k, n: papers.filter((t) => kindOf(t) === k.key).length })).filter((x) => x.n).map((x) => `${x.n} ${x.n === 1 ? x.k.label.toLowerCase() : x.k.plural.toLowerCase()}`).join(' · ')}</p>
            </section>
            <section className="an2-card an2-kpi is-ring" aria-label="Handed in">
              <Ring value={subsAll.length} total={seats} label={`${subsAll.length} of ${seats} handed in`} />
              <div><p className="an2-label">Handed in</p><p className="an2-big">{subsAll.length}<small> / {seats}</small></p></div>
            </section>
            <section className="an2-card an2-kpi" aria-label="Average score">
              <p className="an2-label">Average score</p>
              {avgPct != null ? <p className="an2-big">{avgPct}<small>%</small></p> : <p className="an2-wait">After marks are approved</p>}
              {avgPct != null && <span className="an2-meter" aria-hidden="true"><span style={{ width: `${avgPct}%` }} /></span>}
              <p className="an2-cap">{sheets.length} marked of {subsAll.length}</p>
            </section>
            <section className="an2-card an2-kpi" aria-label="Practice">
              <p className="an2-label">Practice</p>
              <p className="an2-big">{prac.length}</p>
              <p className="an2-cap">{(() => { const n = new Set(prac.map((p) => p.student_id)).size; return `by ${n} ${n === 1 ? 'student' : 'students'}`; })()}</p>
            </section>
          </div>
          {!sheets.length ? (
            <section className="an2-card an2-empty">
              <h2>Approve marks to see more</h2>
              <p className="muted">Once marks are approved in Results, this page shows who needs help and which topics to teach again.</p>
              <a className="btn primary" href="/teacher/results">Open results</a>
            </section>
          ) : (
            <div className="an3-grid">
              <section className="an2-card" aria-labelledby="an3-topics">
                <div className="an2-card-head"><h2 id="an3-topics">Topics to teach again</h2><button type="button" className="ui-linkbtn" onClick={() => setView('topic')}>All topics</button></div>
                <ol className="an3-rows">
                  {topics.slice(0, 5).map((x) => <li key={x.topic}><span className="an3-name">{x.topic}<small>{x.answers} answers · {x.papers} {x.papers === 1 ? 'paper' : 'papers'}</small></span><span className="an3-val"><strong>{x.pct}%</strong><Bar pct={x.pct} /></span></li>)}
                </ol>
              </section>
              <section className="an2-card" aria-labelledby="an3-help">
                <div className="an2-card-head"><h2 id="an3-help">Students who need help</h2><button type="button" className="ui-linkbtn" onClick={() => { setSort('low'); setView('student'); }}>All students</button></div>
                {people.filter((x) => x.pct < 50).length ? (
                  <ol className="an3-rows">
                    {people.filter((x) => x.pct < 50).sort((x, y) => x.pct - y.pct).slice(0, 6).map((x) => <li key={x.id}><span className="an3-name">{x.student?.name || 'Student'}<small>{clsName(x.classId)}{x.weakest ? ` · weakest: ${x.weakest}` : ''}</small></span><span className="an3-val"><strong>{x.pct}%</strong><Bar pct={x.pct} /></span></li>)}
                  </ol>
                ) : <p className="muted">No student is under half marks.</p>}
              </section>
              <section className="an2-card an3-wide" aria-labelledby="an3-papers">
                <div className="an2-card-head"><h2 id="an3-papers">Papers</h2><button type="button" className="ui-linkbtn" onClick={() => setView('paper')}>Open a paper</button></div>
                <ol className="an3-rows">
                  {[...perPaper].sort((x, y) => (x.pct ?? 101) - (y.pct ?? 101)).slice(0, 8).map((x) => (
                    <li key={x.t.id}>
                      <span className="an3-name"><button type="button" className="ui-linkbtn" onClick={() => { setPick(x.t.id); setView('paper'); }}>{x.t.title}</button><small>{kindLabel(x.t)} · {clsName(x.t.class_id)} · {kindOf(x.t) === 'practice' ? `${practice.filter((p) => p.test_id === x.t.id).length} practices` : `${x.subs}/${x.size} handed in`}</small></span>
                      <span className="an3-val">{x.pct == null ? <span className="muted an3-none">{kindOf(x.t) === 'practice' ? 'practice' : 'not marked'}</span> : <><strong>{x.pct}%</strong><Bar pct={x.pct} /></>}</span>
                    </li>
                  ))}
                </ol>
              </section>
            </div>
          )}
        </>
      ) : view === 'paper' ? (
        <PaperDetail papers={papers} pick={pick} setPick={setPick} data={data} />
      ) : view === 'student' ? (
        <section className="an2-card" aria-labelledby="an3-st">
          <div className="an2-card-head">
            <h2 id="an3-st">Students</h2>
            <span className="an3-tools">
              <label className="tl-find"><Icon name="search" size={16} /><span className="sr-only">Find a student</span><input type="search" placeholder="Find a student" value={find} onChange={(e) => setFind(e.target.value)} /></label>
              <label className="tl-sort"><span>Sort</span><select value={sort} onChange={(e) => setSort(e.target.value)}><option value="low">Lowest first</option><option value="high">Highest first</option><option value="name">Name</option><option value="change">Biggest drop</option></select></label>
            </span>
          </div>
          {people.length ? (
            <table className="tl-table an3-table">
              <thead><tr><th>Student</th><th>Class</th><th>Papers</th><th>Average</th><th>Latest</th><th>Weakest topic</th></tr></thead>
              <tbody>
                {people
                  .filter((x) => !find.trim() || `${x.student?.name || ''} ${x.student?.roll || ''}`.toLowerCase().includes(find.trim().toLowerCase()))
                  .sort((x, y) => (sort === 'high' ? y.pct - x.pct : sort === 'name' ? String(x.student?.name).localeCompare(String(y.student?.name)) : sort === 'change' ? ((x.last?.pct ?? 0) - (x.first ?? 0)) - ((y.last?.pct ?? 0) - (y.first ?? 0)) : x.pct - y.pct))
                  .map((x) => {
                    const change = x.n > 1 && x.last?.pct != null && x.first != null ? x.last.pct - x.first : null;
                    return (
                      <tr key={x.id}>
                        <td className="tl-title">{x.student?.name || 'Student'}<small>Roll {x.student?.roll || '—'}</small></td>
                        <td data-label="Class">{clsName(x.classId)}</td>
                        <td data-label="Papers" className="tl-num">{x.n}</td>
                        <td data-label="Average"><span className="an3-val"><strong className={x.pct < 50 ? 'an3-low' : ''}>{x.pct}%</strong><Bar pct={x.pct} /></span></td>
                        <td data-label="Latest"><a href={`/teacher/results/${x.last.t.id}/${x.last.a.id}`}>{x.last.pct}%</a>{change != null && <small className={change < 0 ? 'an3-down' : 'an3-up'}> {change > 0 ? '▲' : change < 0 ? '▼' : '='}{change ? ` ${Math.abs(change)}` : ''}</small>}<small className="an3-sub">{x.last.t.title}</small></td>
                        <td data-label="Weakest topic">{x.weakest || <span className="muted">—</span>}</td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          ) : <p className="muted">No marked answer sheets for these filters yet.</p>}
        </section>
      ) : (
        <section className="an2-card" aria-labelledby="an3-tp">
          <div className="an2-card-head"><h2 id="an3-tp">Topics</h2><span className="an2-cap">from each question’s “concept tested”, lowest first</span></div>
          {topics.length ? (
            <table className="tl-table an3-table">
              <thead><tr><th>Topic</th><th>Chapter</th><th>Answers</th><th>Papers</th><th>Average</th></tr></thead>
              <tbody>
                {topics.map((x) => (
                  <tr key={x.topic}>
                    <td className="tl-title">{x.topic}</td>
                    <td data-label="Chapter">{x.chapter || <span className="muted">—</span>}</td>
                    <td data-label="Answers" className="tl-num">{x.answers}</td>
                    <td data-label="Papers" className="tl-num">{x.papers}</td>
                    <td data-label="Average"><span className="an3-val"><strong className={x.pct < 50 ? 'an3-low' : ''}>{x.pct}%</strong><Bar pct={x.pct} /></span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="muted">No marked answers for these filters yet. Topics come from each question’s “concept tested”.</p>}
        </section>
      )}
    </div>
  );
}

/** One paper in depth: the old analytics page, for the papers that match the filters. */
function PaperDetail({ papers, pick, setPick, data }) {
  const { classes, attempts, counts, marks } = data;
  const withMarks = papers.filter((t) => testInsights(t, attempts, marks).marked > 0);
  const chosen = papers.find((t) => t.id === pick) || withMarks[0] || papers[0];
  const ins = testInsights(chosen, attempts, marks, data.students);
  const size = counts[chosen.class_id] || 0;
  const subs = attempts.filter((a) => a.test_id === chosen.id && a.submitted_at);
  const mins = subs.filter((a) => a.started_at).map((a) => (Date.parse(a.submitted_at) - Date.parse(a.started_at)) / 60000);
  const avgMin = mins.length ? Math.round(mins.reduce((x, y) => x + y, 0) / mins.length) : null;
  const cls = classes.find((c) => c.id === chosen.class_id);
  const avgPct = ins.marked && ins.max ? Math.round((ins.avg / ins.max) * 100) : null;
  return (
    <div className="an2">
      <div className="an2-head an2-subhead">
        <div>
          <p className="an2-eyebrow">{kindLabel(chosen)} · {className(cls)}{chosen.subject ? ` · ${chosen.subject}` : ''}</p>
          <h2 className="an2-title">{chosen.title}</h2>
        </div>
        <label className="an2-pick">
          <span className="sr-only">Choose a paper</span>
          <select value={chosen.id} onChange={(e) => setPick(e.target.value)}>
            {papers.map((t) => <option key={t.id} value={t.id}>{t.title} · {className(classes.find((c) => c.id === t.class_id))}</option>)}
          </select>
        </label>
      </div>

      <div className="an2-kpis">
        <section className="an2-card an2-kpi is-ring" aria-label="Submitted">
          <Ring value={subs.length} total={size} label={`${subs.length} of ${size} submitted`} />
          <div><p className="an2-label">Submitted</p><p className="an2-big">{subs.length}<small> / {size}</small></p></div>
        </section>
        <section className="an2-card an2-kpi" aria-label="Class average">
          <p className="an2-label">Class average</p>
          {ins.marked ? <p className="an2-big">{fmt(ins.avg)}<small> / {ins.max}</small></p> : <p className="an2-wait">After marks are approved</p>}
          {avgPct != null && <span className="an2-meter" aria-hidden="true"><span style={{ width: `${avgPct}%` }} /></span>}
        </section>
        <section className="an2-card an2-kpi" aria-label="Marked">
          <p className="an2-label">Marked</p>
          <p className="an2-big">{ins.marked}<small> / {subs.length}</small></p>
          <p className="an2-cap">{subs.length - ins.marked ? `${subs.length - ins.marked} still to check` : 'All checked'}</p>
        </section>
        <section className="an2-card an2-kpi" aria-label="Average time">
          <p className="an2-label">Average time</p>
          <p className="an2-big">{avgMin == null ? '—' : avgMin}<small>{avgMin == null ? '' : ' min'}</small></p>
          <p className="an2-cap">{chosen.duration_min ? `of ${chosen.duration_min} min allowed` : 'no time limit'}</p>
        </section>
      </div>

      {!ins.marked ? (
        <section className="an2-card an2-empty">
          <h2>Approve marks to see the details</h2>
          <p className="muted">Once marks are approved in Results, this page shows each question, what to teach again and who needs help.</p>
          <a className="btn primary" href={`/teacher/results/${chosen.id}`}>Open the results</a>
        </section>
      ) : (
        <div className="an2-grid">
          <section className="an2-card" aria-labelledby="an2-q">
            <div className="an2-card-head"><h2 id="an2-q">Question by question</h2><span className="an2-cap">average mark, as a share of each question</span></div>
            <ol className="an2-qs">
              {ins.perQ.map((q) => (
                <li key={q.n}>
                  <span className="an2-qn">Q{q.n}</span>
                  <div className="an2-qmain">
                    <div className="an2-qrow">
                      <span className="an2-qtext">{q.concept || q.text}</span>
                      <span className="an2-qval">{q.answered === 0 && !q.avg ? <span className="muted">not answered</span> : <><strong>{q.pct}%</strong><span className="muted"> · {fmt(q.avg)}/{q.max}</span></>}</span>
                    </div>
                    <span className="an2-bar" aria-hidden="true"><span style={{ width: `${q.pct || 0}%` }} className={q.pct != null && q.pct < 50 ? 'low' : ''} /></span>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <div className="an2-side">
            <section className="an2-card" aria-labelledby="an2-teach">
              <div className="an2-card-head"><h2 id="an2-teach">What to teach again</h2></div>
              {ins.topMissed.length ? (
                <ol className="an2-list">
                  {ins.topMissed.map((m, i) => (
                    <li key={`${m.q}-${m.point}`}><span className="an2-dot">{i + 1}</span><div><p>{m.point}</p><p className="an2-cap">Q{m.q} · missed by {m.missed} of {m.seen}</p></div></li>
                  ))}
                </ol>
              ) : <p className="muted">Nothing stands out.</p>}
            </section>

            <section className="an2-card" aria-labelledby="an2-help">
              <div className="an2-card-head"><h2 id="an2-help">Students who need help</h2></div>
              {ins.needHelp.length ? (
                <ul className="an2-list">
                  {ins.needHelp.map((x) => (
                    <li key={x.a.id}>
                      <span className="an2-av" aria-hidden="true">{(x.student?.name || '?').split(/\s+/).map((w) => w[0]).slice(0, 2).join('')}</span>
                      <div><p><a href={`/teacher/results/${chosen.id}/${x.a.id}`}>{x.student?.name || 'Student'}</a> · <strong>{fmt(x.total)}/{ins.max}</strong></p><p className="an2-cap">Roll {x.student?.roll} · weakest: {x.weakest}</p></div>
                    </li>
                  ))}
                </ul>
              ) : <p className="muted">No marked student is under half marks.</p>}
            </section>

            <section className="an2-card an2-ai" aria-labelledby="an2-ai">
              <div className="an2-card-head"><h2 id="an2-ai">You and the AI</h2></div>
              {ins.aiCheck.total ? (
                <div className="an2-ai-row">
                  <Ring value={ins.aiCheck.changed} total={ins.aiCheck.total} size={72} label={`${ins.aiCheck.changed} of ${ins.aiCheck.total} AI marks changed`} />
                  <p>You changed <strong>{ins.aiCheck.changed}</strong> of {ins.aiCheck.total} suggested marks: {ins.aiCheck.up} raised, {ins.aiCheck.down} lowered. Every change is logged.</p>
                </div>
              ) : <p className="muted">No AI-suggested marks approved yet.</p>}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}

