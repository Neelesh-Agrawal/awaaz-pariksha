// The website (/): what Awaaz Pariksha is, who it is for, how it works, why it can be trusted,
// and how a school starts. Every number has a public source; every feature named here is built.
import React, { useEffect, useRef, useState } from 'react';
import { BrandMark } from '../ui/Shell.jsx';
import { enterDemo } from '../lib/demoMode.js';
import { requestPilot } from '../lib/pilot.js';
import { toast } from '../ui/feedback.jsx';
import './landing.css';

const reduceMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const P = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' };
const ICONS = {
  ear: <path {...P} d="M7 9a5 5 0 0 1 10 0c0 3-3 4-3 7a3 3 0 0 1-5.5 1.6M10 9.5a2 2 0 0 1 4 0" />,
  mic: <><rect {...P} x="9" y="3.5" width="6" height="11" rx="3" /><path {...P} d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5" /></>,
  pen: <path {...P} d="M4 20l4-1 11-11-3-3L5 16zM14 6l3 3" />,
  seal: <><path {...P} d="M12 3l7 3v5.5c0 4.2-3 7.5-7 9.5-4-2-7-5.3-7-9.5V6z" /><path {...P} d="M9 12l2 2 4-4" /></>,
  doc: <><path {...P} d="M6 3.5h8l4 4V20a.5.5 0 0 1-.5.5h-11A.5.5 0 0 1 6 20z" /><path {...P} d="M13.5 3.5V8h4.5M9 12.5h6M9 16h4" /></>,
  spark: <path {...P} d="M12 3.5l1.8 5 5 1.8-5 1.8-1.8 5-1.8-5-5-1.8 5-1.8z" />,
  chart: <><path {...P} d="M4 20h16" /><rect {...P} x="5.5" y="11" width="3" height="6" rx=".8" /><rect {...P} x="10.5" y="7" width="3" height="10" rx=".8" /><rect {...P} x="15.5" y="4" width="3" height="13" rx=".8" /></>,
  globe: <><circle {...P} cx="12" cy="12" r="8.5" /><path {...P} d="M3.5 12h17M12 3.5c2.4 2.6 3.6 5.4 3.6 8.5s-1.2 5.9-3.6 8.5c-2.4-2.6-3.6-5.4-3.6-8.5S9.6 6.1 12 3.5z" /></>,
  users: <><circle {...P} cx="9" cy="8" r="3.2" /><path {...P} d="M3.5 19c.6-3 2.8-4.6 5.5-4.6s4.9 1.6 5.5 4.6M15.5 5.2a3 3 0 0 1 0 5.6M17.5 14.6c1.6.6 2.7 2 3 4.4" /></>,
  lock: <><rect {...P} x="5" y="10.5" width="14" height="10" rx="2" /><path {...P} d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /></>,
  link: <path {...P} d="M10 14a4 4 0 0 0 5.6 0l3-3a4 4 0 0 0-5.6-5.6l-1 1M14 10a4 4 0 0 0-5.6 0l-3 3a4 4 0 0 0 5.6 5.6l1-1" />,
  trash: <path {...P} d="M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13" />,
  check: <path {...P} d="M5 12.5l4.5 4.5L19 7.5" />,
  x: <path {...P} d="M6 6l12 12M18 6L6 18" />,
  arrow: <path {...P} d="M5 12h14M13 6l6 6-6 6" />,
  key: <><circle {...P} cx="8" cy="15" r="3.5" /><path {...P} d="M10.5 12.5L19 4M16 7l2 2M14 9l2 2" /></>,
  school: <><path {...P} d="M3 9l9-4.5L21 9l-9 4.5z" /><path {...P} d="M7 11v4.5c1.5 1.4 3 2 5 2s3.5-.6 5-2V11M21 9v5" /></>,
  heart: <path {...P} d="M12 19.5s-7.5-4.4-7.5-10A4.2 4.2 0 0 1 12 7a4.2 4.2 0 0 1 7.5 2.5c0 5.6-7.5 10-7.5 10z" />,
  eye: <><path {...P} d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle {...P} cx="12" cy="12" r="3" /></>,
  menu: <path {...P} d="M4 7h16M4 12h16M4 17h16" />,
  plus: <path {...P} d="M12 5v14M5 12h14" />,
};
function Icon({ name, size = 22 }) {
  return <svg className="w-ico" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">{ICONS[name]}</svg>;
}

/** Sections rise into place as they scroll into view; counters count up. Instant for reduced motion. */
function useReveal() {
  useEffect(() => {
    let els = [...document.querySelectorAll('.w-reveal')];
    if (reduceMotion()) {
      els.forEach((e) => e.classList.add('is-in'));
      return undefined;
    }
    // Anything whose top has come into view, or that was jumped past (a link to #faq), is shown.
    let raf = 0;
    const check = () => {
      raf = 0;
      const line = window.innerHeight * 0.92;
      els = els.filter((e) => {
        if (e.getBoundingClientRect().top < line) {
          e.classList.add('is-in');
          return false;
        }
        return true;
      });
      if (!els.length) window.removeEventListener('scroll', onScroll);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(check);
    };
    check();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    // Never leave anything hidden for long, even if scroll events are missed.
    const safety = setTimeout(() => document.querySelectorAll('.w-reveal').forEach((e) => e.getBoundingClientRect().top < window.innerHeight && e.classList.add('is-in')), 2500);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      cancelAnimationFrame(raf);
      clearTimeout(safety);
    };
  }, []);
}

