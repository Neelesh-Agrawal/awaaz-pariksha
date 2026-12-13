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

export default function Landing() {
  useReveal();
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    document.title = 'Awaaz Pariksha · Exams in your own voice';
    // The speaking-dots loader (index.html): keep it up long enough to be seen, then lift it.
    const boot = document.getElementById('boot');
    const on = document.documentElement.classList.contains('boot-on');
    const wait = on ? Math.max(0, 1700 - (Date.now() - (window.__bootAt || Date.now()))) : 0;
    const t = setTimeout(() => {
      if (boot) boot.classList.add('is-gone');
      try {
        sessionStorage.setItem('awaazBoot', '1');
      } catch {
        /* ignore */
      }
      setReady(true);
    }, wait);
    return () => clearTimeout(t);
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
  const tryButtons = (
    <div className="lp-cta">
      <button type="button" className="lp-btn" disabled={busy} onClick={() => openDemo('/teacher/tests')}>Try it as a teacher</button>
      <a className="lp-btn ghost" href="/student">Try it as a student</a>
    </div>
  );
  return (
    <div className={`lp ed${ready ? ' is-ready' : ''}`}>
      <a className="lp-skip" href="#main">Skip to content</a>
      <Masthead area="about" />
      <main id="main">
        {/* ── the hook ── */}
        <header className="ed-hero">
          <div className="ed-wave" aria-hidden="true">{Array.from({ length: 48 }).map((_, i) => <span key={i} style={{ '--i': i }} />)}</div>
          <p className="ed-kicker"><span lang="hi">आवाज़ परीक्षा</span> · Awaaz Pariksha</p>
          <h1 className="ed-h1">
            <span className="ed-l" style={{ '--d': '0s' }}>She knows the answer.</span>
            <span className="ed-l" style={{ '--d': '.5s' }}>She can’t write it down.</span>
            <span className="ed-l ed-strike" style={{ '--d': '1s' }}>So a scribe writes it.</span>
            <span className="ed-l ed-turn" style={{ '--d': '1.9s' }}>Now she says it <em>herself.</em></span>
          </h1>
          <p className="ed-sub">Awaaz Pariksha lets blind and low-vision students take exams in their own voice. They hear each question, speak the answer, fix any word, and submit. Their teacher decides the marks.</p>
          {tryButtons}
          <a className="ed-scroll" href="#day"><span>Read her exam day</span><span className="ed-arrow" aria-hidden="true">↓</span></a>
        </header>

        {/* ── one exam, four moments ── */}
        <section className="ed-sec lp-reveal" id="day" aria-labelledby="ed-day">
          <p className="ed-label">Her exam day</p>
          <h2 id="ed-day">One tap. Then everything is spoken.</h2>
          <div className="ed-day">
            <ol className="ed-times">
              <li><time>9:00</time><p><strong>She taps once.</strong> The app asks for her test code and her name, and the test begins.</p></li>
              <li><time>9:01</time><p><strong>She hears Question 1</strong> and answers out loud. Every word is written exactly as she says it.</p></li>
              <li><time>9:07</time><p><strong>“Awaaz, change sunlight to light energy.”</strong> One word changes. Nothing else moves.</p></li>
              <li><time>9:40</time><p><strong>She says “submit”.</strong> Her answers are sealed, and she gets a receipt no one can alter.</p></li>
            </ol>
            <Dictation />
          </div>
          <p className="ed-note">A typical exam, as the app runs it. English, हिंदी or தமிழ்.</p>
        </section>

        {/* ── before and after ── */}
        <section className="ed-sec ed-ba lp-reveal" aria-labelledby="ed-ba">
          <p className="ed-label">What changes</p>
          <h2 id="ed-ba" className="sr-only">Before and after</h2>
          <div className="ed-cols">
            <div className="ed-before">
              <h3>With a scribe</h3>
              <ul>
                <li>Someone has to be found, and often paid.</li>
                <li>They write what they heard.</li>
                <li>She can’t check the page.</li>
                <li>No one can prove who wrote it.</li>
              </ul>
            </div>
            <div className="ed-after">
              <h3>With her own voice</h3>
              <ul>
                <li><Tick />Any day, any test, in a browser.</li>
                <li><Tick />Her words, kept exactly.</li>
                <li><Tick />“Read it back” whenever she wants.</li>
                <li><Tick />Every answer sealed and checkable.</li>
              </ul>
            </div>
          </div>
        </section>

        {/* ── the numbers ── */}
        <section className="ed-sec ed-nums lp-reveal" aria-labelledby="ed-nums">
          <h2 id="ed-nums" className="sr-only">Why it matters</h2>
          <dl>
            <div><dt>50 lakh</dt><dd>people in India with a seeing disability <cite>Census 2011</cite></dd></div>
            <div><dt>21.5 lakh</dt><dd>children with special needs in our schools <cite>UDISE+ 2024–25</cite></dd></div>
            <div><dt>2025</dt><dd>new rules ask exam bodies to reduce scribes <cite>DEPwD revised guidelines</cite></dd></div>
          </dl>
        </section>

        {/* ── her teacher ── */}
        <section className="ed-sec lp-reveal" aria-labelledby="ed-t">
          <p className="ed-label">For her teacher</p>
          <h2 id="ed-t">A paper in minutes. Every mark yours.</h2>
          <ol className="ed-three">
            <li><span>Set</span><p>AI drafts the paper from your chapters, or reads one you upload. You check it and share one code.</p></li>
            <li><span>Mark</span><p>AI suggests each mark and quotes the student’s own words as proof.</p></li>
            <li><span>Decide</span><p>You accept or change every mark, then publish. Students hear their results.</p></li>
          </ol>
        </section>

        {/* ── try it ── */}
        <section className="ed-try lp-reveal" aria-labelledby="ed-try">
          <h2 id="ed-try">Try it in two minutes.</h2>
          <p>No account. Google Chrome, and a headset if you have one.</p>
          {tryButtons}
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
    <section className="ed-sec lp-pilot" id="pilot" aria-labelledby="lp-pilot-h">
      <p className="ed-label">For schools</p>
      <h2 id="lp-pilot-h">Bring it to your school.</h2>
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
