// The website (/): what Awaaz Pariksha is, for teachers, schools, mentors and judges.
// Students never need it: the app itself stays at the root, one key press from speaking.
// Every number here is from a public source named next to it.
import React, { useEffect, useState } from 'react';
import { Masthead } from '../ui/Shell.jsx';
import { enterDemo } from '../lib/demoMode.js';
import { requestPilot } from '../lib/pilot.js';
import './landing.css';

export default function Landing() {
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    document.title = 'About · Awaaz Pariksha';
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
    <div className="ui-page lp">
      <Masthead area="about" />
      <main>
        <section className="lp-hero">
          <div className="lp-wrap lp-hero-in">
            <div>
              <p className="lp-kicker">Voice exams for blind and low-vision students</p>
              <h1>The student speaks. The answer is theirs, word for word.</h1>
              <p className="lp-lead">
                Awaaz Pariksha reads each question aloud, writes down the answer exactly as the student says it, and lets them
                check and fix it by voice. No scribe, no one else's words, and a sealed record of what was said.
              </p>
              <div className="lp-cta">
                <button type="button" className="btn primary big" disabled={busy} onClick={() => openDemo('/teacher/tests')}>Open the demo school</button>
                <a className="btn big" href="/student">Try the student app</a>
                <a className="btn big" href="#pilot" onClick={(e) => { e.preventDefault(); document.getElementById('pilot')?.scrollIntoView({ behavior: 'smooth' }); }}>Book a pilot</a>
              </div>
              <p className="lp-note">No account needed. The demo saves in your browser only. Use Google Chrome and headphones.</p>
            </div>
            <figure className="lp-sheet" aria-label="Example answer">
              <figcaption>Q1 · What is photosynthesis?</figcaption>
              <p>Photosynthesis is how green plants make their own food. <span className="lp-filler">Um</span> they use sunlight and water to make it.</p>
              <ul>
                <li><span className="lp-tag rec">Voice recorded</span></li>
                <li><span className="lp-tag seal">Sealed DC6F 3CE5</span></li>
                <li><span className="lp-tag ai">AI suggests 3/5, teacher decides</span></li>
              </ul>
            </figure>
          </div>
        </section>

        <section className="lp-wrap lp-band" aria-labelledby="why-h">
          <h2 id="why-h">Why this matters</h2>
          <div className="lp-grid3">
            <div><h3>Scribes are hard to find</h3><p>Today a blind student dictates to a human scribe. Families often find and pay for one, and the student cannot check what was written.</p></div>
            <div><h3>Many students need it</h3><p><strong>21.5 lakh</strong> children with special needs are in Indian schools (UDISE+ 2024–25). About <strong>50 lakh</strong> people have a seeing disability (Census 2011).</p></div>
            <div><h3>The rules are changing</h3><p>The 2018 disability exam guidelines allow scribes and extra time. Since 2025, SSC no longer lets candidates bring their own scribe.</p></div>
          </div>
        </section>

        <section className="lp-wrap lp-band" aria-labelledby="how-h">
          <h2 id="how-h">How it works</h2>
          <ol className="lp-steps">
            <li>
              <span className="lp-num">1</span>
              <h3>Teacher sets the paper</h3>
              <p>AI drafts questions from the chapters, answerable by voice, with marking points. The teacher edits and publishes a 6-digit code.</p>
            </li>
            <li>
              <span className="lp-num">2</span>
              <h3>Student answers by voice</h3>
              <p>Say the code and your name. Hear each question, speak the answer, hear it read back, fix words by naming them, and submit.</p>
            </li>
            <li>
              <span className="lp-num">3</span>
              <h3>Marks with evidence</h3>
              <p>AI suggests marks and quotes the student's own words for each point. The teacher listens, decides and publishes. Students hear their results.</p>
            </li>
          </ol>
        </section>

        <section className="lp-wrap lp-band" aria-labelledby="trust-h">
          <h2 id="trust-h">Built to be trusted</h2>
          <div className="lp-grid2">
            <div><h3>The words are never changed</h3><p>No AI rewrites the answer. Filler sounds are shown, struck through, never deleted.</p></div>
            <div><h3>Tamper-evident</h3><p>Every save is chained by SHA-256. The seal code read out at submit proves nothing changed afterwards.</p></div>
            <div><h3>The student's own voice</h3><p>Each answer is recorded and its hash sealed, so a teacher can hear any sentence. Recordings are deleted after 30 days.</p></div>
            <div><h3>Keeps working</h3><p>No AI? Rules still understand instructions. No internet? Answers stay on the device and are sent later. No microphone? Keys and clicks.</p></div>
          </div>
        </section>

        <section className="lp-wrap lp-final">
          <h2>See it for yourself</h2>
          <p>Open the demo school, look at the test and its marking points, then join it as a student in the same browser with code <strong>427 913</strong>.</p>
          <div className="lp-cta">
            <button type="button" className="btn primary big" disabled={busy} onClick={() => openDemo('/teacher/tests')}>Open the demo school</button>
            <a className="btn big" href="/student/practice">Practice paper</a>
          </div>
        </section>
        <PilotForm />
      </main>
      <footer className="lp-foot">
        <div className="lp-wrap">
          <p>Built by Neelesh Agrawal for India Runs on Voice. For school tests and practice, not board exams.</p>
          <p className="muted">Speech: the browser's Web Speech API · Data: Supabase, Mumbai · AI: Groq (gpt-oss) · Open source on GitHub</p>
        </div>
      </footer>
    </div>
  );
}

function PilotForm() {
  const empty = { name: '', role: '', school: '', city: '', contact: '', students: '', note: '' };
  const [f, setF] = useState(empty);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    try {
      await requestPilot(f);
      setSent(true);
      setF(empty);
    } catch (err) {
      setMsg(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="lp-wrap lp-band lp-pilot" id="pilot" aria-labelledby="pilot-h">
      <div className="lp-pilot-in">
        <div>
          <h2 id="pilot-h">Book a pilot</h2>
          <p className="lp-pilot-lead">For schools for the blind, inclusive schools and college disability cells. We set up your classes, run a practice test with your students, and measure how much teacher time it saves.</p>
        </div>
        {sent ? (
          <p className="lp-pilot-done" role="status">Thank you. We will get in touch with you soon.</p>
        ) : (
          <form className="lp-form" onSubmit={submit}>
            <label className="field"><span>Your name</span><input required value={f.name} onChange={set('name')} autoComplete="name" /></label>
            <label className="field"><span>Your role</span><input value={f.role} onChange={set('role')} placeholder="Teacher, principal, special educator…" /></label>
            <label className="field"><span>School or college</span><input required value={f.school} onChange={set('school')} autoComplete="organization" /></label>
            <label className="field"><span>City</span><input value={f.city} onChange={set('city')} /></label>
            <label className="field"><span>Phone or email</span><input required value={f.contact} onChange={set('contact')} /></label>
            <label className="field"><span>Blind or low-vision students (about)</span><input type="number" min={0} value={f.students} onChange={set('students')} /></label>
            <label className="field lp-span"><span>Anything we should know (optional)</span><textarea rows={3} value={f.note} onChange={set('note')} /></label>
            <div className="lp-span lp-form-end">
              <button className="btn primary big" disabled={busy}>{busy ? 'Sending…' : 'Ask for a pilot'}</button>
              <p role="alert" className="t-error">{msg}</p>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