function CountUp({ to, decimals = 0, suffix = '' }) {
  const [v, setV] = useState(reduceMotion() ? to : 0);
  const ref = useRef(null);
  useEffect(() => {
    if (reduceMotion()) return undefined;
    let raf = 0;
    let started = false;
    const run = () => {
      if (started) return;
      started = true;
      window.removeEventListener('scroll', look);
      const t0 = performance.now();
      const tick = (t) => {
        const k = Math.min(1, (t - t0) / 1400);
        setV(to * (1 - (1 - k) ** 3));
        if (k < 1) raf = requestAnimationFrame(tick);
        else setV(to);
      };
      raf = requestAnimationFrame(tick);
      // Background tabs pause animation frames: never leave a wrong number on screen.
      setTimeout(() => setV(to), 1600);
    };
    function look() {
      const r = ref.current?.getBoundingClientRect();
      if (r && r.top < window.innerHeight * 0.9) run();
    }
    look();
    window.addEventListener('scroll', look, { passive: true });
    return () => {
      window.removeEventListener('scroll', look);
      cancelAnimationFrame(raf);
    };
  }, [to]);
  return <span ref={ref}>{v.toFixed(decimals)}{suffix}</span>;
}

// ───────────────────────────── the hero's product picture ─────────────────────────────

const ANSWER = ['Plants', 'make', 'their', 'own', 'food', 'using', 'sunlight,', 'water', 'and'];
/** The exam screen in miniature: the question is read, the answer is spoken word by word, one word
 *  is fixed by voice, the answer is read back, then sealed. Loops. Static for reduced motion. */
function HeroDevice() {
  const still = reduceMotion();
  const [k, setK] = useState(still ? 20 : 0);
  useEffect(() => {
    if (still) return undefined;
    const t = setInterval(() => setK((x) => (x >= 26 ? 0 : x + 1)), 430);
    return () => clearInterval(t);
  }, [still]);
  // 0-2 hearing · 3-11 words · 12 "carbon dioxide" · 13-15 fixing · 16-18 read back · 19+ sealed
  const state = k < 3 ? 'speaking' : k < 13 ? 'recording' : k < 16 ? 'editing' : k < 19 ? 'listening' : 'sealed';
  const words = ANSWER.slice(0, Math.max(0, Math.min(k - 2, ANSWER.length)));
  const label = { speaking: 'Reading the question', recording: 'Recording your answer', editing: 'Fixing a word', listening: 'Reading it back', sealed: 'Sealed' }[state];
  return (
    <figure className="w-device" aria-label="The exam screen: the student hears Question 1, speaks the answer, changes one word by voice, hears it read back, and the answer is sealed.">
      <div className="w-dev-bar" aria-hidden="true">
        <span className="w-dev-dots"><i /><i /><i /></span>
        <span className="w-dev-url">awaaz-pariksha.vercel.app/exam</span>
      </div>
      <div className="w-dev-body" aria-hidden="true">
        <div className="w-dev-top">
          <span className="w-dev-q">Question 1 of 8</span>
          <span className="w-dev-time">28:41 left</span>
        </div>
        <p className="w-dev-question">What is photosynthesis?</p>
        <div className={`w-dev-state is-${state}`}>
          <span className="w-dev-orb"><span /><span /><span /><span /><span /></span>
          <span>{label}</span>
        </div>
        <div className="w-dev-sheet">
          <p>
            {words.join(' ')}
            {k >= 12 && k < 15 && <> <span className={`w-old${k >= 13 ? ' is-struck' : ''}`}>carbon dioxide</span></>}
            {k >= 14 && <> <span className="w-new">CO2</span>, and give out oxygen.</>}
            {state !== 'sealed' && k >= 3 && <span className="w-caret" />}
          </p>
        </div>
        <div className="w-dev-foot">
          {state === 'editing' && <span className="w-said">“Awaaz, change carbon dioxide to CO2”</span>}
          {state === 'listening' && <span className="w-said">“Awaaz, read my answer”</span>}
          {state === 'sealed' && <span className="w-sealed"><Icon name="seal" size={16} /> Sealed · 18BE 706C</span>}
          {(state === 'speaking' || state === 'recording') && <span className="w-hint">Tap or say “Awaaz” to give an instruction</span>}
        </div>
      </div>
    </figure>
  );
}

// ───────────────────────────── how it works: four moments ─────────────────────────────

