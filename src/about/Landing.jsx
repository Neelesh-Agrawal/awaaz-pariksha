// The website (/): what Awaaz Pariksha is and who it is for. Designed as an answer booklet:
// a red margin line runs down the page, each section is a question (Q1, Q2…) answered in plain
// words, and red-pen ticks in the margin carry the promises. Every number has a public source.
import React, { useEffect, useState } from 'react';
import { Masthead } from '../ui/Shell.jsx';
import { enterDemo } from '../lib/demoMode.js';
import { requestPilot } from '../lib/pilot.js';
import { toast } from '../ui/feedback.jsx';
import './landing.css';

const LINE = ['Photosynthesis', 'is', 'how', 'green', 'plants', 'make', 'their', 'own', 'food', 'using', 'sunlight', 'and', 'water.'];

/** The hero's live answer: words arrive as if spoken, then the answer is sealed. */
function Dictation() {
  const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const [n, setN] = useState(reduce ? LINE.length : 0);
  useEffect(() => {
    if (reduce) return undefined;
    const t = setInterval(() => setN((k) => (k >= LINE.length + 6 ? 0 : k + 1)), 380);
    return () => clearInterval(t);
  }, [reduce]);
  const done = n >= LINE.length;
  return (
    <figure className="lp-dict" aria-label="Example: a student's spoken answer, written word for word and then sealed">
      <figcaption><span className="lp-q">Q1</span> What is photosynthesis? <span className="lp-marks">[5]</span></figcaption>
      <div className={`lp-wave${done ? ' is-done' : ''}`} aria-hidden="true">
        {Array.from({ length: 28 }).map((_, i) => <span key={i} style={{ animationDelay: `${(i % 7) * 0.09}s` }} />)}
      </div>
      <p className="lp-dict-text" aria-hidden="true">
        {LINE.slice(0, Math.min(n, LINE.length)).map((w, i) => <span key={i} className="on">{i ? ' ' : ''}{w}</span>)}
        <span className={`lp-caret${done ? ' is-done' : ''}`} />
      </p>
      <p className="sr-only">Photosynthesis is how green plants make their own food using sunlight and water. Sealed.</p>
      <p className={`lp-seal${done ? ' on' : ''}`} aria-hidden="true"><span className="lp-tick">✓</span> Sealed · 18BE 706C</p>
    </figure>
  );
}

