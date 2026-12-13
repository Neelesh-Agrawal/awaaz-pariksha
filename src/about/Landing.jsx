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

/** The cover's answer sheet: the answer writes itself, one word is fixed by voice, then it is sealed. */
const SHEET = ['Plants', 'make', 'their', 'own', 'food', 'using', 'sunlight,', 'water', 'and'];
function AnswerSheet() {
  const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  // 0..8 words, 9 "carbon dioxide", 10 fixing, 11 "CO2", 12 sealed, then a pause and again
  const [k, setK] = useState(reduce ? 12 : 0);
  useEffect(() => {
    if (reduce) return undefined;
    const t = setInterval(() => setK((x) => (x >= 18 ? 0 : x + 1)), 420);
    return () => clearInterval(t);
  }, [reduce]);
  const words = SHEET.slice(0, Math.min(k, SHEET.length));
  const state = k >= 12 ? 'sealed' : k >= 10 ? 'editing' : 'recording';
  return (
    <figure className="cv-sheet" aria-label="Example: a spoken answer to Question 1, one word corrected by voice, then sealed">
      <span className="cv-sline" aria-hidden="true" />
      <p className="cv-qno">Q1 · 5 marks</p>
      <p className="cv-q">What is photosynthesis?</p>
      <p className="cv-ans" aria-hidden="true">
        {words.join(' ')}
        {k >= 9 && k < 11 && <> <span className={`cv-old${k >= 10 ? ' is-struck' : ''}`}>carbon dioxide</span></>}
        {k >= 11 && <> <span className="cv-new">CO2</span></>}
        {k >= 11 && <>, and give out oxygen.</>}
        {state !== 'sealed' && <span className="cv-caret" />}
      </p>
      <p className="sr-only">Plants make their own food using sunlight, water and CO2, and give out oxygen. The student said “change carbon dioxide to CO2”. Sealed.</p>
      <p className={`cv-chip is-${state}`} aria-hidden="true">
        {state === 'recording' ? 'Recording · words as spoken' : state === 'editing' ? '“Awaaz, change carbon dioxide to CO2”' : '✓ Sealed · 18BE 706C'}
      </p>
    </figure>
  );
}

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
  const [ask, setAsk] = useState(false);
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
        {/* ── the hero: the first slide of the deck, on ruled paper with a red margin ── */}
        <header className="cv-hero">
          <div className="cv-in">
            <div className="cv-text">
              <p className="cv-kicker">India Runs on Voice · Inclusive education</p>
              <h1 id="lp-h1" className="cv-title">Awaaz Pariksha</h1>
              <p className="cv-scripts"><span lang="hi">आवाज़ परीक्षा</span> · <span lang="ta">ஆவாஸ் பரீக்ஷா</span></p>
              <p className="cv-lead">A voice exam platform for blind students. Teachers set the paper, students answer by voice and check every word, and the teacher decides every mark.</p>
              {tryButtons}
              <p className="lp-note">No account needed for the demo. Google Chrome, and a headset if you have one.</p>
            </div>
            <AnswerSheet />
          </div>
          <a className="ed-scroll cv-scroll" href="#day"><span>See how it works</span><span className="ed-arrow" aria-hidden="true">↓</span></a>
        </header>

        {/* ── how it works: three moments, each a small picture of the product ── */}
        <section className="ed-sec lp-reveal" id="day" aria-labelledby="ed-day">
          <p className="ed-label">How it works</p>
          <h2 id="ed-day">One tap. Then everything is spoken.</h2>
          <ol className="ed-moments">
            <li className="ed-m">
              <div className="ed-m-pic ed-pic-hear" aria-hidden="true">
                <div className="ed-pic-q"><span>Q1</span> Explain how chlorophyll helps a plant make food.</div>
                <div className="ed-pic-rings"><i /><i /><i /></div>
              </div>
              <h3><span>1</span> She hears the question</h3>
              <p>Read aloud, in English, हिंदी or தமிழ். She never has to see the paper.</p>
            </li>
            <li className="ed-m">
              <div className="ed-m-pic ed-pic-speak" aria-hidden="true"><Dictation /></div>
              <h3><span>2</span> She speaks the answer</h3>
              <p>Every word is written exactly as she says it. “Awaaz, change water to oxygen” fixes one word.</p>
            </li>
            <li className="ed-m">
              <div className="ed-m-pic ed-pic-seal" aria-hidden="true">
                <div className="ed-receipt">
                  <p className="ed-r-k">Submission receipt</p>
                  <p className="ed-r-code">18BE 706C</p>
                  <p className="ed-r-ok"><Tick /> Signed · cannot be altered</p>
                </div>
              </div>
              <h3><span>3</span> It is sealed</h3>
              <p>Her answers go to her teacher with a signed receipt. Any later change would show.</p>
            </li>
          </ol>
        </section>

        {/* ── before and after, as one split card ── */}
        <section className="ed-sec lp-reveal" aria-labelledby="ed-ba">
          <h2 id="ed-ba" className="sr-only">Before and after</h2>
          <div className="ed-split">
            <div className="ed-before">
              <p className="ed-label">Today, with a scribe</p>
              <ul>
                <li>Someone has to be found, and often paid.</li>
                <li>They write what they heard.</li>
                <li>She can’t check the page.</li>
                <li>No one can prove who wrote it.</li>
              </ul>
            </div>
            <div className="ed-after">
              <p className="ed-label">With Awaaz Pariksha</p>
              <ul>
                <li><Tick />Any day, any test, in a browser.</li>
                <li><Tick />Her words, kept exactly.</li>
                <li><Tick />“Read it back”, whenever she wants.</li>
                <li><Tick />Every answer sealed and checkable.</li>
              </ul>
            </div>
          </div>
        </section>

        {/* ── the numbers, on a navy band ── */}
        <section className="ed-band lp-reveal" aria-labelledby="ed-nums">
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
            <li><span className="ed-ico" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 4h10l4 4v12H5z M14 4v5h5 M8 13h8 M8 17h5" /></svg></span><h3>Set</h3><p>AI drafts the paper from your chapters, or reads one you upload. You check it and share one code.</p></li>
            <li><span className="ed-ico" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 12l5 5L20 6" /></svg></span><h3>Mark</h3><p>AI suggests each mark and quotes the student’s own words as proof.</p></li>
            <li><span className="ed-ico" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 3l7 4v5c0 4-3 7-7 9-4-2-7-5-7-9V7z M9 12l2 2 4-4" /></svg></span><h3>Decide</h3><p>You accept or change every mark, then publish. Students hear their results.</p></li>
          </ol>
        </section>

        {/* ── the call to action ── */}
        <section className="ed-cta lp-reveal" aria-labelledby="ed-cta-h">
          <div className="ed-cta-wave" aria-hidden="true">{Array.from({ length: 28 }).map((_, i) => <span key={i} style={{ '--i': i }} />)}</div>
          <p className="ed-cta-k">For schools and teachers</p>
          <h2 id="ed-cta-h">Bring Awaaz Pariksha to your school.</h2>
          <p>We set up your classes, run a practice test with your students, and measure how much teacher time it saves. Free for the pilot.</p>
          <div className="lp-cta">
            <button type="button" className="lp-btn ed-cta-main" onClick={() => setAsk(true)}>Request a free pilot</button>
            <button type="button" className="lp-btn ghost" disabled={busy} onClick={() => openDemo('/teacher/tests')}>Or try the demo now</button>
          </div>
        </section>
        {ask && <PilotDialog onClose={() => setAsk(false)} />}
      </main>
      <footer className="lp-foot">
        <p>Built by Neelesh Agrawal for India Runs on Voice. For school tests and practice, not board exams.</p>
        <p><a href="/privacy">Privacy</a> · <a href="https://github.com/Neelesh-Agrawal/awaaz-pariksha">Source code</a> · <a href="/teacher">Teacher sign in</a></p>
      </footer>
    </div>
  );
}