const STEPS = [
  { id: 'hear', icon: 'ear', title: 'Hear', head: 'She hears every question', body: 'Read aloud in English, हिंदी, தமிழ், മലയാളം, తెలుగు or ಕನ್ನಡ. One tap or key press is all it takes to start; after that, everything is spoken.' },
  { id: 'speak', icon: 'mic', title: 'Speak', head: 'She answers in her own words', body: 'Every word is written exactly as she says it. Pauses to think are fine. Sound-alike words can be spelled: “their, T H E R E”.' },
  { id: 'fix', icon: 'pen', title: 'Check and fix', head: 'She checks and fixes by voice', body: '“Read my answer.” “Change water to oxygen.” “Delete sentence 2.” “Undo.” She hears it back as often as she likes.' },
  { id: 'seal', icon: 'seal', title: 'Seal', head: 'Her answers are sealed', body: 'On submit, the answers go to her teacher with a signed receipt. Every save is chained to the one before, so any later change would show.' },
];
function StepPicture({ id }) {
  if (id === 'hear') {
    return (
      <div className="w-pic w-pic-hear">
        <div className="w-rings" aria-hidden="true"><i /><i /><i /></div>
        <div className="w-pic-card"><span className="w-pic-k">Question 3 · 4 marks</span><p>Why do leaves look green?</p></div>
        <div className="w-langs-mini">{['English', 'हिंदी', 'தமிழ்', 'മലയാളം', 'తెలుగు', 'ಕನ್ನಡ'].map((l) => <span key={l}>{l}</span>)}</div>
      </div>
    );
  }
  if (id === 'speak') {
    return (
      <div className="w-pic w-pic-speak">
        <div className="w-wave" aria-hidden="true">{Array.from({ length: 36 }).map((_, i) => <span key={i} style={{ '--i': i }} />)}</div>
        <div className="w-pic-card is-ruled"><span className="w-pic-k">Her answer, word for word</span><p>Leaves have chlorophyll, which takes in red and blue light and reflects the green light back<span className="w-caret" /></p></div>
      </div>
    );
  }
  if (id === 'fix') {
    return (
      <div className="w-pic w-pic-fix">
        <div className="w-bubble is-her">“Awaaz, change water to oxygen”</div>
        <div className="w-pic-card is-ruled"><span className="w-pic-k">Sentence 2</span><p>The plant gives out <s>water</s> <ins>oxygen</ins> as a by-product.</p></div>
        <div className="w-bubble is-app">Changed. “The plant gives out oxygen as a by-product.”</div>
      </div>
    );
  }
  return (
    <div className="w-pic w-pic-seal">
      <div className="w-receipt">
        <p className="w-pic-k">Submission receipt</p>
        <p className="w-receipt-code">18BE 706C</p>
        <ul>
          <li><Icon name="check" size={16} /> 8 answers, as spoken</li>
          <li><Icon name="check" size={16} /> 41 saves, each chained to the last</li>
          <li><Icon name="check" size={16} /> Signed by the school server</li>
        </ul>
      </div>
      <div className="w-chain" aria-hidden="true">{['a91f', '3c07', 'e5b2', '18be'].map((h) => <span key={h}>{h}…</span>)}</div>
    </div>
  );
}
function HowItWorks() {
  const [at, setAt] = useState(0);
  const [auto, setAuto] = useState(!reduceMotion());
  useEffect(() => {
    if (!auto) return undefined;
    const t = setInterval(() => setAt((a) => (a + 1) % STEPS.length), 5200);
    return () => clearInterval(t);
  }, [auto]);
  const s = STEPS[at];
  return (
    <div className="w-how">
      <div className="w-how-tabs" role="tablist" aria-label="Steps of a test">
        {STEPS.map((x, i) => (
          <button
            key={x.id} type="button" role="tab" id={`how-${x.id}`} aria-selected={i === at} aria-controls="how-panel"
            className={i === at ? 'is-on' : ''} onClick={() => { setAt(i); setAuto(false); }}
          >
            <span className="w-how-n">{String(i + 1).padStart(2, '0')}</span>
            <span className="w-how-t"><Icon name={x.icon} size={20} /> {x.title}</span>
            {i === at && auto && <span className="w-how-prog" aria-hidden="true" key={`p${at}`} />}
          </button>
        ))}
      </div>
      <div className="w-how-panel" id="how-panel" role="tabpanel" aria-labelledby={`how-${s.id}`}>
        <div className="w-how-text" key={`t${s.id}`}>
          <h3>{s.head}</h3>
          <p>{s.body}</p>
        </div>
        <div className="w-how-pic" key={`p${s.id}`}><StepPicture id={s.id} /></div>
      </div>
    </div>
  );
}

// ───────────────────────────── roles ─────────────────────────────

