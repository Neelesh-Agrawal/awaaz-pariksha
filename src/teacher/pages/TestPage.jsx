// Review, edit, approve and publish one test. Paper details sit in one strip; each question is a
// card, and its marking guide (points, model answer, chapter, concept) folds away. A published
// paper is shown as plain text, not as locked form fields. Every action says what happened.
// Publishing also makes versions in Hindi, Tamil, Malayalam, Telugu and Kannada, so each student hears the paper in the
// language they chose. Voice: "publish this test" / "unpublish" arrive as an 'awaaz:teacher' event.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { validatePaper } from '../../../shared/paperAgent.js';
import { OPTION_LETTERS } from '../../data/questions.js';
import { toast, confirmDialog } from '../../ui/feedback.jsx';
import { className, go, spacedCode, KINDS, kindOf, kindLabel, dueText } from '../util.js';

const blankQuestion = () => ({ type: 'text', text: '', marks: 2, chapter: '', concept: '', options: [], answer_index: -1, rubric: [{ point: '', marks: 2 }], model_answer: '' });
const LANG_LABEL = { 'hi-IN': 'Hindi', 'ta-IN': 'Tamil', 'ml-IN': 'Malayalam', 'te-IN': 'Telugu', 'kn-IN': 'Kannada' };

export default function TestPage({ store, id, reload }) {
  const [t, setT] = useState(null);
  const [classes, setClasses] = useState([]);
  const [dirty, setDirty] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState('');
  const [taken, setTaken] = useState(0); // students who already submitted this test
  useEffect(() => {
    Promise.all([store.getTest(id), store.listClasses(), store.listAttempts ? store.listAttempts() : []])
      .then(([test, cs, atts]) => {
        setT(test || false);
        setClasses(cs);
        setTaken(atts.filter((a) => a.test_id === id && a.submitted_at).length);
      })
      .catch((e) => toast(e.message, 'error'));
  }, [store, id]);
  const check = useMemo(() => (t ? validatePaper({ questions: t.questions }, { totalMarks: t.total_marks }) : null), [t]);
  const voiceAct = useRef(null);
  useEffect(() => {
    const on = (e) => voiceAct.current?.(e.detail);
    window.addEventListener('awaaz:teacher', on);
    return () => window.removeEventListener('awaaz:teacher', on);
  }, []);
  // Leaving with unsaved edits: the browser asks first.
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  // Voice commands for this page (before any early return).
  const voicePage = useRef(null);
  useEffect(() => {
    const on = (e) => {
      if (e.detail.type !== 'tp') return;
      e.detail.handled = true;
      if (!voicePage.current) return e.detail.done('The test is still loading. Try again.');
      voicePage.current(e.detail).then(e.detail.done, (err) => e.detail.done(err.message));
    };
    window.addEventListener('awaaz:page', on);
    return () => window.removeEventListener('awaaz:page', on);
  }, []);
  if (t === null) return <p className="muted">Loading…</p>;
  if (!t) return <p>Test not found. <a href="/teacher/tests">Back to tests</a></p>;
  const published = t.status === 'published';
  const edit = (patch) => {
    setT({ ...t, ...patch });
    setDirty(true);
  };
  const editQ = (k, patch) => edit({ questions: t.questions.map((q, i) => (i === k ? { ...q, ...patch } : q)) });
  const total = t.questions.reduce((a, q) => a + (Number(q.marks) || 0), 0);
  const cls = classes.find((c) => c.id === t.class_id);

  const run = async (what, fn) => {
    setBusy(what);
    try {
      await fn();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy('');
    }
  };
  const save = async () => {
    const saved = await store.saveTest({ ...t, warnings: check.warnings, total_marks: Number(t.total_marks) || total });
    setT(saved);
    setDirty(false);
    return saved;
  };
  const translate = async (questions) => {
    try {
      const r = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ questions: questions.map((q) => ({ text: q.text, options: q.type === 'mcq' ? q.options : [] })), to: Object.keys(LANG_LABEL) }),
      });
      const d = await r.json();
      return d.translations || {};
    } catch {
      return {};
    }
  };
  const publish = () =>
    run('publish', async () => {
      if (!t.questions.length) return toast('Add at least one question first.', 'error');
      const visual = check.warnings.filter((w) => w.kind === 'visual').length;
      const others = check.warnings.length - visual;
      if (visual || others) {
        const ok = await confirmDialog({
          title: 'Publish with things to check?',
          body: visual
            ? `${visual} ${visual === 1 ? 'question may need' : 'questions may need'} eyes to answer (a picture, map or diagram). A blind student cannot answer it.`
            : `There ${others === 1 ? 'is 1 thing' : `are ${others} things`} to check, listed at the top.`,
          confirm: 'Publish anyway',
          cancel: 'Go back and fix',
        });
        if (!ok) return undefined;
      }
      const saved = await save();
      toast('Publishing… making the Hindi, Tamil, Malayalam, Telugu and Kannada versions.', 'info');
      const translations = await translate(saved.questions);
      const withTr = await store.saveTest({ id: saved.id, translations });
      const code = await store.publishTest(withTr.id);
      setT(await store.getTest(saved.id));
      toast(`Published. Test code ${spacedCode(code)}.`);
      reload?.();
      setTimeout(() => document.getElementById('share-h')?.focus(), 50);
      return undefined;
    });
  const unpublish = async () => {
    if (taken) {
      const ok = await confirmDialog({
        title: `${taken} ${taken === 1 ? 'student has' : 'students have'} already taken this test`,
        body: 'You can fix the wording of questions. Adding or removing questions is blocked, because their answers and marks belong to these questions. To change the paper, make a new test instead.',
        confirm: 'Unpublish to fix wording',
      });
      if (!ok) return;
    }
    doUnpublish();
  };
  const doUnpublish = () =>
    run('unpublish', async () => {
      await store.unpublishTest(t.id);
      setT(await store.getTest(t.id));
      toast('Unpublished. You can edit now; the code stays the same.');
      reload?.();
    });
  const saveDraft = () =>
    run('save', async () => {
      await save();
      toast('Draft saved.');
    });
  const remove = async () => {
    const ok = await confirmDialog({ title: 'Delete this test?', body: `“${t.title || 'Untitled test'}” and its questions are deleted. This cannot be undone.`, confirm: 'Delete test', danger: true });
    if (!ok) return;
    run('delete', async () => {
      await store.deleteTest(t.id);
      setDirty(false);
      toast('Test deleted.');
      reload?.();
      go('/tests');
    });
  };
  const setPractice = async (on) => {
    if (on) {
      const ok = await confirmDialog({ title: 'Open this paper for practice?', body: 'Students of this class will see it in Practice. Do this after the test is over, or for a practice paper. Answers and marking points stay hidden.', confirm: 'Open for practice' });
      if (!ok) return;
    }
    run('practice', async () => {
      setT(await store.saveTest({ id: t.id, practice: on }));
      toast(on ? 'Students can now practise with this paper.' : 'Practice with this paper is off.');
    });
  };
  // Questions with no usable marking guide (typical after uploading a paper).
  const needsGuide = (q) => (q.type === 'mcq' ? q.answer_index < 0 : !q.rubric.some((r) => String(r.point || '').trim()));
  const missing = t.questions.filter(needsGuide).length;
  const writeGuides = () =>
    run('guide', async () => {
      const r = await fetch('/api/paper', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ guide: { questions: t.questions, subject: t.subject, board: t.board, className: cls ? className(cls) : '' } }) });
      const d = await r.json();
      if (!r.ok || d.error) throw new Error(d.error || `The AI service answered ${r.status}.`);
      let n = 0;
      const questions = t.questions.map((q, k) => {
        const g = d.guides?.[k];
        if (!g || !needsGuide(q)) return q; // never overwrite a guide the teacher already has
        n++;
        return { ...q, rubric: g.rubric.length ? g.rubric : q.rubric, model_answer: q.model_answer || g.model_answer, answer_index: q.type === 'mcq' ? g.answer_index : q.answer_index, concept: q.concept || g.concept };
      });
      edit({ questions });
      toast(`Marking guides written for ${n} ${n === 1 ? 'question' : 'questions'}. Check each one, then save.`);
      if (d.warnings?.length) toast(d.warnings.map((w) => w.message).join(' '), 'info');
    });
  const redraft = async () => {
    const ok = await confirmDialog({ title: 'Replace all questions with a new draft?', body: 'Your edits to this paper will be lost.', confirm: 'Make a new draft', danger: true });
    if (!ok) return;
    run('redo', async () => {
      const r = await fetch('/api/paper', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ input: { ...t.request, note } }) });
      const d = await r.json();
      if (!r.ok || d.error) throw new Error(d.error || `The AI service answered ${r.status}.`);
      setT(await store.saveTest({ ...t, title: d.title || t.title, questions: d.questions, warnings: d.warnings }));
      setDirty(false);
      toast(`New draft: ${d.questions.length} questions.`);
    });
  };
  // ── by voice: test-page commands (testPageCommand). Each change is saved at once. ──
  voicePage.current = async (cmd) => {
    const qs = t.questions;
    const say = (x) => x;
    const n = cmd.n === -1 ? qs.length : cmd.n;
    const at = n != null ? n - 1 : null;
    const editing = !['read', 'summary', 'save', 'redraft'].includes(cmd.op);
    if (editing && published) return say('This test is published, so its questions are locked. Say unpublish, then try again.');
    if (['add', 'remove', 'type'].includes(cmd.op) && taken) return say(`${taken} ${taken === 1 ? 'student has' : 'students have'} taken this test, so questions cannot be added, removed or changed in type. Make a new test instead.`);
    if (at != null && (at < 0 || at >= qs.length)) return say(`There is no question ${n}. This paper has ${qs.length} ${qs.length === 1 ? 'question' : 'questions'}.`);
    const sumOf = (list) => list.reduce((a2, q) => a2 + (Number(q.marks) || 0), 0);
    const keep = async (patch) => {
      const next = { ...t, ...patch };
      if (patch.questions) next.total_marks = sumOf(patch.questions);
      setT(next);
      const saved = await store.saveTest({ ...next, warnings: validatePaper({ questions: next.questions }, { totalMarks: next.total_marks }).warnings });
      setT(saved);
      setDirty(false);
      return saved;
    };
    const setQ = (i, patch) => qs.map((q, k) => (k === i ? { ...q, ...patch } : q));
    if (cmd.op === 'add') {
      const fresh = Array.from({ length: Math.max(1, Math.min(10, cmd.count || 1)) }, () => {
        const q = blankQuestion();
        return cmd.kind === 'mcq' ? { ...q, type: 'mcq', options: ['', '', '', ''], rubric: [] } : q;
      });
      if (cmd.text) fresh[0] = { ...fresh[0], text: cmd.text.charAt(0).toUpperCase() + cmd.text.slice(1).replace(/([^?.!])$/, '$1?') };
      await keep({ questions: [...qs, ...fresh] });
      const first = qs.length + 1;
      setTimeout(() => document.getElementById(`q-${first - 1}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 100);
      toast(`Question ${first}${fresh.length > 1 ? ` to ${first + fresh.length - 1}` : ''} added.`);
      return fresh.length > 1
        ? `Added questions ${first} to ${first + fresh.length - 1}. Say question ${first} should be, then the question.`
        : cmd.text ? `Question ${first} added: ${fresh[0].text} It is worth ${fresh[0].marks} marks. Say a different number of marks, or write the marking guides with AI.`
          : `Question ${first} added. Say question ${first} should be, then the question. Or type it.`;
    }
    if (cmd.op === 'remove') {
      await keep({ questions: qs.filter((_, k) => k !== at) });
      toast(`Question ${n} removed.`);
      return `Removed question ${n}. The paper now has ${qs.length - 1} questions.`;
    }
    if (cmd.op === 'marks') {
      const q = qs[at];
      const rubric = q.rubric.length === 1 || q.type === 'mcq' ? q.rubric.map((r) => ({ ...r, marks: cmd.marks })) : q.rubric;
      const list = setQ(at, { marks: cmd.marks, rubric });
      await keep({ questions: list });
      const off = q.type !== 'mcq' && rubric.length > 1 && rubric.reduce((a2, r) => a2 + (Number(r.marks) || 0), 0) !== cmd.marks;
      return `Question ${n} is now worth ${cmd.marks} marks. The paper totals ${sumOf(list)}.${off ? ' Its marking points no longer add up: say write the marking guides with AI, or fix them on screen.' : ''}`;
    }
    if (cmd.op === 'type') {
      const q = qs[at];
      const patch = cmd.kind === 'mcq' ? { type: 'mcq', options: q.options.length ? q.options : ['', '', '', ''] } : { type: 'text', options: [], answer_index: -1 };
      await keep({ questions: setQ(at, patch) });
      return cmd.kind === 'mcq' ? `Question ${n} is now multiple choice. Say option A of question ${n} is, then the text, for each option, and then the correct answer.` : `Question ${n} is now a spoken answer.`;
    }
    if (cmd.op === 'answer') {
      const q = qs[at];
      if (q.type !== 'mcq') return `Question ${n} is not multiple choice. Say make question ${n} multiple choice first.`;
      const letter = 'ABCD'[cmd.index];
      await keep({ questions: setQ(at, { answer_index: cmd.index, rubric: [{ point: `Chooses ${letter}${q.options[cmd.index] ? `: ${q.options[cmd.index]}` : ''}`, marks: q.marks }] }) });
      return `The correct answer for question ${n} is ${letter}${q.options[cmd.index] ? `, ${q.options[cmd.index]}` : ''}.`;
    }
    if (cmd.op === 'option') {
      const q = qs[at];
      if (q.type !== 'mcq') return `Question ${n} is not multiple choice.`;
      const options = [...(q.options.length ? q.options : ['', '', '', ''])];
      options[cmd.index] = cmd.text.charAt(0).toUpperCase() + cmd.text.slice(1);
      await keep({ questions: setQ(at, { options }) });
      return `Option ${'ABCD'[cmd.index]} of question ${n} is ${options[cmd.index]}.`;
    }
    if (cmd.op === 'text') {
      const text = cmd.text.charAt(0).toUpperCase() + cmd.text.slice(1).replace(/([^?.!])$/, '$1?');
      await keep({ questions: setQ(at, { text }) });
      return `Question ${n} is now: ${text}`;
    }
    if (cmd.op === 'read') {
      const q = qs[at];
      return `Question ${n}, ${q.marks} marks: ${q.text || 'no text yet'}${q.type === 'mcq' ? ` Options: ${q.options.map((o, k) => `${'ABCD'[k]}, ${o || 'empty'}`).join('; ')}.${q.answer_index >= 0 ? ` Correct: ${'ABCD'[q.answer_index]}.` : ' No correct option yet.'}` : ''}`;
    }
    if (cmd.op === 'summary') {
      const missing = qs.filter((q) => (q.type === 'mcq' ? q.answer_index < 0 : !q.rubric.some((r) => String(r.point || '').trim()))).length;
      return `${t.title || 'This test'}: ${qs.length} questions, ${sumOf(qs)} marks${t.duration_min ? `, ${t.duration_min} minutes` : ''}. ${published ? `Published, code ${spacedCode(t.code)}.` : 'Not published yet.'}${missing ? ` ${missing} ${missing === 1 ? 'question needs' : 'questions need'} a marking guide.` : ''}`;
    }
    if (cmd.op === 'title') {
      const title = cmd.text.replace(/\b[a-z]/g, (c) => c.toUpperCase());
      await keep({ title });
      return `The test is now called ${title}.`;
    }
    if (cmd.op === 'time') {
      await keep({ duration_min: cmd.minutes });
      return `Time set to ${cmd.minutes} minutes, plus compensatory time.`;
    }
    if (cmd.op === 'class') {
      const c = classes.find((x) => Number((`${x.name}`.match(/\d+/) || [])[0]) === cmd.ref.num && (!cmd.ref.section || String(x.section).toUpperCase() === cmd.ref.section));
      if (!c) return `There is no Class ${cmd.ref.num}${cmd.ref.section ? ` ${cmd.ref.section}` : ''}. Create it first.`;
      await keep({ class_id: c.id });
      return `This test is now for ${className(c)}.`;
    }
    if (cmd.op === 'guides') {
      if (!missing) return 'Every question already has a marking guide.';
      writeGuides();
      return `Writing marking guides for ${missing} ${missing === 1 ? 'question' : 'questions'}. This takes a few seconds.`;
    }
    if (cmd.op === 'save') {
      if (published) return 'This test is published; there is nothing to save.';
      await save();
      toast('Saved.');
      return 'Saved.';
    }
    if (cmd.op === 'redraft') return 'To replace every question with a new AI draft, press Make a new draft at the bottom of the page. I will not throw your questions away by voice.';
    return '';
  };
  voiceAct.current = (what) => {
    if (what === 'publish' && !published && t.questions.length) publish();
    if (what === 'unpublish' && published) unpublish();
  };
  const langs = Object.keys(t.translations || {}).filter((l) => LANG_LABEL[l]);

  return (
    <>
      <a className="ui-back" href="/teacher/tests">← All tests</a>
      <header className="tp2-head">
        <div className="tp2-titlewrap">
          <div className="tp2-pills">
            <span className={`tl-status ${published ? 'is-live' : 'is-draft'}`}>{published ? 'Published' : 'Draft'}</span>
            {!published && dirty && <span className="tp-dirty" role="status">Unsaved changes</span>}
          </div>
          {published ? (
            <h1 className="tp2-title">{t.title || 'Untitled test'}</h1>
          ) : (
            <>
              <label className="sr-only" htmlFor="tp-title-in">Test title</label>
              <textarea id="tp-title-in" className="tp2-title-in" rows={1} value={t.title} onChange={(e) => edit({ title: e.target.value.replace(/\n/g, ' ') })} placeholder="Untitled test" />
            </>
          )}
        </div>
        <div className="tp-actions">
          {!published ? (
            <>
              <button type="button" className="btn" disabled={!dirty || !!busy} onClick={saveDraft}>{busy === 'save' ? 'Saving…' : 'Save draft'}</button>
              <button type="button" className="btn primary" disabled={!t.questions.length || !!busy} onClick={publish}>{busy === 'publish' ? 'Publishing…' : 'Approve and publish'}</button>
            </>
          ) : (
            <button type="button" className="btn" disabled={!!busy} onClick={unpublish}>Unpublish to edit</button>
          )}
        </div>
      </header>

      <section className="tp2-facts" aria-label="Paper details">
        <div className="tp2-fact">
          <span className="tp2-k">Class</span>
          {published ? <span className="tp2-v">{className(cls) || 'No class'}</span> : (
            <select aria-label="Class" value={t.class_id || ''} onChange={(e) => edit({ class_id: e.target.value || null })}>
              <option value="">No class</option>
              {classes.map((c) => <option key={c.id} value={c.id}>{className(c)}</option>)}
            </select>
          )}
        </div>
        <div className="tp2-fact">
          <span className="tp2-k">Type</span>
          {published ? <span className="tp2-v">{kindLabel(t)}</span> : (
            <select aria-label="Type of work" value={kindOf(t)} onChange={(e) => edit({ kind: e.target.value, ...(e.target.value === 'practice' ? { practice: true } : {}), ...(['homework', 'practice'].includes(e.target.value) ? { duration_min: 0 } : {}) })}>
              {KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}
            </select>
          )}
          {['homework', 'assessment'].includes(kindOf(t)) && (published
            ? <small className="tp2-sub">{t.due_at ? dueText(t.due_at) : 'No due date'}</small>
            : <label className="tp2-sub tp2-due">Due <input type="date" aria-label="Due date" value={t.due_at || ''} onChange={(e) => edit({ due_at: e.target.value || null })} /></label>)}
        </div>
        <div className="tp2-fact">
          <span className="tp2-k">Subject</span>
          {published ? <span className="tp2-v">{t.subject || '—'}</span> : <input aria-label="Subject" value={t.subject} onChange={(e) => edit({ subject: e.target.value })} placeholder="e.g. Science" />}
        </div>
        <div className="tp2-fact">
          <span className="tp2-k">Questions</span>
          <span className="tp2-v">{t.questions.length}<small>{t.questions.filter((q) => q.type === 'mcq').length ? ` · ${t.questions.filter((q) => q.type === 'mcq').length} multiple choice` : ''}</small></span>
        </div>
        <div className={`tp2-fact${Number(t.total_marks) && Number(t.total_marks) !== total ? ' is-off' : ''}`}>
          <span className="tp2-k">Total marks</span>
          {published ? <span className="tp2-v">{t.total_marks || total}</span> : <input aria-label="Total marks" type="number" min={0} max={200} value={t.total_marks} onChange={(e) => edit({ total_marks: Number(e.target.value) })} />}
          <small className="tp2-sub">{Number(t.total_marks) && Number(t.total_marks) !== total ? `Questions add up to ${total}` : 'Questions add up ✓'}</small>
        </div>
        <div className="tp2-fact">
          <span className="tp2-k">Time</span>
          {published ? <span className="tp2-v">{t.duration_min ? `${t.duration_min} min` : 'No limit'}</span> : (
            <span className="tp2-inline"><input aria-label="Time in minutes" type="number" min={0} max={600} value={t.duration_min} onChange={(e) => edit({ duration_min: Number(e.target.value) })} /> min</span>
          )}
        </div>
        <div className="tp2-fact">
          <span className="tp2-k">Extra time</span>
          {published ? <span className="tp2-v">{t.extra_time !== false ? '20 min per hour' : 'Off'}</span> : (
            <label className="tp2-inline"><input type="checkbox" checked={t.extra_time !== false} onChange={(e) => edit({ extra_time: e.target.checked })} /> 20 min/hour</label>
          )}
        </div>
      </section>

      {published && (
        <p className="tp-readonly" role="note">
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>
          Published, so the questions are read-only. Use “Unpublish to edit” to change them.
        </p>
      )}
      {published && (
        <section className="tp-share" aria-labelledby="share-h">
          <div>
            <h2 id="share-h" tabIndex={-1}>Students join with</h2>
            <p className="tp-code">{spacedCode(t.code)}</p>
            <p className="muted small">They say or type this code{langs.length ? `, and hear the paper in English${langs.map((l) => `, ${LANG_LABEL[l]}`).join('')}` : ''}.</p>
          </div>
          <div className="tp-switch">
            <button type="button" role="switch" aria-checked={!!t.practice} className="switch" disabled={busy === 'practice'} onClick={() => setPractice(!t.practice)}>
              <span className="switch-knob" aria-hidden="true" />
            </button>
            <div>
              <p className="tp-switch-label">Open for practice</p>
              <p className="muted small">{t.practice ? 'Students of this class see it in Practice.' : 'Off: only this test uses it.'}</p>
            </div>
          </div>
        </section>
      )}

      {!published && missing > 0 && (
        <section className="tp-aiguide" aria-labelledby="aig-h">
          <div>
            <h2 id="aig-h">{missing} {missing === 1 ? 'question has' : 'questions have'} no marking guide yet</h2>
            <p className="muted small">The AI writes marking points, a model answer and the correct option. It never changes your questions, and guides you already wrote are kept.</p>
          </div>
          <button type="button" className="btn primary" disabled={!!busy || !t.questions.length} onClick={writeGuides}>{busy === 'guide' ? 'Writing…' : 'Write marking guides with AI'}</button>
        </section>
      )}
      {check.warnings.length > 0 && (
        <section className="tp-warn" aria-labelledby="warn-h">
          <h2 id="warn-h">{check.warnings.length} {check.warnings.length === 1 ? 'thing' : 'things'} to check before publishing</h2>
          <ul>
            {check.warnings.map((w, i) => (
              <li key={i} className={w.kind === 'visual' ? 'is-visual' : ''}>
                {Number.isInteger(w.q) ? (
                  <a href={`#q-card-${w.q}`} onClick={(e) => { e.preventDefault(); const el = document.getElementById(`q-${w.q}`); el?.scrollIntoView({ behavior: 'smooth', block: 'center' }); el?.focus({ preventScroll: true }); }}>{w.message}</a>
                ) : w.message}
              </li>
            ))}
          </ul>
          <p className="muted small">Each one is also marked on its question below.</p>
        </section>
      )}


      <div className="tp2-qbar">
        <h2>Questions</h2>
        <span>{t.questions.length} {t.questions.length === 1 ? 'question' : 'questions'} · {total} marks</span>
      </div>
      <ol className="tp2-list">
        {t.questions.map((q, k) => {
          const visual = check.warnings.some((w) => w.q === k && w.kind === 'visual');
          const qWarn = check.warnings.filter((w) => w.q === k && w.kind !== 'visual');
          const sum = q.rubric.reduce((a2, r) => a2 + (Number(r.marks) || 0), 0);
          const sumOk = sum === Number(q.marks);
          const points = q.rubric.filter((r) => String(r.point || '').trim());
          const guideTodo = q.type === 'mcq' ? q.answer_index < 0 : !points.length;
          const mcq = q.type === 'mcq';
          return (
            <li key={k} id={`q-card-${k}`} className={`tp2-q${visual ? ' is-visual' : ''}${qWarn.length ? ' has-warn' : ''}`}>
              <fieldset disabled={published}>
                <legend className="sr-only">Question {k + 1}</legend>
                <div className="tp2-q-head">
                  <span className="tp2-n" aria-hidden="true">Q{k + 1}</span>
                  {published ? (
                    <span className={`tp2-chip${mcq ? ' is-mcq' : ''}`}>{mcq ? 'Multiple choice' : 'Spoken answer'}</span>
                  ) : (
                    <>
                      <label className="sr-only" htmlFor={`qt-${k}`}>Type of question {k + 1}</label>
                      <select id={`qt-${k}`} className={`tp2-chip tp2-chip-sel${mcq ? ' is-mcq' : ''}`} value={q.type} disabled={taken > 0} onChange={(e) => editQ(k, e.target.value === 'mcq' ? { type: 'mcq', options: q.options.length ? q.options : ['', '', '', ''] } : { type: 'text', options: [], answer_index: -1 })}>
                        <option value="text">Spoken answer</option>
                        <option value="mcq">Multiple choice</option>
                      </select>
                    </>
                  )}
                  {q.concept && <span className="tp2-concept" title="Concept tested">{q.concept}</span>}
                  <span className="tp2-marks">
                    {published ? <><b>{q.marks}</b> {Number(q.marks) === 1 ? 'mark' : 'marks'}</> : (
                      <label><input type="number" min={0} step={0.5} value={q.marks} onChange={(e) => editQ(k, { marks: Number(e.target.value) })} aria-label={`Marks for question ${k + 1}`} /> marks</label>
                    )}
                  </span>
                </div>

                {published ? (
                  <p id={`q-${k}`} className="tp2-qtext" tabIndex={-1}>{q.text || <i>No question text</i>}</p>
                ) : (
                  <>
                    <label className="sr-only" htmlFor={`q-${k}`}>Question {k + 1}, read aloud to the student</label>
                    <textarea id={`q-${k}`} className="tp2-qtext-in" rows={2} value={q.text} onChange={(e) => editQ(k, { text: e.target.value })} placeholder="Type the question, as it should be read aloud" />
                  </>
                )}
                {visual && <p className="tp-inline-warn" role="note">Needs eyes to answer: rewrite it so it can be heard, as boards do for blind students.</p>}
                {qWarn.map((w, i) => <p key={i} className="tp-inline-warn" role="note">{w.message}</p>)}

                {mcq && (published ? (
                  <ul className="tp2-opts" aria-label={`Options for question ${k + 1}`}>
                    {q.options.map((o, j) => (
                      <li key={j} className={q.answer_index === j ? 'is-right' : ''}>
                        <span className="tp2-letter">{OPTION_LETTERS[j]}</span>
                        <span className="tp2-opt-t">{o}</span>
                        {q.answer_index === j && <span className="tp2-right">Correct</span>}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="tp-opts tp2-opts-edit" role="radiogroup" aria-label={`Options for question ${k + 1}. Choose the correct one.`}>
                    {q.options.map((o, j) => (
                      <div key={j} className={`tp-opt${q.answer_index === j ? ' is-right' : ''}`}>
                        <input type="radio" id={`ans-${k}-${j}`} name={`ans-${k}`} checked={q.answer_index === j} onChange={() => editQ(k, { answer_index: j })} aria-label={`Option ${OPTION_LETTERS[j]} is correct`} />
                        <label htmlFor={`ans-${k}-${j}`} className="tp-opt-letter">{OPTION_LETTERS[j]}</label>
                        <input className="tp-opt-text" value={o} aria-label={`Option ${OPTION_LETTERS[j]}`} onChange={(e) => editQ(k, { options: q.options.map((x, i) => (i === j ? e.target.value : x)) })} />
                      </div>
                    ))}
                    <p className="muted small">Select the circle next to the correct option.</p>
                  </div>
                ))}

                {!mcq && (
                  <details className="tp2-guide" open={!published && guideTodo}>
                    <summary>
                      <span className="tp2-guide-t">Marking guide</span>
                      <span className="tp2-guide-m">{points.length ? `${points.length} ${points.length === 1 ? 'point' : 'points'}` : 'No points yet'}{q.model_answer ? ' · model answer' : ''}</span>
                      <span className={`tp2-sum${sumOk ? ' ok' : ' off'}`}>{sumOk ? `Adds up to ${sum}` : `${sum} of ${q.marks}`}</span>
                    </summary>
                    {published ? (
                      <div className="tp2-guide-in">
                        <ol className="tp2-points">
                          {points.map((r, j) => <li key={j}><span>{r.point}</span><b>{r.marks}</b></li>)}
                        </ol>
                        {q.model_answer && <div className="tp2-model"><span className="tp2-k">Model answer</span><p>{q.model_answer}</p></div>}
                        {(q.chapter || q.concept) && <p className="tp2-tags">{q.chapter && <>Chapter: <b>{q.chapter}</b></>}{q.chapter && q.concept && ' · '}{q.concept && <>Concept: <b>{q.concept}</b></>}</p>}
                      </div>
                    ) : (
                      <div className="tp2-guide-in">
                        <p className="tp2-guide-tip">One point per mark: a {Number(q.marks) || 1}-mark answer needs {Number(q.marks) || 1} different, relevant {Number(q.marks) === 1 ? 'idea' : 'ideas'}. The guide is a guide: the AI marks by meaning, counts an idea said twice only once, and can suggest a correct idea you did not list. You decide every mark.</p>
                        {q.rubric.map((r, j) => (
                          <div key={j} className="tp-point">
                            <input value={r.point} placeholder="What a good answer says" aria-label={`Marking point ${j + 1}`} onChange={(e) => editQ(k, { rubric: q.rubric.map((x, i) => (i === j ? { ...x, point: e.target.value } : x)) })} />
                            <input type="number" min={0} step={0.5} value={r.marks} aria-label={`Marks for point ${j + 1}`} onChange={(e) => editQ(k, { rubric: q.rubric.map((x, i) => (i === j ? { ...x, marks: Number(e.target.value) } : x)) })} />
                            <button type="button" className="c-remove" aria-label={`Remove point ${j + 1}`} onClick={() => editQ(k, { rubric: q.rubric.filter((_, i) => i !== j) })}>×</button>
                          </div>
                        ))}
                        <button type="button" className="tp-add-point" onClick={() => editQ(k, { rubric: [...q.rubric, { point: '', marks: 1 }] })}>+ Add a marking point</button>
                        <label className="f-field"><span>Model answer <span className="muted">(helps the AI suggest fair marks; students never see it)</span></span>
                          <textarea rows={3} value={q.model_answer} onChange={(e) => editQ(k, { model_answer: e.target.value })} />
                        </label>
                        <div className="tp-guide-row">
                          <label className="f-field"><span>Chapter</span><input value={q.chapter} onChange={(e) => editQ(k, { chapter: e.target.value })} /></label>
                          <label className="f-field"><span>Concept tested</span><input value={q.concept} onChange={(e) => editQ(k, { concept: e.target.value })} /></label>
                        </div>
                      </div>
                    )}
                  </details>
                )}
                {!published && !taken && (
                  <button type="button" className="tp-q-remove" onClick={async () => {
                    if (await confirmDialog({ title: `Remove question ${k + 1}?`, confirm: 'Remove', danger: true })) {
                      edit({ questions: t.questions.filter((_, i) => i !== k) });
                      toast(`Question ${k + 1} removed. Save the draft to keep this.`, 'info');
                    }
                  }}>Remove question</button>
                )}
              </fieldset>
            </li>
          );
        })}
      </ol>
      {!published && !taken && <button type="button" className="btn tp-add" onClick={() => edit({ questions: [...t.questions, blankQuestion()] })}>+ Add a question</button>}
      {!published && taken > 0 && <p className="tp-lock-note">{taken} {taken === 1 ? 'student has' : 'students have'} taken this test, so questions cannot be added or removed. Fix the wording only.</p>}

      {!published && !taken && t.source === 'ai' && t.request && (
        <details className="tp-details">
          <summary>Not right? Ask the AI for a new draft</summary>
          <div className="a-form">
            <label className="f-field"><span>What should change? (optional)</span><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Easier questions; more on chlorophyll" /></label>
            <button type="button" className="btn" disabled={!!busy} onClick={redraft}>{busy === 'redo' ? 'Drafting…' : 'Make a new draft'}</button>
          </div>
        </details>
      )}

      <div className="tp-danger">
        <button type="button" className="btn danger" disabled={!!busy} onClick={remove}>Delete test</button>
      </div>
    </>
  );
}
