// Teacher account: sign in, create an account, one-time setup, and the profile page.
import React, { useState } from 'react';
import { enterDemo, isDemo, leaveDemo } from '../../lib/demoMode.js';
import { DEMO_SCHOOL } from '../../lib/demoData.js';
import { toast, confirmDialog } from '../../ui/feedback.jsx';
import { BOARDS } from '../util.js';

/** A label, an input and its own error, in red, right under it. */
export function Field({ label, hint, error, id, children }) {
  return (
    <div className={`f-field${error ? ' has-error' : ''}`}>
      <label htmlFor={id}>{label}</label>
      {hint && <p className="f-hint" id={`${id}-hint`}>{hint}</p>}
      {children}
      {error && <p className="f-error" id={`${id}-err`} role="alert">{error}</p>}
    </div>
  );
}
const described = (id, hint, error) => [hint && `${id}-hint`, error && `${id}-err`].filter(Boolean).join(' ') || undefined;

export function SignIn({ store, onDone }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [creating, setCreating] = useState(false);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const local = store.mode === 'local';
  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!local && !/^\S+@\S+\.\S+$/.test(email)) errs.email = 'Enter your email, like name@school.in.';
    if (!local && creating && password.length < 8) errs.password = 'Use at least 8 characters.';
    if (!local && !creating && !password) errs.password = 'Enter your password.';
    setErrors(errs);
    if (Object.keys(errs).length) {
      setTimeout(() => document.querySelector('[aria-invalid="true"]')?.focus(), 0);
      return;
    }
    setBusy(true);
    try {
      if (creating) await store.signUp(email, password);
      else await store.signIn(email, password);
      toast(creating ? 'Account created.' : 'Signed in.');
      onDone();
    } catch (err) {
      setErrors({ form: err.message });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="a-wrap">
      <section className={`a-card${creating ? ' is-create' : ''}`} aria-labelledby="signin-h">
        <p className="a-kicker">{creating ? 'New here' : 'Teachers'}</p>
        <h1 id="signin-h">{creating ? 'Create your teacher account' : 'Sign in'}</h1>
        <p className="a-lead">
          {local ? 'This copy has no school server, so everything stays in this browser. Any email works.'
            : creating ? 'One account per teacher. You will set up your school next.' : 'Welcome back. Sign in to see your classes and tests.'}
        </p>
        <form className="a-form" onSubmit={submit} noValidate>
          <Field label="Email" id="a-email" error={errors.email}>
            <input id="a-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email"
              aria-invalid={!!errors.email} aria-describedby={described('a-email', null, errors.email)} />
          </Field>
          {!local && (
            <Field label="Password" id="a-pass" hint={creating ? 'At least 8 characters.' : null} error={errors.password}>
              <input id="a-pass" type="password" value={password} onChange={(e) => setPassword(e.target.value)}
                autoComplete={creating ? 'new-password' : 'current-password'} aria-invalid={!!errors.password}
                aria-describedby={described('a-pass', creating, errors.password)} />
            </Field>
          )}
          {errors.form && <p className="f-error" role="alert">{errors.form}</p>}
          <button className="btn primary big a-submit" disabled={busy}>{busy ? 'Please wait…' : local ? 'Continue' : creating ? 'Create account' : 'Sign in'}</button>
        </form>
        {!local && (
          <p className="a-switch">
            {creating ? 'Already have an account?' : 'New to Awaaz Pariksha?'}{' '}
            <button type="button" className="ui-linkbtn" onClick={() => { setCreating(!creating); setErrors({}); }}>
              {creating ? 'Sign in' : 'Create an account'}
            </button>
          </p>
        )}
      </section>
      <p className="a-demo">
        Just exploring?{' '}
        <button type="button" className="ui-linkbtn" disabled={busy} onClick={async () => { await enterDemo(); window.location.reload(); }}>
          Open the demo school
        </button>{' '}
        <span>(no account; sample class and test, saved in this browser only)</span>
      </p>
    </div>
  );
}