const ROLES = [
  { id: 'student', icon: 'mic', label: 'Students', head: 'Write the test yourself. No scribe.', points: ['Join with a 6-digit code and your name, by voice or keyboard', 'Hear questions, answer, check and fix, all by speaking', 'Practise any time with no marks and no timer', 'Hear your marks and your teacher’s feedback in My results'], href: '/student', cta: 'Open the student app' },
  { id: 'teacher', icon: 'doc', label: 'Teachers', head: 'A paper in minutes. Every mark yours.', points: ['Draft a paper from your chapters with AI, upload a PDF, or type it', 'Translated into five Indian languages when you publish', 'AI suggests marks and quotes the student’s own words as proof', 'Accept or change every mark, then publish results'], demo: true, cta: 'Try the teacher demo' },
  { id: 'exam', icon: 'eye', label: 'Invigilators', head: 'See what the student is doing, from across the room.', points: ['Big state colours: listening, recording, editing, thinking', 'Extra time added by the rules: 20 minutes per hour', 'A student who changes device needs the teacher to allow it', 'Every answer sealed on submit, with a receipt'], href: '/practice', cta: 'See the exam screen' },
  { id: 'parent', icon: 'heart', label: 'Parents', head: 'Practise at home, together.', points: ['A built-in practice paper that teaches the voice commands', 'Works in Google Chrome on a laptop; a headset helps', 'Results are read aloud, with what to work on next', 'A receipt that proves exactly what was submitted'], href: '/student/practice', cta: 'Start a practice paper' },
  { id: 'school', icon: 'school', label: 'Schools and NGOs', head: 'One platform for every class.', points: ['Classes from a pasted list, a CSV or a PDF', 'Analytics: what to teach again, who needs help', 'Recordings deleted after 30 days; the answer log is kept', 'Runs in the browser: nothing to install'], pilot: true, cta: 'Request a free pilot' },
];
function Roles({ onDemo, onPilot, busy }) {
  const [at, setAt] = useState(0);
  const r = ROLES[at];
  return (
    <div className="w-roles">
      <div className="w-roles-tabs" role="tablist" aria-label="Who it is for">
        {ROLES.map((x, i) => (
          <button key={x.id} type="button" role="tab" id={`role-${x.id}`} aria-selected={i === at} aria-controls="role-panel" className={i === at ? 'is-on' : ''} onClick={() => setAt(i)}>
            <Icon name={x.icon} size={18} /> {x.label}
          </button>
        ))}
      </div>
      <div className="w-roles-panel" id="role-panel" role="tabpanel" aria-labelledby={`role-${r.id}`} key={r.id}>
        <div>
          <h3>{r.head}</h3>
          {r.demo ? <button type="button" className="w-btn" disabled={busy} onClick={onDemo}>{r.cta} <Icon name="arrow" size={18} /></button>
            : r.pilot ? <button type="button" className="w-btn" onClick={onPilot}>{r.cta} <Icon name="arrow" size={18} /></button>
              : <a className="w-btn" href={r.href}>{r.cta} <Icon name="arrow" size={18} /></a>}
        </div>
        <ul>{r.points.map((p) => <li key={p}><span className="w-tick"><Icon name="check" size={16} /></span>{p}</li>)}</ul>
      </div>
    </div>
  );
}

// ───────────────────────────── FAQ ─────────────────────────────

const FAQ = [
  ['Does the AI change what the student says?', 'No. The answer is kept exactly as spoken. The AI is only used to understand instructions it was not sure about, and to suggest marks that the teacher then checks. It never rewrites an answer.'],
  ['Can it be used for board exams?', 'Not today. Awaaz Pariksha is for school tests, unit tests and practice. Board exams have their own rules for scribes and devices.'],
  ['What does a student need?', 'Google Chrome on a laptop or desktop, a microphone, and ideally a headset with a microphone. In a noisy room, a headset makes a big difference.'],
  ['Which languages work?', 'Questions are read and answers can be given in English, Hindi, Tamil, Malayalam, Telugu and Kannada. When a teacher publishes a paper, it is translated into the other five; the teacher can check each one.'],
  ['Who decides the marks?', 'The teacher, always. The AI suggests a mark for each point and must quote the words in the answer that earn it. Quotes that are not in the answer are rejected by the code. Nothing reaches the student until the teacher publishes.'],
  ['What happens to the voice recordings?', 'They are kept so the teacher can listen before marking, and deleted after 30 days. The log of answers, with its hashes, is kept so the record stays checkable.'],
  ['What does it cost?', 'Pilots are free. We set up your classes, run a practice test with your students, and measure the time it saves.'],
];
function Faq() {
  const [open, setOpen] = useState(0);
  return (
    <div className="w-faq">
      {FAQ.map(([q, a], i) => (
        <div key={q} className={`w-faq-item${open === i ? ' is-open' : ''}`}>
          <h3>
            <button type="button" aria-expanded={open === i} aria-controls={`faq-a-${i}`} id={`faq-q-${i}`} onClick={() => setOpen(open === i ? -1 : i)}>
              <span>{q}</span><span className="w-faq-plus" aria-hidden="true"><Icon name="plus" size={18} /></span>
            </button>
          </h3>
          <div className="w-faq-a" id={`faq-a-${i}`} role="region" aria-labelledby={`faq-q-${i}`} hidden={open !== i}><p>{a}</p></div>
        </div>
      ))}
    </div>
  );
}

// ───────────────────────────── the page ─────────────────────────────

const NAV = [['#how', 'How it works'], ['#who', 'Who it’s for'], ['#teachers', 'For teachers'], ['#trust', 'Trust'], ['#faq', 'FAQ']];

