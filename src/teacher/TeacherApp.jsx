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
import { teacherCommand, TEACHER_VOICE_HELP } from '../lib/voiceNav.js';
import { isDemo, enterDemo, leaveDemo } from '../lib/demoMode.js';
import { speak, listen, stopVoice, canListen } from '../student/voice.js';
import { Masthead, TabBar, MicButton, VoiceDock, PageHead, Empty, Stat, StatusBar, useOnline, useAiStatus } from '../ui/Shell.jsx';
import './teacher.css';

const LANGS = [
  ['en-IN', 'English'],
  ['hi-IN', 'Hindi'],
  ['ta-IN', 'Tamil'],
];
const className = (c) => (c ? `${c.name}${c.section ? ` ${c.section}` : ''}` : 'No class');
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
  if (/^\/results/.test(route)) return 'results';
  if (/^\/analytics/.test(route)) return 'analytics';
  return 'classes';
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
        if (ins.topMissed[0]) line += ` Most missed point: ${ins.topMissed[0].point}.`;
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
  const [note, setNote] = useState({ msg: '', at: 0 });
  const [data, setData] = useState({ classes: [], tests: [], attempts: [], counts: {}, students: {}, marks: [], loaded: false });
  const [voice, setVoice] = useState('off');
  const [dock, setDock] = useState({ said: '', heard: '' });
  const say = useCallback((msg) => setNote({ msg, at: Date.now() }), []);
  const route = useRoute();
  const demo = isDemo();
  const online = useOnline();
  const aiOn = useAiStatus();
  // A message stays on the page it was meant for: it clears on the next page change, unless it
  // was just said (as when saving and then opening the new page).
  useEffect(() => {
    setNote((n) => (Date.now() - n.at > 1500 ? { msg: '', at: 0 } : n));
  }, [route]);
  const status = note.msg;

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
    setData({ classes, tests, attempts, counts, students, marks, rejoins, loaded: true });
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
    if (cmd.type === 'help') return TEACHER_VOICE_HELP;
    if (cmd.type === 'go') {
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
    if (cmd.type === 'signout') {
      signOut();
      return '';
    }
    return '';
  };
  const onMic = async () => {
    if (voice !== 'off') return voiceOff('Voice is off.');
    if (!canListen()) return setDock({ said: 'This browser cannot hear speech. Use Google Chrome, or click instead.', heard: '' });
    const id = ++voiceRun.current;
    let quietTurns = 0;
    setDock({ said: 'Listening. Say what you want, like “open class 8 B”. Say “stop” to end.', heard: '' });
    while (id === voiceRun.current) {
      setVoice('listening');
      const heard = await listen({ lang: 'en-IN', timeoutMs: 10000 });
      if (id !== voiceRun.current) return undefined;
      if (!heard) {
        quietTurns++;
        if (quietTurns >= 3) return voiceOff('Voice turned off after a quiet minute. Press Voice (Alt+V) to talk again.');
        continue;
      }
      quietTurns = 0;
      setDock({ said: '', heard });
      setVoice('busy');
      let cmd = teacherCommand(heard, { classes: dataRef.current.classes, tests: dataRef.current.tests });
      if (!cmd) cmd = await askAi(heard);
      if (id !== voiceRun.current) return undefined;
      if (!cmd) {
        await talk('Sorry, I did not get that. Say help to hear what you can say.', id);
        continue;
      }
      if (cmd.type === 'stopVoice') return voiceOff('Voice is off.');
      const msg = await perform(cmd);
      if (msg) await talk(msg, id);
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
      <div className="ui-page t-app">
        {ribbon}
        <Masthead area="teacher" />
        <main className="ui-main">
          {!store || session === undefined ? <p className="muted">{status || 'Loading…'}</p>
            : !session ? <SignIn store={store} onDone={() => refresh()} />
              : <Onboard store={store} onDone={() => refresh()} />}
        </main>
      </div>
    );
  }

  const tab = tabOf(route);
  const published = data.tests.filter((t) => t.status === 'published').length;
  const submitted = data.attempts.filter((a) => a.submitted_at).length;
  const tabs = [
    { id: 'classes', label: 'Classes', href: '/teacher/classes', hint: data.loaded ? data.classes.length : null },
    { id: 'tests', label: 'Tests', href: '/teacher/tests', hint: data.loaded ? data.tests.length : null },
    { id: 'results', label: 'Results', href: '/teacher/results', hint: data.loaded && submitted ? submitted : null },
    { id: 'analytics', label: 'Analytics', href: '/teacher/analytics' },
  ];

  let page;
  const m = route.match(/^\/(class|test|results)\/([\w-]+)$/);
  const mr = route.match(/^\/results\/([\w-]+)\/([\w-]+)$/);
  if (route === '/new') page = <NewTest store={store} say={say} />;
  else if (mr) page = <MarkReview store={store} testId={mr[1]} attemptId={mr[2]} data={data} say={say} reload={reload} />;
  else if (m?.[1] === 'class') page = <ClassPage store={store} id={m[2]} say={say} reload={reload} />;
  else if (m?.[1] === 'test') page = <TestPage store={store} id={m[2]} say={say} reload={reload} attempts={data.attempts} />;
  else if (m?.[1] === 'results') page = <ResultsDetail store={store} id={m[2]} data={data} say={say} reload={reload} />;
  else if (tab === 'tests') page = <TestsTab data={data} />;
  else if (tab === 'results') page = <ResultsTab data={data} />;
  else if (tab === 'analytics') page = <AnalyticsTab data={data} published={published} submitted={submitted} />;
  else page = <ClassesTab store={store} data={data} say={say} reload={reload} />;

  return (
    <div className="ui-page t-app">
      {ribbon}
      <Masthead area="teacher">
        <span className="ui-who">{me.teacher.name} · {me.school?.name}</span>
        {store.mode === 'local' && !demo && <span className="ui-pill warn" title="Saved in this browser only">This device only</span>}
        <button type="button" className="ui-link" onClick={signOut}>{demo ? 'Leave demo' : 'Sign out'}</button>
      </Masthead>
      <TabBar tabs={tabs} current={tab} label="Teacher" aside={<MicButton state={voice} onClick={onMic} />} />
      <main className="ui-main">
        <p className="t-status" role="status" aria-live="polite">{status}</p>
        <RejoinRequests store={store} data={data} say={say} reload={reload} />
        {page}
      </main>
      <StatusBar
        items={[
          !online ? { label: 'Offline: changes cannot be saved until the connection returns', tone: 'warn' }
            : store.mode === 'online' ? { label: 'School database connected', tone: 'good' } : { label: demo ? 'Demo school: saved in this browser' : 'Saved in this browser only', tone: '' },
          aiOn === null ? { label: 'Checking the AI…' } : aiOn ? { label: 'AI drafting and mark suggestions on', tone: 'good' }
            : { label: 'AI off: upload or type papers; multiple choice is still marked, written answers by hand', tone: 'warn' },
          canListen() ? { label: 'Voice commands ready', tone: 'good' } : { label: 'Voice needs Google Chrome; everything also works by click', tone: 'warn' },
        ]}
      />
      <VoiceDock
        state={voice}
        said={dock.said}
        heard={dock.heard}
        hint="Try: “open tests”, “open class 8 B”, “how did the class do”"
        onMic={onMic}
        onClose={voice === 'off' ? () => setDock({ said: '', heard: '' }) : undefined}
      />
    </div>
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

// ───────────────────────────── sign in, with a one-click demo ─────────────────────────────

function SignIn({ store, onDone }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [creating, setCreating] = useState(false);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const act = async (fn) => {
    setBusy(true);
    setMsg('');
    try {
      await fn();
    } catch (e) {
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="t-signin">
      <section className="ui-sheet t-signin-form" aria-labelledby="signin-h">
        <PageHead eyebrow="Teacher" title={creating ? 'Create your account' : 'Sign in'} />
        <p className="muted">
          {store.mode === 'local'
            ? 'No online database is set up, so everything is saved in this browser only. Any email works.'
            : creating ? 'Use your school email and at least 8 characters for the password.' : 'Use your email and password.'}
        </p>
        <form
          className="t-form"
          onSubmit={(e) => {
            e.preventDefault();
            act(async () => {
              if (creating) await store.signUp(email, password);
              else await store.signIn(email, password);
              onDone();
            });
          }}
        >
          <label className="field">
            <span>Email</span>
            <input type="email" required={store.mode !== 'local'} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          </label>
          {store.mode !== 'local' && (
            <label className="field">
              <span>Password</span>
              <input type="password" required minLength={creating ? 8 : undefined} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={creating ? 'new-password' : 'current-password'} />
            </label>
          )}
          <button className="btn primary big" disabled={busy}>
            {store.mode === 'local' ? 'Continue' : creating ? 'Create account' : 'Sign in'}
          </button>
        </form>
        {store.mode !== 'local' && (
          <button type="button" className="ui-linkbtn t-switch" onClick={() => { setCreating(!creating); setMsg(''); }}>
            {creating ? 'I already have an account' : 'First time? Create an account'}
          </button>
        )}
        <p role="alert" className="t-error">{msg}</p>
      </section>

      <section className="ui-sheet ruled t-try" aria-labelledby="try-h">
        <p className="ui-section-title">No account needed</p>
        <h2 id="try-h">Try it now</h2>
        <p>Open a sample school with one class of six students and a ready test. Click around, publish, and join the test as a student in this browser.</p>
        <ul className="t-try-list">
          <li>Class 8 B, six sample students</li>
          <li>Photosynthesis test, code <strong className="ui-code">427 913</strong></li>
          <li>AI paper drafting, results and analytics</li>
        </ul>
        <button type="button" className="btn primary big" disabled={busy} onClick={() => act(async () => { await enterDemo(); window.location.reload(); })}>
          Open the demo school
        </button>
      </section>
    </div>
  );
}

function Onboard({ store, onDone }) {
  const [school, setSchool] = useState('');
  const [name, setName] = useState('');
  const [msg, setMsg] = useState('');
  return (
    <section className="ui-sheet t-narrow" aria-labelledby="onboard-h">
      <PageHead eyebrow="One-time setup" title="Your school" />
      <form
        className="t-form"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await store.onboard({ schoolName: school, teacherName: name });
            onDone();
          } catch (err) {
            setMsg(err.message);
          }
        }}
      >
        <label className="field"><span>School name</span><input required value={school} onChange={(e) => setSchool(e.target.value)} /></label>
        <label className="field"><span>Your name</span><input required value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="check t-consent">
          <input type="checkbox" required />
          <span>Our school will get consent from each student's parent or guardian before students use Awaaz Pariksha. Students' voices are recorded during tests and deleted after 30 days; answers are stored in India; AI suggests marks and teachers decide.</span>
        </label>
        <div className="t-row">
          <button className="btn primary big">Continue</button>
          <button type="button" className="btn quiet" onClick={() => { setSchool(DEMO_SCHOOL); setName('Demo Teacher'); }}>Fill in demo names</button>
        </div>
      </form>
      <p role="alert" className="t-error">{msg}</p>
    </section>
  );
}