/** "Request a free pilot": a dialog with a short form. Saved to the database, and emailed when Resend is set up. */
function PilotDialog({ onClose }) {
  const empty = { name: '', role: '', school: '', city: '', contact: '', students: '', note: '', website: '' };
  const [f, setF] = useState(empty);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const box = React.useRef(null);
  const back = React.useRef(document.activeElement);
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    setTimeout(() => (box.current?.querySelector('input, select, textarea') || box.current)?.focus(), 30);
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab' && box.current) {
        const els = [...box.current.querySelectorAll('button, input, select, textarea, a[href]')].filter((x) => !x.disabled);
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
    <div className={`lp-field${errors[k] ? ' has-error' : ''}${wide ? ' is-wide' : ''}`}>
      <label htmlFor={`pf-${k}`}>{label}</label>
      {k === 'note'
        ? <textarea id={`pf-${k}`} rows={3} value={f[k]} onChange={set(k)} />
        : k === 'role'
          ? (
            <select id="pf-role" value={f.role} onChange={set('role')}>
              <option value="">Choose…</option>
              <option>Teacher</option><option>Principal or head</option><option>Special educator</option><option>Parent</option><option>NGO or organisation</option><option>Other</option>
            </select>
          )
          : <input id={`pf-${k}`} value={f[k]} onChange={set(k)} aria-invalid={!!errors[k]} aria-describedby={errors[k] ? `pf-${k}-err` : undefined} {...props} />}
      {errors[k] && <p className="f-error" id={`pf-${k}-err`}>{errors[k]}</p>}
    </div>
  );
  return (
    <div className="ed-modal" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="ed-dialog" role="dialog" aria-modal="true" aria-labelledby="pd-h" ref={box}>
        <button type="button" className="ed-x" aria-label="Close" onClick={onClose}>×</button>
        {sent ? (
          <div className="ed-done" role="status">
            <span className="ed-done-tick"><Tick /></span>
            <h2 id="pd-h">Thank you.</h2>
            <p>We have your request and will get in touch soon.</p>
            <button type="button" className="lp-btn" onClick={onClose}>Close</button>
          </div>
        ) : (
          <>
            <p className="ed-cta-k">Free pilot</p>
            <h2 id="pd-h">Bring it to your school</h2>
            <p className="ed-d-sub">Tell us a little about you. It takes a minute.</p>
            <form className="lp-form" onSubmit={submit} noValidate>
              {field('name', 'Your name *', { autoComplete: 'name' })}
              {field('role', 'You are')}
              {field('school', 'School or organisation *', { autoComplete: 'organization' })}
              {field('city', 'City', { autoComplete: 'address-level2' })}
              {field('contact', 'Phone or email *', { autoComplete: 'email' })}
              {field('students', 'Students who might use it', { inputMode: 'numeric' })}
              {field('note', 'Anything we should know', {}, true)}
              <input className="ed-hp" tabIndex={-1} autoComplete="off" aria-hidden="true" value={f.website} onChange={set('website')} name="website" />
              {errors.form && <p className="f-error is-wide" role="alert">{errors.form}</p>}
              <div className="ed-d-actions is-wide">
                <button className="lp-btn" disabled={busy}>{busy ? 'Sending…' : 'Send request'}</button>
                <p className="lp-note">We only use this to reply to you. <a href="/privacy">Privacy</a></p>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