export default function Landing() {
  useReveal();
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [ask, setAsk] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [menu, setMenu] = useState(false);
  useEffect(() => {
    document.title = 'Awaaz Pariksha · Exams in your own voice';
    // The speaking-dots loader (index.html): keep it up long enough to be seen, then lift it.
    const boot = document.getElementById('boot');
    const on = document.documentElement.classList.contains('boot-on');
    const wait = on ? Math.max(0, (window.__bootSeen ? 900 : 1500) - (Date.now() - (window.__bootAt || Date.now()))) : 0;
    const t = setTimeout(() => {
      if (boot) boot.classList.add('is-gone');
      try {
        sessionStorage.setItem('awaazBoot', '1');
      } catch {
        /* ignore */
      }
      setReady(true);
    }, wait);
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      clearTimeout(t);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);
  // The cursor lights up the feature card under it (a CSS variable; nothing for touch or reduced motion).
  const spot = (e) => {
    const card = e.target.closest?.('.w-feat');
    if (!card) return;
    const r = card.getBoundingClientRect();
    card.style.setProperty('--mx', `${e.clientX - r.left}px`);
    card.style.setProperty('--my', `${e.clientY - r.top}px`);
  };
  const openDemo = async (to = '/teacher') => {
    setBusy(true);
    try {
      await enterDemo();
      window.location.assign(to);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={`w${ready ? ' is-ready' : ''}`} onMouseMove={spot}>
      <a className="w-skip" href="#main">Skip to content</a>

      {/* ── navigation ── */}
      <header className={`w-nav${scrolled ? ' is-scrolled' : ''}${menu ? ' is-open' : ''}`}>
        <div className="w-nav-in">
          <a className="w-brand" href="/" aria-label="Awaaz Pariksha, home">
            <BrandMark size={32} />
            <span>Awaaz Pariksha</span>
          </a>
          <nav className="w-links" aria-label="On this page">
            <ul>{NAV.map(([h, l]) => <li key={h}><a href={h} onClick={() => setMenu(false)}>{l}</a></li>)}</ul>
          </nav>
          <div className="w-nav-r">
            <a className="w-nav-link" href="/student">Student app</a>
            <a className="w-nav-link" href="/teacher">Teacher sign in</a>
            <button type="button" className="w-btn sm" onClick={() => setAsk(true)}>Book a free pilot</button>
            <button type="button" className="w-menu" aria-expanded={menu} aria-controls="w-mobile" aria-label={menu ? 'Close menu' : 'Open menu'} onClick={() => setMenu((m) => !m)}>
              <Icon name={menu ? 'x' : 'menu'} />
            </button>
          </div>
        </div>
        <div className="w-mobile" id="w-mobile" hidden={!menu}>
          <ul>
            {NAV.map(([h, l]) => <li key={h}><a href={h} onClick={() => setMenu(false)}>{l}</a></li>)}
            <li><a href="/student">Student app</a></li>
            <li><a href="/teacher">Teacher sign in</a></li>
            <li><button type="button" className="w-btn" onClick={() => { setMenu(false); setAsk(true); }}>Book a free pilot</button></li>
          </ul>
        </div>
      </header>

      <main id="main">
        {/* ── hero ── */}
        <section className="w-hero" aria-labelledby="w-h1">
          <div className="w-aurora" aria-hidden="true"><i /><i /><i /></div>
          <div className="w-grid-bg" aria-hidden="true" />
          <div className="w-hero-in">
            <div className="w-hero-text">
              <p className="w-pill"><span className="w-pill-dot" aria-hidden="true" /> For blind and low-vision students · six Indian languages</p>
              <h1 id="w-h1">Exams in <em>your own voice.</em></h1>
              <p className="w-lead">
                A blind student hears every question, answers by speaking, checks every word and submits, with no scribe.
                Teachers set the paper in minutes, AI suggests marks with proof, and the teacher decides every mark.
              </p>
              <div className="w-cta">
                <button type="button" className="w-btn lg" disabled={busy} onClick={() => openDemo('/teacher')}>Try the teacher demo <Icon name="arrow" size={18} /></button>
                <a className="w-btn lg ghost" href="/student">Try it as a student</a>
              </div>
              <ul className="w-hero-facts">
                <li><Icon name="check" size={16} /> No account for the demo</li>
                <li><Icon name="check" size={16} /> Runs in Google Chrome</li>
                <li><Icon name="check" size={16} /> Free school pilots</li>
              </ul>
            </div>
            <div className="w-hero-pic">
              <HeroDevice />
              <span className="w-float f1" aria-hidden="true"><Icon name="mic" size={16} /> “Read my answer”</span>
              <span className="w-float f2" aria-hidden="true" lang="hi">हिंदी में भी</span>
              <span className="w-float f3" aria-hidden="true"><Icon name="seal" size={16} /> Signed receipt</span>
            </div>
          </div>
          <div className="w-marquee" aria-label="Languages: English, Hindi, Tamil, Malayalam, Telugu, Kannada">
            <div className="w-marquee-track" aria-hidden="true">
              {[0, 1].map((k) => (
                <span key={k}>
                  {['Exams in your own voice', 'आपकी अपनी आवाज़ में परीक्षा', 'உங்கள் சொந்தக் குரலில் தேர்வு', 'നിങ്ങളുടെ സ്വന്തം ശബ്ദത്തിൽ പരീക്ഷ', 'మీ సొంత గొంతుతో పరీక్ష', 'ನಿಮ್ಮದೇ ಧ್ವನಿಯಲ್ಲಿ ಪರೀಕ್ಷೆ'].map((t) => <b key={t}>{t}<i /></b>)}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* ── the problem, with verified numbers ── */}
        <section className="w-sec w-problem" aria-labelledby="w-prob">
          <div className="w-in">
            <div className="w-sec-head w-reveal">
              <p className="w-kicker">The problem</p>
              <h2 id="w-prob">Today, a blind student’s exam depends on a stranger’s pen.</h2>
              <p>A scribe has to be found, and often paid. They write what they hear. The student cannot check the page, and no one can prove who wrote what.</p>
            </div>
            <dl className="w-stats">
              <div className="w-stat w-reveal"><dt><CountUp to={50} /> lakh</dt><dd>people in India with a seeing disability</dd><cite>Census 2011</cite></div>
              <div className="w-stat w-reveal"><dt><CountUp to={21.5} decimals={1} /> lakh</dt><dd>children with special needs in Indian schools</dd><cite>UDISE+ 2024–25</cite></div>
              <div className="w-stat w-reveal"><dt>2025</dt><dd>revised rules ask exam bodies to reduce their reliance on scribes</dd><cite>DEPwD revised guidelines</cite></div>
            </dl>
            <div className="w-compare w-reveal">
              <div className="w-cmp is-old">
                <p className="w-cmp-k">With a scribe</p>
                <ul>
                  <li><Icon name="x" size={16} /> Someone must be found, and often paid</li>
                  <li><Icon name="x" size={16} /> They write what they heard</li>
                  <li><Icon name="x" size={16} /> The student can’t check the page</li>
                  <li><Icon name="x" size={16} /> No proof of who wrote it</li>
                </ul>
              </div>
              <div className="w-cmp is-new">
                <p className="w-cmp-k">With Awaaz Pariksha</p>
                <ul>
                  <li><Icon name="check" size={16} /> Any test, any day, in a browser</li>
                  <li><Icon name="check" size={16} /> Her words, kept exactly</li>
                  <li><Icon name="check" size={16} /> “Read it back” whenever she wants</li>
                  <li><Icon name="check" size={16} /> Every answer sealed and checkable</li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* ── how it works ── */}
        <section className="w-sec" id="how" aria-labelledby="w-how-h">
          <div className="w-in">
            <div className="w-sec-head w-reveal">
              <p className="w-kicker">How it works</p>
              <h2 id="w-how-h">One tap. Then everything is spoken.</h2>
              <p>Built blind-first: after the first key press or tap, a student never needs to see the screen.</p>
            </div>
            <div className="w-reveal"><HowItWorks /></div>
          </div>
        </section>

        {/* ── who it is for ── */}
        <section className="w-sec w-tint" id="who" aria-labelledby="w-who-h">
          <div className="w-in">
            <div className="w-sec-head w-reveal">
              <p className="w-kicker">Who it’s for</p>
              <h2 id="w-who-h">Everyone in the exam room.</h2>
              <p>Students, teachers, invigilators, parents and the school: each gets a clear place to start.</p>
            </div>
            <div className="w-reveal"><Roles busy={busy} onDemo={() => openDemo('/teacher')} onPilot={() => setAsk(true)} /></div>
          </div>
        </section>

        {/* ── for teachers: features ── */}
        <section className="w-sec" id="teachers" aria-labelledby="w-feat-h">
          <div className="w-in">
            <div className="w-sec-head w-reveal">
              <p className="w-kicker">For teachers</p>
              <h2 id="w-feat-h">Set, mark and understand a test, in one place.</h2>
              <p>The AI drafts and suggests. You check and decide. Nothing reaches a student until you publish it.</p>
            </div>
            <div className="w-bento">
              <article className="w-feat w-span2 w-reveal">
                <span className="w-feat-ico"><Icon name="spark" /></span>
                <h3>Papers drafted from your chapters</h3>
                <p>Pick the class, subject and chapters. The AI drafts questions that can be answered by voice, with marks that add up and a marking guide for each. Or upload a PDF, or type.</p>
                <div className="w-mini-paper" aria-hidden="true">
                  <div><b>Q1</b> What is photosynthesis? <em>5</em></div>
                  <div><b>Q2</b> What does chlorophyll do? <em>4</em></div>
                  <div><b>Q3</b> Where does a plant get its water? <em>3</em></div>
                  <div className="is-more">+ 2 more questions</div>
                  <div className="is-total"><span>Marks add up</span><em>20 / 20</em></div>
                </div>
              </article>
              <article className="w-feat w-reveal">
                <span className="w-feat-ico"><Icon name="check" /></span>
                <h3>Marks with proof</h3>
                <p>For every marking point, the AI must quote the student’s own words. A quote that is not in the answer scores zero, checked by code.</p>
                <p className="w-quote-demo" aria-hidden="true">“…using <mark>sunlight, water and CO2</mark>…” <b>+2</b></p>
              </article>
              <article className="w-feat w-reveal">
                <span className="w-feat-ico"><Icon name="globe" /></span>
                <h3>Six languages</h3>
                <p>Publish once; the paper is translated into Hindi, Tamil, Malayalam, Telugu and Kannada for students who need it.</p>
              </article>
              <article className="w-feat w-reveal">
                <span className="w-feat-ico"><Icon name="chart" /></span>
                <h3>What to teach again</h3>
                <p>See each question’s average, the points most students missed, and who needs help, the moment marks are approved.</p>
                <div className="w-bars" aria-hidden="true"><i style={{ '--h': '82%' }} /><i style={{ '--h': '64%' }} /><i style={{ '--h': '38%' }} className="is-low" /><i style={{ '--h': '71%' }} /><i style={{ '--h': '90%' }} /></div>
              </article>
              <article className="w-feat w-reveal">
                <span className="w-feat-ico"><Icon name="mic" /></span>
                <h3>A dashboard you can talk to</h3>
                <p>“Awaaz, open class 8 B.” “How did the class do?” “Give question 2 three marks.” Every page also works by click and keyboard.</p>
              </article>
              <article className="w-feat w-reveal">
                <span className="w-feat-ico"><Icon name="users" /></span>
                <h3>Classes in seconds</h3>
                <p>Paste a list, or upload a CSV, TXT or PDF. Students join by saying their name or roll number.</p>
              </article>
            </div>
          </div>
        </section>

        {/* ── trust ── */}
        <section className="w-sec w-dark" id="trust" aria-labelledby="w-trust-h">
          <div className="w-in">
            <div className="w-sec-head w-reveal">
              <p className="w-kicker">Trust</p>
              <h2 id="w-trust-h">Built so every answer can be checked.</h2>
              <p>An exam is only fair if everyone can trust the answer sheet. These rules are in the code, not just in a policy.</p>
            </div>
            <ul className="w-trust">
              <li className="w-reveal"><span><Icon name="mic" /></span><h3>Words never rewritten</h3><p>The student’s answer is stored exactly as spoken. Filler sounds are shown struck through, never removed.</p></li>
              <li className="w-reveal"><span><Icon name="link" /></span><h3>A tamper-evident log</h3><p>Every save is linked to the one before it by a SHA-256 hash. Changing an earlier answer would break every link after it.</p></li>
              <li className="w-reveal"><span><Icon name="key" /></span><h3>A signed receipt</h3><p>On submit, the school server signs a receipt that anyone can verify later. The seal code is printed on it.</p></li>
              <li className="w-reveal"><span><Icon name="users" /></span><h3>The teacher decides</h3><p>AI only suggests. Every mark is accepted or changed by the teacher, and every change is logged.</p></li>
              <li className="w-reveal"><span><Icon name="trash" /></span><h3>Recordings deleted in 30 days</h3><p>Voice is kept so a teacher can listen before marking, then deleted. The answer log stays.</p></li>
              <li className="w-reveal"><span><Icon name="lock" /></span><h3>Each school sees only its own</h3><p>Row-level security in the database keeps every school’s classes, tests and answers apart.</p></li>
            </ul>
          </div>
        </section>

        {/* ── how a school starts ── */}
        <section className="w-sec" aria-labelledby="w-pilot-h">
          <div className="w-in w-pilot">
            <div className="w-reveal">
              <p className="w-kicker">For schools, NGOs and colleges</p>
              <h2 id="w-pilot-h">Start with a free pilot.</h2>
              <p className="w-pilot-lead">We work with you for a few weeks, then you decide.</p>
              <button type="button" className="w-btn lg" onClick={() => setAsk(true)}>Request a free pilot <Icon name="arrow" size={18} /></button>
            </div>
            <ol className="w-pilot-steps">
              <li className="w-reveal"><span>1</span><div><h3>A short call</h3><p>Your classes, your subjects, and the students who need it.</p></div></li>
              <li className="w-reveal"><span>2</span><div><h3>We set it up with you</h3><p>Teacher accounts, class lists and a first paper.</p></div></li>
              <li className="w-reveal"><span>3</span><div><h3>A practice test</h3><p>Students try it with no marks, then a real class test.</p></div></li>
              <li className="w-reveal"><span>4</span><div><h3>We measure it together</h3><p>Teacher time saved, and what students and teachers say.</p></div></li>
            </ol>
          </div>
        </section>

        {/* ── FAQ ── */}
        <section className="w-sec w-tint" id="faq" aria-labelledby="w-faq-h">
          <div className="w-in w-faq-wrap">
            <div className="w-sec-head w-reveal">
              <p className="w-kicker">FAQ</p>
              <h2 id="w-faq-h">Questions, answered.</h2>
              <p>Something else? Book a pilot call and ask us.</p>
            </div>
            <div className="w-reveal"><Faq /></div>
          </div>
        </section>

        {/* ── final call ── */}
        <section className="w-final" aria-labelledby="w-final-h">
          <div className="w-aurora" aria-hidden="true"><i /><i /><i /></div>
          <div className="w-final-wave" aria-hidden="true">{Array.from({ length: 40 }).map((_, i) => <span key={i} style={{ '--i': i }} />)}</div>
          <div className="w-in w-reveal">
            <h2 id="w-final-h">Every student deserves to write their own answers.</h2>
            <p>Try it now in your browser, or bring it to your school.</p>
            <div className="w-cta center">
              <button type="button" className="w-btn lg light" disabled={busy} onClick={() => openDemo('/teacher')}>Try the teacher demo</button>
              <button type="button" className="w-btn lg ghost light" onClick={() => setAsk(true)}>Request a free pilot</button>
            </div>
          </div>
        </section>
        {ask && <PilotDialog onClose={() => setAsk(false)} />}
      </main>

      <footer className="w-foot">
        <div className="w-in w-foot-grid">
          <div className="w-foot-brand">
            <a className="w-brand" href="/"><BrandMark size={30} /><span>Awaaz Pariksha</span></a>
            <p>Voice exams for blind and low-vision students. For school tests and practice, not board exams.</p>
          </div>
          <div>
            <p className="w-foot-k">Product</p>
            <ul>
              <li><a href="/teacher">Teacher dashboard</a></li>
              <li><a href="/student">Student app</a></li>
              <li><a href="/student/practice">Practice paper</a></li>
            </ul>
          </div>
          <div>
            <p className="w-foot-k">Learn</p>
            <ul>
              <li><a href="#how">How it works</a></li>
              <li><a href="#trust">Trust and security</a></li>
              <li><a href="#faq">FAQ</a></li>
            </ul>
          </div>
          <div>
            <p className="w-foot-k">Contact</p>
            <ul>
              <li><button type="button" className="w-linkbtn" onClick={() => setAsk(true)}>Book a free pilot</button></li>
              <li><a href="/privacy">Privacy</a></li>
            </ul>
          </div>
        </div>
        <div className="w-in w-foot-base">
          <p>Built by Neelesh Agrawal.</p>
          <p lang="hi">आवाज़ परीक्षा · <span lang="ta">ஆவாஸ் பரீக்ஷா</span></p>
        </div>
      </footer>
    </div>
  );
}

/** "Request a free pilot": a dialog with a short form. Saved to the database, and emailed when set up. */
function PilotDialog({ onClose }) {
  const empty = { name: '', role: '', school: '', city: '', contact: '', students: '', note: '', website: '' };
  const [f, setF] = useState(empty);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const box = useRef(null);
  const back = useRef(document.activeElement);
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    setTimeout(() => (box.current?.querySelector('input, select, textarea') || box.current)?.focus(), 30);
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab' && box.current) {
        const els = [...box.current.querySelectorAll('button, input, select, textarea, a[href]')].filter((x) => !x.disabled && x.tabIndex !== -1);
        const first = els[0];
        const last = els[els.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    const was = back.current;
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', onKey);
      was?.focus?.();
    };
  }, [onClose]);
  const set = (k) => (e) => {
    setErrors({});
    setF({ ...f, [k]: e.target.value });
  };
  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!f.name.trim()) errs.name = 'Please add your name.';
    if (!f.school.trim()) errs.school = 'Please add your school or organisation.';
    if (f.contact.trim().length < 5) errs.contact = 'Please add a phone number or email.';
    setErrors(errs);
    if (Object.keys(errs).length) {
      setTimeout(() => box.current?.querySelector('[aria-invalid="true"]')?.focus(), 0);
      return;
    }
    setBusy(true);
    try {
      await requestPilot(f);
      setSent(true);
      toast('Thank you. We will get in touch soon.');
    } catch (err) {
      setErrors({ form: err.message });
    } finally {
      setBusy(false);
    }
  };
  const field = (k, label, props = {}, wide = false) => (
    <div className={`w-field${errors[k] ? ' has-error' : ''}${wide ? ' is-wide' : ''}`}>
      <label htmlFor={`pf-${k}`}>{label}</label>
      {k === 'note'
        ? <textarea id={`pf-${k}`} rows={3} value={f[k]} onChange={set(k)} />
        : k === 'role'
          ? (
            <select id="pf-role" value={f.role} onChange={set('role')}>
              <option value="">Choose…</option>
              <option>Teacher</option><option>Principal or head</option><option>Special educator</option><option>Parent</option><option>NGO or organisation</option><option>College</option><option>Other</option>
            </select>
          )
          : <input id={`pf-${k}`} value={f[k]} onChange={set(k)} aria-invalid={!!errors[k]} aria-describedby={errors[k] ? `pf-${k}-err` : undefined} {...props} />}
      {errors[k] && <p className="f-error" id={`pf-${k}-err`}>{errors[k]}</p>}
    </div>
  );
  return (
    <div className="w-modal" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="w-dialog" role="dialog" aria-modal="true" aria-labelledby="pd-h" ref={box}>
        <button type="button" className="w-x" aria-label="Close" onClick={onClose}><Icon name="x" size={20} /></button>
        {sent ? (
          <div className="w-done" role="status">
            <span className="w-done-tick"><Icon name="check" size={30} /></span>
            <h2 id="pd-h">Thank you.</h2>
            <p>We have your request and will get in touch soon.</p>
            <button type="button" className="w-btn" onClick={onClose}>Close</button>
          </div>
        ) : (
          <>
            <p className="w-kicker">Free pilot</p>
            <h2 id="pd-h">Bring it to your school</h2>
            <p className="w-d-sub">Tell us a little about you. It takes a minute.</p>
            <form className="w-form" onSubmit={submit} noValidate>
              {field('name', 'Your name *', { autoComplete: 'name' })}
              {field('role', 'You are')}
              {field('school', 'School or organisation *', { autoComplete: 'organization' })}
              {field('city', 'City', { autoComplete: 'address-level2' })}
              {field('contact', 'Phone or email *', { autoComplete: 'email' })}
              {field('students', 'Students who might use it', { inputMode: 'numeric' })}
              {field('note', 'Anything we should know', {}, true)}
              <input className="w-hp" tabIndex={-1} autoComplete="off" aria-hidden="true" value={f.website} onChange={set('website')} name="website" />
              {errors.form && <p className="f-error is-wide" role="alert">{errors.form}</p>}
              <div className="w-d-actions is-wide">
                <button className="w-btn" disabled={busy}>{busy ? 'Sending…' : 'Send request'}</button>
                <p className="w-d-note">We only use this to reply to you. <a href="/privacy">Privacy</a></p>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