// ───────────────────────────── Classes tab ─────────────────────────────

function ClassesTab({ store, data, say, reload }) {
  const [name, setName] = useState('');
  const [section, setSection] = useState('');
  const { classes, counts, loaded } = data;
  if (!loaded) return <p className="muted">Loading…</p>;
  return (
    <>
      <PageHead title="Classes" sub="Each class has a list of students. Students join a test by saying their name, which is matched to this list." />
      <div className="ui-grid-2">
        <section className="ui-sheet" aria-label="Your classes">
          {classes.length ? (
            <ul className="ui-rows">
              {classes.map((c) => (
                <li key={c.id}>
                  <a className="ui-row" href={`/teacher/class/${c.id}`}>
                    <span className="t-avatar" aria-hidden="true">{(c.name.match(/\d+/) || [c.name[0]])[0]}{c.section}</span>
                    <span className="ui-row-main">
                      <span className="ui-row-title">{className(c)}</span>
                      <span className="ui-row-sub">{counts[c.id] ?? '…'} students</span>
                    </span>
                    <span className="ui-row-end"><span className="ui-chev" aria-hidden="true">›</span></span>
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <Empty
              title="No classes yet"
              action={
                <button type="button" className="btn" onClick={async () => { try { const r = await seedDemo(store); say(`Demo class and backup test added. Test code ${r.code}.`); reload(); } catch (e) { say(e.message); } }}>
                  Add the demo class and backup test
                </button>
              }
            >
              Add a class on the right, then paste its list of students.
            </Empty>
          )}
        </section>
        <section className="ui-sheet" aria-labelledby="add-class-h">
          <h2 id="add-class-h">Add a class</h2>
          <form
            className="t-form"
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                const c = await store.createClass({ name, section });
                setName('');
                setSection('');
                say(`Added ${className(c)}.`);
                go(`/class/${c.id}`);
              } catch (err) {
                say(err.message);
              }
            }}
          >
            <div className="t-row">
              <label className="field grow"><span>Class</span><input required placeholder="Class 8" value={name} onChange={(e) => setName(e.target.value)} /></label>
              <label className="field"><span>Section</span><input placeholder="B" value={section} onChange={(e) => setSection(e.target.value)} size={4} /></label>
            </div>
            <button className="btn primary">Add class</button>
          </form>
        </section>
      </div>
    </>
  );
}