export function Onboard({ store, onDone }) {
  const [school, setSchool] = useState('');
  const [name, setName] = useState('');
  const [agree, setAgree] = useState(false);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!name.trim()) errs.name = 'Enter your name, as students and parents know you.';
    if (!school.trim()) errs.school = 'Enter your school or organisation’s name.';
    if (!agree) errs.agree = 'Please read and accept the privacy policy to continue.';
    setErrors(errs);
    if (Object.keys(errs).length) {
      setTimeout(() => document.querySelector('[aria-invalid="true"]')?.focus(), 0);
      return;
    }
    setBusy(true);
    try {
      await store.onboard({ schoolName: school.trim(), teacherName: name.trim() });
      toast('Your school is set up.');
      onDone();
    } catch (err) {
      setErrors({ form: err.message });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="a-wrap">
      <section className="a-card" aria-labelledby="onboard-h">
        <p className="a-kicker">One-time setup</p>
        <h1 id="onboard-h">About you</h1>
        <form className="a-form" onSubmit={submit} noValidate>
          <Field label="Your name" id="o-name" error={errors.name}>
            <input id="o-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" aria-invalid={!!errors.name} aria-describedby={described('o-name', null, errors.name)} />
          </Field>
          <Field label="School or organisation" id="o-school" hint="Your classes, tests and results belong to your school or organisation, so another teacher there can join later. Students never see this." error={errors.school}>
            <input id="o-school" value={school} onChange={(e) => setSchool(e.target.value)} autoComplete="organization" aria-invalid={!!errors.school} aria-describedby={described('o-school', true, errors.school)} />
          </Field>
          <div className={`f-check${errors.agree ? ' has-error' : ''}`}>
            <input id="o-agree" type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} aria-invalid={!!errors.agree} aria-describedby={errors.agree ? 'o-agree-err' : undefined} />
            <label htmlFor="o-agree">I have read the <a href="/privacy" target="_blank" rel="noreferrer">privacy policy</a>, and my school will get consent from each student’s parent or guardian.</label>
          </div>
          {errors.agree && <p className="f-error" id="o-agree-err" role="alert">{errors.agree}</p>}
          {errors.form && <p className="f-error" role="alert">{errors.form}</p>}
          <button className="btn primary big a-submit" disabled={busy}>{busy ? 'Setting up…' : 'Continue'}</button>
        </form>
        <p className="a-switch"><button type="button" className="ui-linkbtn" onClick={() => { setSchool(DEMO_SCHOOL); setName('Demo Teacher'); }}>Fill in sample names</button> (for trying it out)</p>
      </section>
    </div>
  );
}

export function Profile({ store, me, onSignOut, onSaved }) {
  const [name, setName] = useState(me.teacher.name);
  const [board, setBoard] = useState(() => localStorage.getItem('awaazPariksha.board') || 'CBSE');
  const [pw, setPw] = useState('');
  const [errors, setErrors] = useState({});
  const demo = isDemo();
  const saveName = async (e) => {
    e.preventDefault();
    if (!name.trim()) return setErrors({ name: 'Your name cannot be empty.' });
    try {
      await store.updateTeacher?.({ name: name.trim() });
      localStorage.setItem('awaazPariksha.board', board);
      setErrors({});
      toast('Profile saved.');
      onSaved?.();
    } catch (err) {
      setErrors({ name: err.message });
    }
    return undefined;
  };
  const savePw = async (e) => {
    e.preventDefault();
    if (pw.length < 8) return setErrors({ pw: 'Use at least 8 characters.' });
    try {
      await store.changePassword(pw);
      setPw('');
      setErrors({});
      toast('Password changed.');
    } catch (err) {
      setErrors({ pw: err.message });
    }
    return undefined;
  };
  return (
    <div className="p-grid">
      <section className="a-card" aria-labelledby="prof-h">
        <p className="a-kicker">Profile</p>
        <h1 id="prof-h">{me.teacher.name}</h1>
        <dl className="p-facts">
          <div><dt>School</dt><dd>{me.school?.name}</dd></div>
          <div><dt>Signed in as</dt><dd>{me.email || (demo ? 'Demo teacher' : '—')}</dd></div>
          <div><dt>Data</dt><dd>{store.mode === 'online' ? 'School server, India' : 'This browser only'}</dd></div>
        </dl>
        <form className="a-form" onSubmit={saveName} noValidate>
          <Field label="Your name" id="p-name" error={errors.name}>
            <input id="p-name" value={name} onChange={(e) => setName(e.target.value)} aria-invalid={!!errors.name} />
          </Field>
          <Field label="Usual board" id="p-board" hint="Used as the default when you draft a paper.">
            <select id="p-board" value={board} onChange={(e) => setBoard(e.target.value)}>{BOARDS.map((b) => <option key={b}>{b}</option>)}</select>
          </Field>
          <button className="btn primary">Save</button>
        </form>
      </section>
      <section className="a-card" aria-labelledby="sec-h">
        <h2 id="sec-h">Account</h2>
        {store.mode === 'online' && !demo && (
          <form className="a-form" onSubmit={savePw} noValidate>
            <Field label="New password" id="p-pw" hint="At least 8 characters." error={errors.pw}>
              <input id="p-pw" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} aria-invalid={!!errors.pw} />
            </Field>
            <button className="btn">Change password</button>
          </form>
        )}
        <p><a href="/privacy">Privacy policy</a></p>
        <div className="t-row">
          <button type="button" className="btn" onClick={async () => {
            if (demo) {
              if (await confirmDialog({ title: 'Leave the demo?', body: 'You will go back to the sign-in page. The demo stays in this browser.', confirm: 'Leave demo' })) {
                leaveDemo();
                window.location.reload();
              }
              return;
            }
            onSignOut();
          }}>{demo ? 'Leave the demo' : 'Sign out'}</button>
        </div>
      </section>
    </div>
  );
}