function Tick() {
  return (
    <svg className="lp-redtick" viewBox="0 0 40 32" aria-hidden="true">
      <path d="M4 18 L15 28 L36 4" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Sections rise into place as they scroll into view (instantly for reduced motion or no observer). */
function useReveal() {
  useEffect(() => {
    const els = [...document.querySelectorAll('.lp-reveal')];
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce || !('IntersectionObserver' in window)) {
      els.forEach((e) => e.classList.add('is-in'));
      return undefined;
    }
    const io = new IntersectionObserver((entries) => entries.forEach((en) => {
      if (en.isIntersecting) {
        en.target.classList.add('is-in');
        io.unobserve(en.target);
      }
    }), { threshold: 0.15 });
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, []);
}

// A real exchange, as the app runs it (prompts copied from the app).
const SCRIPT = [
  ['app', 'Awaaz Pariksha. Say your test code.'],
  ['student', 'Five two one… four two nine.'],
  ['app', 'Photosynthesis. 5 questions, 40 minutes. Now say your name.'],
  ['student', 'Kavya Nair.'],
  ['app', 'Kavya Nair, roll 9? Say yes, or say your name again.'],
  ['student', 'Yes.'],
  ['app', 'Question 1. Explain how chlorophyll helps a plant make its own food.'],
  ['student', 'Chlorophyll is the green pigment that traps sunlight so the leaf can make food.'],
  ['student', 'Awaaz, change sunlight to light energy.'],
  ['app', 'Sentence 1 is now: Chlorophyll is the green pigment that traps light energy so the leaf can make food.'],
];

function Script() {
  return (
    <ol className="lp-script">
      {SCRIPT.map(([who, line], i) => (
        <li key={i} className={`lp-line is-${who}`} style={{ '--d': `${i * 0.12}s` }}>
          <span className="lp-who-tag">{who === 'app' ? 'Awaaz' : 'Student'}</span>
          <span className="lp-said">{who === 'student' ? `“${line}”` : line}</span>
        </li>
      ))}
    </ol>
  );
}

/** A marked answer, as the teacher sees it: each point ticked or not, with the student's own words as proof. */
function MarkedSheet() {
  return (
    <figure className="lp-sheet" aria-label="Example of marking: two of three points given, each with the student's words quoted as evidence">
      <figcaption><span className="lp-q">Q1</span> Explain how chlorophyll helps a plant make its own food. <span className="lp-marks">[4]</span></figcaption>
      <p className="lp-sheet-ans">
        <mark>Chlorophyll is the green pigment</mark> that <mark>traps light energy</mark> so the leaf can make food.
      </p>
      <ul className="lp-points">
        <li className="is-got"><Tick /><span>Names chlorophyll as the green pigment</span><b>1/1</b></li>
        <li className="is-got"><Tick /><span>Says it absorbs the energy of light</span><b>1/1</b></li>
        <li className="is-miss"><span className="lp-cross" aria-hidden="true">–</span><span>Explains how CO₂ and water become glucose</span><b>0/2</b></li>
      </ul>
      <p className="lp-redpen" aria-hidden="true">2/4 · say how the energy makes glucose</p>
    </figure>
  );
}

export default function Landing() {
  useReveal();
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    document.title = 'Awaaz Pariksha · Exams in your own voice';
  }, []);
  const openDemo = async (to) => {
    setBusy(true);
    try {
      await enterDemo();
      window.location.assign(to);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="lp">
      <a className="lp-skip" href="#main">Skip to content</a>
      <Masthead area="about" />
      <main id="main" className="lp-book">
        {/* ── hero ── */}
        <section className="lp-hero" aria-labelledby="lp-h1">
          <div className="lp-hero-text">
            <p className="lp-kicker">For students who cannot see the paper, or cannot hold a pen</p>
            <h1 id="lp-h1">Exams in your <em>own</em> voice.</h1>
            <p className="lp-hi" lang="hi">अपनी आवाज़ में परीक्षा।</p>
            <p className="lp-lead">The student listens to each question, answers by speaking, hears it read back, fixes any word, and submits. No scribe writes it for them. Every word stays theirs, and the teacher can prove it.</p>
            <div className="lp-cta">
              <button type="button" className="lp-btn" disabled={busy} onClick={() => openDemo('/teacher/tests')}>Try it as a teacher</button>
              <a className="lp-btn ghost" href="/student">Try it as a student</a>
            </div>
            <p className="lp-note">No account needed for the demo. Google Chrome, and headphones if you have them.</p>
          </div>
          <Dictation />
        </section>

        {/* ── Q2: the problem ── */}
        <section className="lp-q-sec lp-reveal" aria-labelledby="lp-q2">
          <p className="lp-margin" aria-hidden="true">Q2</p>
          <h2 id="lp-q2">What goes wrong today?</h2>
          <p className="lp-answer">A blind student dictates every answer to a <u>scribe</u>. Families often have to find one, and sometimes pay. The student cannot check what was written, and the board cannot tell who really wrote it.</p>
          <dl className="lp-facts">
            <div><dt>21.5 lakh</dt><dd>children with special needs in Indian schools <cite>UDISE+ 2024–25</cite></dd></div>
            <div><dt>50 lakh</dt><dd>people with a seeing disability <cite>Census 2011</cite></dd></div>
            <div><dt>2025</dt><dd>revised rules ask exam bodies to reduce the need for scribes and let candidates write on their own <cite>DEPwD, revised guidelines</cite></dd></div>
          </dl>
        </section>

        {/* ── Q3: how it works ── */}
        <section className="lp-q-sec lp-reveal" aria-labelledby="lp-q3">
          <p className="lp-margin" aria-hidden="true">Q3</p>
          <h2 id="lp-q3">How does it work?</h2>
          <ol className="lp-journey">
            <li>
              <span className="lp-stop" aria-hidden="true" />
              <h3>The teacher sets it</h3>
              <p>AI drafts a paper from the chapters, with no diagrams and no maps, so it can be heard. The teacher edits, approves and shares a 6-digit code.</p>
            </li>
            <li>
              <span className="lp-stop" aria-hidden="true" />
              <h3>The student speaks it</h3>
              <p>Say the code, say your name, and the test begins, in English, Hindi or Tamil. “Awaaz, read my answer.” “Change water to oxygen.” “Submit.”</p>
            </li>
            <li>
              <span className="lp-stop" aria-hidden="true" />
              <h3>The teacher marks it</h3>
              <p>AI suggests marks and quotes the student’s own words for each one. The teacher listens, decides and publishes. The student hears the result.</p>
            </li>
          </ol>
        </section>

        {/* ── Hear it: the conversation itself ── */}
        <section className="lp-q-sec lp-reveal lp-hear" aria-labelledby="lp-qh">
          <p className="lp-margin" aria-hidden="true">Q4</p>
          <h2 id="lp-qh">What does it sound like?</h2>
          <p className="lp-answer">No buttons to find. One tap, and the rest is a conversation. Read it the way a student hears it.</p>
          <Script />
        </section>

        {/* ── Q5: trust ── */}
        <section className="lp-q-sec lp-reveal" aria-labelledby="lp-q4">
          <p className="lp-margin" aria-hidden="true">Q5</p>
          <h2 id="lp-q4">Why should a school trust it?</h2>
          <div className="lp-trust">
          <MarkedSheet />
          <ul className="lp-ticks">
            <li><Tick /><div><strong>The words are never changed.</strong> No AI rewrites an answer. Even “um” stays on record, struck through.</div></li>
            <li><Tick /><div><strong>Every answer is sealed.</strong> Each save is chained by a fingerprint; the student gets a signed receipt. Any later change shows.</div></li>
            <li><Tick /><div><strong>The teacher decides.</strong> AI drafts and suggests. Nothing reaches a student, and no mark is final, until a teacher approves it.</div></li>
            <li><Tick /><div><strong>It keeps going.</strong> No AI? Rules still understand. Internet drops? Answers wait on the device. Recordings are deleted after 30 days.</div></li>
          </ul>
          </div>
        </section>

        {/* ── Q5: who ── */}
        <section className="lp-q-sec lp-reveal" aria-labelledby="lp-q5">
          <p className="lp-margin" aria-hidden="true">Q6</p>
          <h2 id="lp-q5">Who is it for?</h2>
          <div className="lp-who">
            <p><strong>Students</strong> who are blind or low-vision, or who cannot write: tests, homework and practice, by voice.</p>
            <p><strong>Teachers</strong> in schools for the blind and inclusive schools: papers, marking and a picture of who needs help, in minutes.</p>
            <p><strong>Schools</strong> that want fair, checkable exams without hunting for scribes.</p>
          </div>
        </section>

        <PilotForm />
      </main>
      <footer className="lp-foot">
        <p>Built by Neelesh Agrawal for India Runs on Voice. For school tests and practice, not board exams.</p>
        <p><a href="/privacy">Privacy</a> · <a href="https://github.com/Neelesh-Agrawal/awaaz-pariksha">Source code</a> · <a href="/teacher">Teacher sign in</a></p>
      </footer>
    </div>
  );
}

function PilotForm() {
  const empty = { name: '', school: '', contact: '', note: '' };
  const [f, setF] = useState(empty);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const set = (k) => (e) => {
    setErrors({});
    setF({ ...f, [k]: e.target.value });
  };
  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!f.name.trim()) errs.name = 'Please add your name.';
    if (!f.school.trim()) errs.school = 'Please add your school or college.';
    if (f.contact.trim().length < 5) errs.contact = 'Please add a phone number or email.';
    setErrors(errs);
    if (Object.keys(errs).length) {
      setTimeout(() => document.querySelector('.lp-form [aria-invalid="true"]')?.focus(), 0);
      return;
    }
    setBusy(true);
    try {
      await requestPilot(f);
      setSent(true);
      setF(empty);
      toast('Thank you. We will get in touch soon.');
    } catch (err) {
      setErrors({ form: err.message });
    } finally {
      setBusy(false);
    }
  };
  const field = (k, label, props = {}) => (
    <div className={`lp-field${errors[k] ? ' has-error' : ''}`}>
      <label htmlFor={`pf-${k}`}>{label}</label>
      {k === 'note'
        ? <textarea id={`pf-${k}`} rows={3} value={f[k]} onChange={set(k)} />
        : <input id={`pf-${k}`} value={f[k]} onChange={set(k)} aria-invalid={!!errors[k]} aria-describedby={errors[k] ? `pf-${k}-err` : undefined} {...props} />}
      {errors[k] && <p className="f-error" id={`pf-${k}-err`}>{errors[k]}</p>}
    </div>
  );
  return (
    <section className="lp-q-sec lp-pilot" id="pilot" aria-labelledby="lp-pilot-h">
      <p className="lp-margin" aria-hidden="true">✎</p>
      <h2 id="lp-pilot-h">Try it in your school</h2>
      <p className="lp-answer">We set up your classes, run a practice test with your students, and measure how much teacher time it saves.</p>
      {sent ? (
        <p className="lp-sent" role="status"><Tick /> Thank you. We will get in touch soon.</p>
      ) : (
        <form className="lp-form" onSubmit={submit} noValidate>
          {field('name', 'Your name', { autoComplete: 'name' })}
          {field('school', 'School or college', { autoComplete: 'organization' })}
          {field('contact', 'Phone or email', { autoComplete: 'email' })}
          {field('note', 'Anything we should know (optional)')}
          {errors.form && <p className="f-error" role="alert">{errors.form}</p>}
          <button className="lp-btn" disabled={busy}>{busy ? 'Sending…' : 'Ask for a pilot'}</button>
        </form>
      )}
    </section>
  );
}