// ───────────────────────────── Tests tab ─────────────────────────────

function TestsTab({ data }) {
  const { tests, classes, attempts, loaded } = data;
  const byId = useMemo(() => Object.fromEntries(classes.map((c) => [c.id, c])), [classes]);
  if (!loaded) return <p className="muted">Loading…</p>;
  return (
    <>
      <PageHead
        title="Tests"
        sub="The AI drafts a paper from your chapters. You check every question, then publish it with a code."
        actions={<a className="btn primary" href="/teacher/new">New test</a>}
      />
      <section className="ui-sheet" aria-label="Your tests">
        {tests.length ? (
          <ul className="ui-rows">
            {tests.map((t) => {
              const done = attempts.filter((a) => a.test_id === t.id && a.submitted_at).length;
              return (
                <li key={t.id}>
                  <a className="ui-row" href={`/teacher/test/${t.id}`}>
                    <span className="ui-row-main">
                      <span className="ui-row-title">{t.title || 'Untitled test'}</span>
                      <span className="ui-row-sub">
                        {[className(byId[t.class_id]), t.subject, `${(t.questions || []).length} questions`, t.duration_min ? `${t.duration_min} min` : null].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    <span className="ui-row-end">
                      {t.status === 'published' && <span className="t-code-tag">Code <strong className="ui-code">{spacedCode(t.code)}</strong></span>}
                      {done > 0 && <span>{done} submitted</span>}
                      <span className={`ui-pill ${t.status === 'published' ? 'good' : 'warn'}`}>{t.status === 'published' ? 'Published' : 'Draft'}</span>
                      <span className="ui-chev" aria-hidden="true">›</span>
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
        ) : (
          <Empty title="No tests yet" action={<a className="btn primary" href="/teacher/new">Create the first test</a>}>
            Ask the AI to draft one, upload a PDF, or type the questions.
          </Empty>
        )}
      </section>
    </>
  );
}

// ───────────────────────────── Results tab ─────────────────────────────

function ResultsTab({ data }) {
  const { tests, classes, attempts, counts, loaded } = data;
  if (!loaded) return <p className="muted">Loading…</p>;
  const shown = tests.filter((t) => t.status === 'published' || attempts.some((a) => a.test_id === t.id));
  return (
    <>
      <PageHead title="Results" sub="Who has joined and submitted each test. Every submission is sealed: the seal code proves the answers were not changed afterwards." actions={<span className="ui-pill live">Live</span>} />
      <section className="ui-sheet" aria-label="Tests with results">
        {shown.length ? (
          <ul className="ui-rows">
            {shown.map((t) => {
              const mine = attempts.filter((a) => a.test_id === t.id);
              const done = mine.filter((a) => a.submitted_at).length;
              const size = counts[t.class_id] || 0;
              const pct = size ? Math.round((done / size) * 100) : 0;
              const cls = classes.find((c) => c.id === t.class_id);
              return (
                <li key={t.id}>
                  <a className="ui-row" href={`/teacher/results/${t.id}`}>
                    <span className="ui-row-main">
                      <span className="ui-row-title">{t.title}</span>
                      <span className="ui-row-sub">{className(cls)} · code {spacedCode(t.code)}</span>
                    </span>
                    <span className="ui-row-end t-progress">
                      <span className="ui-bar good" style={{ width: 120 }}><span style={{ width: `${pct}%` }} /></span>
                      <span><strong>{done}</strong> of {size} submitted</span>
                      <span className="ui-chev" aria-hidden="true">›</span>
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
        ) : (
          <Empty title="No results yet">Publish a test and share its code. Results appear here as students join and submit.</Empty>
        )}
      </section>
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
    if (on && !window.confirm(`Publish results for ${t.title}? Each student hears their own marks and feedback in My results.`)) return;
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
    } finally {
      setBusy('');
    }
  };
  const suggest = () => run('ai', async () => {
    const d = await suggestMarks(store, t, attemptId);
    say(d.ai ? `Marks suggested in ${Math.round((d.ms || 0) / 100) / 10} seconds. Check each one.` : 'AI marking is off: multiple choice is marked; mark the written answers yourself.');
  });
  const setMark = (n, patch) => run(`q${n}`, async () => {
    await store.setMark(attemptId, n, patch, Number(questions[n - 1]?.marks) || 0);
    setDraft((d) => ({ ...d, [n]: undefined }));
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
                <AnswerText text={answers[i]} quotes={(det.points || []).map((p) => p.evidence).filter(Boolean)} doubts={(sub?.doubts || []).filter((d) => d.q === n)} />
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
                  </tbody>
                </table>
              )}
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
    return { n: i + 1, text: q.text, concept: q.concept || '', max, avg, pct: avg == null || !max ? null : Math.round((avg / max) * 100) };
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

function AnalyticsTab({ data, published, submitted }) {
  const { tests, classes, attempts, counts, marks, loaded } = data;
  const live = tests.filter((t) => t.status === 'published');
  const [pick, setPick] = useState('');
  if (!loaded) return <p className="muted">Loading…</p>;
  const students = Object.values(counts).reduce((a, b) => a + b, 0);
  const finished = attempts.filter((a) => a.submitted_at && a.started_at);
  const avgMin = finished.length
    ? Math.round(finished.reduce((s, a) => s + (Date.parse(a.submitted_at) - Date.parse(a.started_at)), 0) / finished.length / 60000)
    : null;
  const withMarks = live.filter((t) => testInsights(t, attempts, marks).marked > 0);
  const chosen = live.find((t) => t.id === pick) || withMarks[0] || live[0];
  const ins = chosen ? testInsights(chosen, attempts, marks, data.students) : null;
  return (
    <>
      <PageHead title="Analytics" sub="How your classes are doing, and what to teach again." />
      <div className="ui-stats">
        <Stat value={classes.length} label="Classes" />
        <Stat value={students} label="Students" />
        <Stat value={published} label="Published tests" />
        <Stat value={submitted} label="Submissions" tone={submitted ? 'good' : undefined} />
        <Stat value={avgMin == null ? '—' : `${avgMin} min`} label="Average time to submit" />
      </div>

      <section className="ui-sheet" aria-labelledby="by-test-h">
        <div className="ui-sheet-head"><h2 id="by-test-h">Submission by test</h2></div>
        {live.length ? (
          <ul className="t-bars">
            {live.map((t) => {
              const size = counts[t.class_id] || 0;
              const done = attempts.filter((a) => a.test_id === t.id && a.submitted_at).length;
              const pct = size ? Math.round((done / size) * 100) : 0;
              return (
                <li key={t.id}>
                  <span className="t-bars-label"><a href={`/teacher/results/${t.id}`}>{t.title}</a><span className="muted"> · {className(classes.find((c) => c.id === t.class_id))}</span></span>
                  <span className="ui-bar good" aria-hidden="true"><span style={{ width: `${pct}%` }} /></span>
                  <span className="t-bars-num">{done}/{size} · {pct}%</span>
                </li>
              );
            })}
          </ul>
        ) : (
          <Empty title="Nothing to show yet">Publish a test to see who joins and submits.</Empty>
        )}
      </section>

      {chosen && (
        <section className="ui-sheet" aria-labelledby="by-q-h">
          <div className="ui-sheet-head">
            <h2 id="by-q-h">Marks by question</h2>
            {live.length > 1 && (
              <label className="field t-inline-field"><span className="sr-only">Test</span>
                <select value={chosen.id} onChange={(e) => setPick(e.target.value)}>{live.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</select>
              </label>
            )}
          </div>
          {ins.marked ? (
            <>
              <p className="muted">{chosen.title}: {ins.marked} of {ins.subs} submissions marked · class average <strong>{fmt(ins.avg)}/{ins.max}</strong></p>
              <ul className="t-bars t-qbars">
                {ins.perQ.map((q) => (
                  <li key={q.n}>
                    <span className="t-bars-label"><strong>Q{q.n}</strong> {q.concept || q.text}</span>
                    <span className={`ui-bar ${q.pct != null && q.pct < 50 ? 'weak' : 'good'}`} aria-hidden="true"><span style={{ width: `${q.pct || 0}%` }} /></span>
                    <span className="t-bars-num">{q.pct == null ? '—' : `${fmt(q.avg)}/${q.max} · ${q.pct}%`}</span>
                  </li>
                ))}
              </ul>
              {ins.byConcept.length > 1 && (
                <div className="t-concepts">
                  <h3>By concept</h3>
                  <ul className="t-bars">
                    {ins.byConcept.map((c) => (
                      <li key={c.concept}>
                        <span className="t-bars-label">{c.concept} <span className="muted">· Q{c.qs.join(', Q')}</span></span>
                        <span className={`ui-bar ${c.pct < 50 ? 'weak' : 'good'}`} aria-hidden="true"><span style={{ width: `${c.pct}%` }} /></span>
                        <span className="t-bars-num">{c.pct}%</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {ins.topMissed.length > 0 && (
                <div className="t-missed">
                  <h3>Teach again: most missed marking points</h3>
                  <ul>
                    {ins.topMissed.map((m) => (
                      <li key={`${m.q}-${m.point}`}><strong>Q{m.q}:</strong> {m.point} <span className="muted">— missed by {m.missed} of {m.seen}</span></li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="t-two">
                <div className="t-help">
                  <h3>Students who need help</h3>
                  {ins.needHelp.length ? (
                    <ul className="ui-rows">
                      {ins.needHelp.map((x) => (
                        <li key={x.a.id}>
                          <a className="ui-row" href={`/teacher/results/${chosen.id}/${x.a.id}`}>
                            <span className="ui-row-main">
                              <span className="ui-row-title">{x.student?.name || 'Student'}{x.student?.roll ? <span className="muted"> · Roll {x.student.roll}</span> : null}</span>
                              <span className="ui-row-sub">Weakest: {x.weakest}</span>
                            </span>
                            <span className="ui-row-end"><strong>{fmt(x.total)}/{ins.max}</strong> <span className="ui-pill warn plain">{x.pct}%</span></span>
                          </a>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="muted">No marked student is under half marks.</p>}
                </div>
                <div className="t-aicheck">
                  <h3>You and the AI</h3>
                  {ins.aiCheck.total ? (
                    <>
                      <p className="t-aicheck-num"><strong>{ins.aiCheck.changed}</strong> of {ins.aiCheck.total} AI marks changed by you ({Math.round((ins.aiCheck.changed / ins.aiCheck.total) * 100)}%)</p>
                      <p className="muted small">{ins.aiCheck.up} raised, {ins.aiCheck.down} lowered. Every change is logged with the time. If you rarely change a mark, spot-check a few answers by listening.</p>
                    </>
                  ) : <p className="muted">No AI-suggested marks settled yet.</p>}
                </div>
              </div>
            </>
          ) : (
            <Empty title="No marked answers yet">Approve marks in Results to see averages by question and the points students miss most.</Empty>
          )}
        </section>
      )}
    </>
  );
}

// ───────────────────────────── a class and its list ─────────────────────────────

function ClassPage({ store, id, say, reload }) {
  const [cls, setCls] = useState(null);
  const [students, setStudents] = useState([]);
  const [text, setText] = useState('');
  const [one, setOne] = useState({ roll: '', name: '' });
  const parsed = useMemo(() => parseClassList(text), [text]);
  const act1 = async (fn) => {
    try {
      await fn();
      await load();
      reload?.();
    } catch (e) {
      say(e.message);
    }
  };
  const load = useCallback(async () => {
    setCls((await store.listClasses()).find((c) => c.id === id) || false);
    setStudents(await store.listStudents(id));
  }, [store, id]);
  useEffect(() => { load().catch((e) => say(e.message)); }, [load, say]);

  if (cls === null) return <p className="muted">Loading…</p>;
  if (!cls) return <p>Class not found. <a href="/teacher/classes">Back</a></p>;
  return (
    <>
    <a className="ui-back" href="/teacher/classes">← All classes</a>
    <section className="ui-sheet t-card" aria-labelledby="class-h">
      <PageHead eyebrow="Class" title={<span id="class-h">{className(cls)}</span>} sub={`${students.length} ${students.length === 1 ? 'student' : 'students'}`} />
      {students.length ? (
        <table className="t-table narrow">
          <thead><tr><th>Roll</th><th>Name</th><th><span className="sr-only">Remove</span></th></tr></thead>
          <tbody>
            {students.map((s) => (
              <tr key={s.id}>
                <td>{s.roll}</td>
                <td>{s.name}</td>
                <td>
                  <button type="button" className="btn quiet t-small" aria-label={`Remove ${s.name}`}
                    onClick={() => { if (window.confirm(`Remove ${s.name} (roll ${s.roll}) from ${className(cls)}?`)) act1(async () => { await store.removeStudent(s.id, s.name); say(`Removed ${s.name}.`); }); }}>
                    Remove
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="muted">No students yet.</p>
      )}
      <form
        className="t-row t-addone"
        onSubmit={(e) => {
          e.preventDefault();
          if (!one.roll.trim() || !one.name.trim()) return say('Give a roll number and a name.');
          act1(async () => { const st = await store.addStudent(id, one); setOne({ roll: '', name: '' }); say(`Added ${st.name}, roll ${st.roll}.`); });
        }}
      >
        <label className="field"><span>Roll</span><input value={one.roll} onChange={(e) => setOne({ ...one, roll: e.target.value })} size={5} placeholder="17" /></label>
        <label className="field grow"><span>Name</span><input value={one.name} onChange={(e) => setOne({ ...one, name: e.target.value })} placeholder="Student's full name" /></label>
        <button className="btn">Add one student</button>
      </form>
      <h2>{students.length ? 'Update the whole list' : 'Paste the class list'}</h2>
      <p className="muted">One student per line: roll number, then name. For example: <code>14, Riya Sharma</code>. Copy straight from a spreadsheet.</p>
      <label className="field">
        <span>Class list</span>
        <textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder={'11, Aarav Mehta\n12, Kavya Iyer'} />
      </label>
      {text && (
        <p aria-live="polite">
          Found {parsed.rows.length} {parsed.rows.length === 1 ? 'student' : 'students'}.
          {parsed.problems.length > 0 && <span className="t-error"> {parsed.problems.length} {parsed.problems.length === 1 ? 'line needs' : 'lines need'} fixing.</span>}
        </p>
      )}
      {parsed.problems.length > 0 && <ul className="t-warn">{parsed.problems.map((p) => <li key={p}>{p}</li>)}</ul>}
      <div className="t-row">
        <button
          type="button"
          className="btn primary"
          disabled={!parsed.rows.length || parsed.problems.length > 0}
          onClick={async () => {
            if (students.length && !window.confirm(`Update ${className(cls)} to match this list? Students with the same roll number keep their records; rolls not in the list are removed.`)) return;
            try {
              await store.replaceStudents(id, parsed.rows);
              setText('');
              say(`Saved ${parsed.rows.length} students in ${className(cls)}.`);
              load();
              reload?.();
            } catch (e) {
              say(e.message);
            }
          }}
        >
          Save class list
        </button>
        <button
          type="button"
          className="btn danger"
          onClick={async () => {
            if (!window.confirm(`Delete ${className(cls)} and its class list? Tests stay, without a class.`)) return;
            await store.deleteClass(id);
            say(`Deleted ${className(cls)}.`);
            go('/classes');
          }}
        >
          Delete class
        </button>
      </div>
    </section>
    </>
  );
}

// ───────────────────────────── new test: ask the AI, upload, or type ─────────────────────────────

const emptyRequest = { board: 'CBSE', className: '', subject: '', chapters: '', syllabus: '', written: 4, mcq: 2, totalMarks: 20, language: 'en-IN' };

function NewTest({ store, say }) {
  const [classes, setClasses] = useState([]);
  const [classId, setClassId] = useState('');
  const [req, setReq] = useState(emptyRequest);
  const [minutes, setMinutes] = useState(30);
  const [ai, setAi] = useState(null);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  useEffect(() => {
    store.listClasses().then(setClasses);
    fetch('/api/paper').then((r) => r.json()).then((d) => setAi(!!d.enabled)).catch(() => setAi(false));
  }, [store]);
  const set = (k) => (e) => setReq({ ...req, [k]: e.target.type === 'number' ? Number(e.target.value) : e.target.value });
  const cls = classes.find((c) => c.id === classId);

  const create = async (fields) => {
    const t = await store.saveTest({
      class_id: classId || null,
      subject: req.subject,
      board: req.board,
      chapters: req.chapters,
      syllabus: req.syllabus,
      language: req.language,
      duration_min: Number(minutes) || 0,
      extra_time: true,
      total_marks: Number(req.totalMarks) || 0,
      ...fields,
    });
    go(`/test/${t.id}`);
  };

  const draft = async () => {
    setBusy('ai');
    setMsg('');
    try {
      const input = normalizePaperInput({ ...req, className: req.className || (cls ? cls.name : '') });
      const r = await fetch('/api/paper', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ input }) });
      const d = await r.json();
      if (!r.ok || d.error) throw new Error(d.error || `The AI service answered ${r.status}.`);
      say(`The AI drafted ${d.questions.length} questions. Check each one, edit or remove, then approve and publish.`);
      await create({ title: d.title || `${req.subject} test`, source: 'ai', questions: d.questions, warnings: d.warnings, request: input });
    } catch (e) {
      setMsg(e.message);
    } finally {
      setBusy('');
    }
  };

  const upload = async (file) => {
    if (!file) return;
    setBusy('pdf');
    setMsg('');
    try {
      const r = await fileToText(file);
      if (r.scanned) throw new Error(`${file.name} looks like a scanned paper with no text. Use a PDF made from a typed document.`);
      const p = parsePaper(r.text);
      const questions = p.questions.map((q) => ({
        type: q.type, text: q.text, marks: q.marks || 1, chapter: req.chapters || '', concept: '',
        options: q.options || [], answer_index: -1, rubric: [], model_answer: '',
      }));
      const checked = validatePaper({ questions });
      if (p.minutes) setMinutes(p.minutes);
      say(`Read ${r.pages} ${r.pages === 1 ? 'page' : 'pages'} and found ${questions.length} questions. Add marking points and correct options, then publish.`);
      await create({ title: p.title || file.name.replace(/\.[^.]+$/, ''), source: 'pdf', questions: checked.questions, warnings: checked.warnings, duration_min: p.minutes || Number(minutes) || 0 });
    } catch (e) {
      setMsg(e.message);
    } finally {
      setBusy('');
    }
  };

  return (
    <>
    <a className="ui-back" href="/teacher/tests">← All tests</a>
    <section className="ui-sheet t-card" aria-labelledby="new-h">
      <PageHead eyebrow="New test" title={<span id="new-h">Draft a question paper</span>} sub="Tell the AI what to test. It drafts a paper that can be answered by voice, with marking points for each question. You check every question before anything reaches students." />
      <form onSubmit={(e) => { e.preventDefault(); draft(); }} className="t-form">
        <div className="t-grid">
          <label className="field"><span>Class</span>
            <select value={classId} onChange={(e) => setClassId(e.target.value)}>
              <option value="">Choose a class</option>
              {classes.map((c) => <option key={c.id} value={c.id}>{className(c)}</option>)}
            </select>
          </label>
          <label className="field"><span>Subject</span><input required value={req.subject} onChange={set('subject')} placeholder="Science" /></label>
          <label className="field"><span>Board</span><input value={req.board} onChange={set('board')} placeholder="CBSE" /></label>
          <label className="field"><span>Language of the paper</span>
            <select value={req.language} onChange={set('language')}>{LANGS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          </label>
        </div>
        <label className="field"><span>Chapters to test</span><input value={req.chapters} onChange={set('chapters')} placeholder="Photosynthesis; Nutrition in plants" /></label>
        <label className="field">
          <span>Syllabus or notes (optional, recommended)</span>
          <textarea rows={5} value={req.syllabus} onChange={set('syllabus')} placeholder="Paste the syllabus points or your notes for these chapters. The AI uses only what you give it." />
        </label>
        <div className="t-grid">
          <label className="field"><span>Written questions</span><input type="number" min={0} max={30} value={req.written} onChange={set('written')} /></label>
          <label className="field"><span>Multiple-choice questions</span><input type="number" min={0} max={30} value={req.mcq} onChange={set('mcq')} /></label>
          <label className="field"><span>Total marks</span><input type="number" min={1} max={200} value={req.totalMarks} onChange={set('totalMarks')} /></label>
          <label className="field"><span>Time (minutes, before extra time)</span><input type="number" min={0} max={600} value={minutes} onChange={(e) => setMinutes(e.target.value)} /></label>
        </div>
        <div className="t-row">
          <button className="btn primary big" disabled={!!busy || ai === false || (!req.chapters && !req.syllabus)}>
            {busy === 'ai' ? 'Drafting… (up to a minute)' : 'Draft the paper with AI'}
          </button>
          <button type="button" className="btn quiet" onClick={() => { setReq({ ...DEMO_REQUEST }); setMinutes(30); const c8 = classes.find((c) => c.name === 'Class 8'); if (c8) setClassId(c8.id); }}>
            Fill in the demo request
          </button>
        </div>
        {ai === false && <p className="t-warn-line">AI drafting is off: no AI key is set on the server. Upload or type the paper instead.</p>}
      </form>
      <p role="alert" className="t-error">{msg}</p>

      <h2>Or bring your own paper</h2>
      <div className="t-row">
        <label className="btn">
          {busy === 'pdf' ? 'Reading…' : 'Upload a PDF or text file'}
          <input type="file" accept=".pdf,.txt,application/pdf,text/plain" className="sr-only" onChange={(e) => upload(e.target.files?.[0])} />
        </label>
        <button type="button" className="btn" onClick={() => create({ title: `${req.subject || 'New'} test`, source: 'typed', questions: [], warnings: [] }).catch((e) => setMsg(e.message))}>
          Type the questions myself
        </button>
      </div>
    </section>
    </>
  );
}

// ───────────────────────────── review, edit, approve, publish ─────────────────────────────

const blankQuestion = () => ({ type: 'text', text: '', marks: 2, chapter: '', concept: '', options: [], answer_index: -1, rubric: [{ point: '', marks: 2 }], model_answer: '' });

function TestPage({ store, id, say, reload }) {
  const [t, setT] = useState(null);
  const [classes, setClasses] = useState([]);
  const [dirty, setDirty] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  useEffect(() => {
    Promise.all([store.getTest(id), store.listClasses()]).then(([test, cs]) => {
      setT(test || false);
      setClasses(cs);
    }).catch((e) => say(e.message));
  }, [store, id, say]);
  const check = useMemo(() => (t ? validatePaper({ questions: t.questions }, { totalMarks: t.total_marks }) : null), [t]);
  // Spoken "publish this test" / "unpublish" arrive from the Voice button as an event.
  const voiceAct = useRef(null);
  useEffect(() => {
    const on = (e) => voiceAct.current?.(e.detail);
    window.addEventListener('awaaz:teacher', on);
    return () => window.removeEventListener('awaaz:teacher', on);
  }, []);

  if (t === null) return <p className="muted">Loading…</p>;
  if (!t) return <p>Test not found. <a href="/teacher/tests">Back</a></p>;
  const published = t.status === 'published';
  const edit = (patch) => {
    setT({ ...t, ...patch });
    setDirty(true);
  };
  const editQ = (k, patch) => edit({ questions: t.questions.map((q, i) => (i === k ? { ...q, ...patch } : q)) });
  const total = t.questions.reduce((a, q) => a + (Number(q.marks) || 0), 0);

  const save = async () => {
    const saved = await store.saveTest({ ...t, warnings: check.warnings, total_marks: Number(t.total_marks) || total });
    setT(saved);
    setDirty(false);
    return saved;
  };
  const run = async (what, fn) => {
    setBusy(what);
    setMsg('');
    try {
      await fn();
    } catch (e) {
      setMsg(e.message);
    } finally {
      setBusy('');
    }
  };

  const publish = () => run('publish', async () => {
    const visual = check.warnings.filter((w) => w.kind === 'visual').length;
    const others = check.warnings.length - visual;
    if (visual && !window.confirm(`${visual} ${visual === 1 ? 'question may need' : 'questions may need'} eyes to answer. Publish anyway?`)) return;
    if (!visual && others && !window.confirm(`There ${others === 1 ? 'is 1 thing' : `are ${others} things`} to check. Publish anyway?`)) return;
    const saved = await save();
    const code = await store.publishTest(saved.id);
    setT(await store.getTest(saved.id));
    say(`Published. Test code ${code}.`);
    reload?.();
  });
  const unpublish = () => run('unpublish', async () => {
    await store.unpublishTest(t.id);
    setT(await store.getTest(t.id));
    say('Unpublished. The code stays the same when you publish again.');
    reload?.();
  });
  voiceAct.current = (what) => {
    if (what === 'publish' && !published && t.questions.length) publish();
    if (what === 'unpublish' && published) unpublish();
  };

  return (
    <>
    <a className="ui-back" href="/teacher/tests">← All tests</a>
    <section className="ui-sheet t-card" aria-labelledby="test-h">
      <div className="t-head">
        <PageHead eyebrow={t.source === 'ai' ? 'AI draft' : t.source === 'pdf' ? 'From a PDF' : 'Typed'} title={<span id="test-h">{t.title || 'Untitled test'}</span>} />
        <span className={`ui-pill ${published ? 'good' : 'warn'}`}>{published ? 'Published' : 'Draft'}</span>
      </div>
      <p className="muted">
        {t.source === 'ai' ? 'Drafted by AI. Check every question: edit it, or remove it.' : t.source === 'pdf' ? 'Read from an uploaded paper. Add marking points and correct options.' : 'Typed by you.'}
        {' '}Nothing reaches students until you publish.
      </p>

      {published && (
        <div className="t-code" role="group" aria-label="Test code">
          <span>Test code</span>
          <strong>{t.code.replace(/(\d{3})(\d{3})/, '$1 $2')}</strong>
          <span className="muted">Students say this code to join. Unpublish to change the questions.</span>
          <label className="t-practice">
            <input
              type="checkbox"
              checked={!!t.practice}
              disabled={busy === 'practice'}
              onChange={(e) => {
                const on = e.target.checked;
                if (on && !window.confirm('Let students practise with this paper using the same code? Turn this on after the test is over, or for a practice paper. Answers and marking points stay hidden.')) return;
                run('practice', async () => {
                  setT(await store.saveTest({ id: t.id, practice: on }));
                  say(on ? 'Students can now practise with this paper in Practice, using its code.' : 'Practice with this paper is off.');
                });
              }}
            />
            <span>Open for practice: students can use this code in Practice (nothing is marked)</span>
          </label>
        </div>
      )}

      <fieldset className="t-meta" disabled={published}>
        <legend className="sr-only">Test details</legend>
        <div className="t-grid">
          <label className="field"><span>Title</span><input value={t.title} onChange={(e) => edit({ title: e.target.value })} /></label>
          <label className="field"><span>Class</span>
            <select value={t.class_id || ''} onChange={(e) => edit({ class_id: e.target.value || null })}>
              <option value="">No class</option>
              {classes.map((c) => <option key={c.id} value={c.id}>{className(c)}</option>)}
            </select>
          </label>
          <label className="field"><span>Subject</span><input value={t.subject} onChange={(e) => edit({ subject: e.target.value })} /></label>
          <label className="field"><span>Time (minutes)</span><input type="number" min={0} max={600} value={t.duration_min} onChange={(e) => edit({ duration_min: Number(e.target.value) })} /></label>
          <label className="field"><span>Total marks</span><input type="number" min={0} max={200} value={t.total_marks} onChange={(e) => edit({ total_marks: Number(e.target.value) })} /></label>
          <label className="field inline"><input type="checkbox" checked={t.extra_time !== false} onChange={(e) => edit({ extra_time: e.target.checked })} /><span>Add compensatory time (20 min per hour)</span></label>
        </div>
      </fieldset>

      {check.warnings.length > 0 && (
        <div className="t-warnbox" role="region" aria-label="Things to check">
          <h2>Check before publishing ({check.warnings.length})</h2>
          <ul>{check.warnings.map((w, i) => <li key={i} className={w.kind === 'visual' ? 'is-visual' : ''}>{w.message}</li>)}</ul>
        </div>
      )}

      <h2>Questions <span className="muted">({t.questions.length}, {total} marks)</span></h2>
      <ol className="t-questions">
        {t.questions.map((q, k) => (
          <li key={k} className={`t-q ${check.warnings.some((w) => w.q === k && w.kind === 'visual') ? 'is-visual' : ''}`}>
            <fieldset disabled={published}>
              <legend>Question {k + 1}{q.concept ? ` · ${q.concept}` : ''}</legend>
              <div className="t-grid">
                <label className="field"><span>Type</span>
                  <select value={q.type} onChange={(e) => editQ(k, e.target.value === 'mcq' ? { type: 'mcq', options: q.options.length ? q.options : ['', '', '', ''], answer_index: q.answer_index } : { type: 'text', options: [], answer_index: -1 })}>
                    <option value="text">Written answer</option>
                    <option value="mcq">Multiple choice</option>
                  </select>
                </label>
                <label className="field"><span>Marks</span><input type="number" min={0} step={0.5} value={q.marks} onChange={(e) => editQ(k, { marks: Number(e.target.value) })} /></label>
                <label className="field"><span>Chapter</span><input value={q.chapter} onChange={(e) => editQ(k, { chapter: e.target.value })} /></label>
                <label className="field"><span>Concept tested</span><input value={q.concept} onChange={(e) => editQ(k, { concept: e.target.value })} /></label>
              </div>
              <label className="field"><span>Question (read aloud to the student)</span><textarea rows={2} value={q.text} onChange={(e) => editQ(k, { text: e.target.value })} /></label>
              {q.type === 'mcq' && (
                <div className="t-options" role="group" aria-label={`Options for question ${k + 1}`}>
                  {q.options.map((o, j) => (
                    <div key={j} className="t-option">
                      <label className="t-correct">
                        <input type="radio" name={`ans-${k}`} checked={q.answer_index === j} onChange={() => editQ(k, { answer_index: j })} />
                        <span className="sr-only">Option {OPTION_LETTERS[j]} is correct</span>
                      </label>
                      <label className="field grow"><span>Option {OPTION_LETTERS[j]}</span>
                        <input value={o} onChange={(e) => editQ(k, { options: q.options.map((x, i) => (i === j ? e.target.value : x)) })} />
                      </label>
                    </div>
                  ))}
                  <p className="muted">Choose the round button next to the correct option.</p>
                </div>
              )}
              <div className="t-rubric">
                <p className="t-label">Marking points (used to suggest marks; you decide)</p>
                {q.rubric.map((r, j) => (
                  <div key={j} className="t-row">
                    <label className="field grow"><span className="sr-only">Point {j + 1}</span>
                      <input value={r.point} placeholder="What a good answer says" onChange={(e) => editQ(k, { rubric: q.rubric.map((x, i) => (i === j ? { ...x, point: e.target.value } : x)) })} />
                    </label>
                    <label className="field"><span className="sr-only">Marks for point {j + 1}</span>
                      <input type="number" min={0} step={0.5} value={r.marks} size={4} onChange={(e) => editQ(k, { rubric: q.rubric.map((x, i) => (i === j ? { ...x, marks: Number(e.target.value) } : x)) })} />
                    </label>
                    <button type="button" className="btn quiet" aria-label={`Remove point ${j + 1}`} onClick={() => editQ(k, { rubric: q.rubric.filter((_, i) => i !== j) })}>Remove</button>
                  </div>
                ))}
                <button type="button" className="btn quiet" onClick={() => editQ(k, { rubric: [...q.rubric, { point: '', marks: 1 }] })}>Add a marking point</button>
              </div>
              {q.type === 'text' && (
                <label className="field"><span>Model answer (for you; never shown to students)</span><textarea rows={2} value={q.model_answer} onChange={(e) => editQ(k, { model_answer: e.target.value })} /></label>
              )}
              <button type="button" className="btn danger" onClick={() => edit({ questions: t.questions.filter((_, i) => i !== k) })}>Remove question {k + 1}</button>
            </fieldset>
          </li>
        ))}
      </ol>
      {!published && <button type="button" className="btn" onClick={() => edit({ questions: [...t.questions, blankQuestion()] })}>Add a question</button>}

      {!published && t.source === 'ai' && t.request && (
        <div className="t-redo">
          <h2>Not right? Ask for a new draft</h2>
          <label className="field"><span>What should change? (optional)</span><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Easier questions; more on chlorophyll" /></label>
          <button
            type="button"
            className="btn"
            disabled={!!busy}
            onClick={() => run('redo', async () => {
              if (!window.confirm('Replace all questions with a new AI draft? Your edits will be lost.')) return;
              const r = await fetch('/api/paper', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ input: { ...t.request, note } }) });
              const d = await r.json();
              if (!r.ok || d.error) throw new Error(d.error || `The AI service answered ${r.status}.`);
              const saved = await store.saveTest({ ...t, title: d.title || t.title, questions: d.questions, warnings: d.warnings });
              setT(saved);
              setDirty(false);
              say(`New draft: ${d.questions.length} questions.`);
            })}
          >
            {busy === 'redo' ? 'Drafting…' : 'Ask for a new draft'}
          </button>
        </div>
      )}

      <div className="t-actions">
        {!published ? (
          <>
            <button type="button" className="btn" disabled={!dirty || !!busy} onClick={() => run('save', async () => { await save(); say('Draft saved.'); })}>Save draft</button>
            <button
              type="button"
              className="btn primary big"
              disabled={!t.questions.length || !!busy}
              onClick={publish}
            >
              Approve and publish
            </button>
          </>
        ) : (
          <button type="button" className="btn" onClick={unpublish}>
            Unpublish to edit
          </button>
        )}
        <button
          type="button"
          className="btn danger"
          onClick={() => run('delete', async () => {
            if (!window.confirm('Delete this test?')) return;
            await store.deleteTest(t.id);
            say('Test deleted.');
            reload?.();
            go('/tests');
          })}
        >
          Delete test
        </button>
      </div>
      <p role="alert" className="t-error">{msg}</p>
    </section>
    </>
  );
}
