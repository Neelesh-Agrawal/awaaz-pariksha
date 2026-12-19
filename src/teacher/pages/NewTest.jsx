// New test, in three short steps on one page: what to test, the shape of the paper, and how to
// make it (AI draft, upload, or type). No "language of the paper": students hear the paper in the
// language they choose; versions in other languages are made when the teacher publishes.
import React, { useEffect, useRef, useState } from 'react';
import { validatePaper, normalizePaperInput } from '../../../shared/paperAgent.js';
import { parsePaper } from '../../lib/paperParser.js';
import { fileToText } from '../../lib/pdfText.js';
import { DEMO_REQUEST } from '../../lib/demoData.js';
import { toast } from '../../ui/feedback.jsx';
import { Field } from './Account.jsx';
import { className, go, BOARDS, KINDS } from '../util.js';

export default function NewTest({ store }) {
  const [classes, setClasses] = useState([]);
  const [classId, setClassId] = useState('');
  const [subject, setSubject] = useState('');
  const [board, setBoard] = useState(() => localStorage.getItem('awaazPariksha.board') || 'CBSE');
  const [chapters, setChapters] = useState('');
  const [syllabus, setSyllabus] = useState('');
  const [showNotes, setShowNotes] = useState(false);
  const [written, setWritten] = useState(4);
  const [mcq, setMcq] = useState(2);
  const [marks, setMarks] = useState(20);
  const [kind, setKind] = useState(() => (KINDS.some((k) => k.key === new URLSearchParams(window.location.search).get('kind')) ? new URLSearchParams(window.location.search).get('kind') : 'test'));
  const [due, setDue] = useState('');
  const [minutes, setMinutes] = useState(() => (['homework', 'practice'].includes(new URLSearchParams(window.location.search).get('kind')) ? 0 : 30));
  const [ai, setAi] = useState(null);
  const [busy, setBusy] = useState('');
  const [errors, setErrors] = useState({});

  useEffect(() => {
    store.listClasses().then((cs) => {
      setClasses(cs);
      if (cs.length === 1) setClassId(cs[0].id);
    });
    fetch('/api/paper').then((r) => r.json()).then((d) => setAi(!!d.enabled)).catch(() => setAi(false));
  }, [store]);
  const cls = classes.find((c) => c.id === classId);

  const check = (needTopic) => {
    const e = {};
    if (!classId) e.classId = 'Choose the class that takes this test.';
    if (!subject.trim()) e.subject = 'Enter the subject, like Science.';
    if (needTopic && !chapters.trim() && !syllabus.trim()) e.chapters = 'Enter at least one chapter, so the AI knows what to test.';
    if (written + mcq < 1) e.count = 'Ask for at least one question.';
    setErrors(e);
    if (Object.keys(e).length) {
      toast('Please fix the fields marked in red.', 'error');
      document.querySelector('[aria-invalid="true"]')?.focus();
    }
    return !Object.keys(e).length;
  };

  const create = async (fields) => {
    const t = await store.saveTest({
      class_id: classId || null, subject, board, chapters, syllabus, language: 'en-IN',
      duration_min: Number(minutes) || 0, extra_time: true, total_marks: Number(marks) || 0,
      kind, due_at: ['homework', 'assessment'].includes(kind) && due ? due : null, practice: kind === 'practice', ...fields,
    });
    go(`/test/${t.id}`);
  };

  const draft = async () => {
    if (!check(true)) return;
    setBusy('ai');
    try {
      const input = normalizePaperInput({ board, className: cls ? cls.name : '', subject, chapters, syllabus, written, mcq, totalMarks: marks, language: 'en-IN' });
      const r = await fetch('/api/paper', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ input }) });
      const d = await r.json();
      if (!r.ok || d.error) throw new Error(d.error || `The AI service answered ${r.status}.`);
      toast(`Draft ready: ${d.questions.length} questions. Check each one before publishing.`);
      await create({ title: d.title || `${subject} test`, source: 'ai', questions: d.questions, warnings: d.warnings, request: input });
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy('');
    }
  };

  const upload = async (file) => {
    // Uploading needs nothing filled in: the paper has its own questions and marks. Class and
    // subject can be set on the next page, before publishing.
    if (!file) return;
    setErrors({});
    setBusy('pdf');
    try {
      const r = await fileToText(file);
      if (r.scanned) throw new Error(`${file.name} is a scanned image with no text. Use a PDF made from a typed document.`);
      const p = parsePaper(r.text);
      const questions = p.questions.map((q) => ({ type: q.type, text: q.text, marks: q.marks || 1, chapter: chapters, concept: '', options: q.options || [], answer_index: -1, rubric: [], model_answer: '' }));
      const checked = validatePaper({ questions });
      if (!questions.length) throw new Error(`No questions found in ${file.name}. Number each question (1., 2., Q1…) and try again, or type the paper.`);
      const sum = questions.reduce((n, q) => n + (Number(q.marks) || 0), 0);
      toast(`Found ${questions.length} questions in ${file.name}. Next: let the AI write the marking guides, check them, then publish.`);
      await create({ title: p.title || file.name.replace(/\.[^.]+$/, ''), source: 'pdf', questions: checked.questions, warnings: checked.warnings, duration_min: p.minutes || Number(minutes) || 0, total_marks: p.total || sum });
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy('');
    }
  };

  const typeIt = async () => {
    setErrors({});
    await create({ title: subject ? `${subject} test` : 'New test', source: 'typed', questions: [], warnings: [] });
  };

  const demoFill = () => {
    setSubject(DEMO_REQUEST.subject);
    setChapters(DEMO_REQUEST.chapters);
    setSyllabus(DEMO_REQUEST.syllabus);
    setShowNotes(true);
    setWritten(DEMO_REQUEST.written);
    setMcq(DEMO_REQUEST.mcq);
    setMarks(DEMO_REQUEST.totalMarks);
    setMinutes(30);
    const c8 = classes.find((c) => c.name === 'Class 8');
    if (c8) setClassId(c8.id);
    setErrors({});
  };

  const num = (setter, min, max) => (e) => setter(Math.max(min, Math.min(max, Number(e.target.value) || 0)));

  // ── by voice: the teacher dashboard's voice loop sends what was heard here (see newTestCommand) ──
  const voice = useRef(null);
  voice.current = { classId, subject, chapters, classes, written, mcq, marks, minutes, draft, typeIt, demoFill };
  const applyVoice = (cmd) => {
    const v = voice.current;
    const said = [];
    if (cmd.action === 'draft') {
      if (!v.classId || !v.subject || !v.chapters) return `Before drafting, say ${[!v.classId && 'the class', !v.subject && 'the subject', !v.chapters && 'the chapters'].filter(Boolean).join(', ')}.`;
      v.draft();
      return 'Drafting the paper with AI. This takes a few seconds.';
    }
    if (cmd.action === 'type') {
      v.typeIt();
      return 'Opening an empty paper.';
    }
    if (cmd.action === 'sample') {
      v.demoFill();
      return 'Sample filled in. Say draft it with AI.';
    }
    if (cmd.action === 'upload') return 'Choose the file with the Upload a paper button.';
    const p = cmd.patch || {};
    const next = { ...v };
    if (p.missingClass) said.push(`There is no ${p.missingClass} yet. Say create class, then its name, first`);
    if (p.classId) {
      setClassId(p.classId);
      next.classId = p.classId;
      said.push(className(v.classes.find((c) => c.id === p.classId)));
    }
    if (p.subject) { setSubject(p.subject); next.subject = p.subject; said.push(p.subject); }
    if (p.board) { setBoard(p.board); said.push(p.board); }
    if (p.chapters) { setChapters(p.chapters); next.chapters = p.chapters; said.push(`Chapters: ${p.chapters.replace(/;/g, ',')}`); }
    if (p.written != null) { setWritten(Math.max(0, Math.min(30, p.written))); said.push(`${p.written} written questions`); }
    if (p.mcq != null) { setMcq(Math.max(0, Math.min(30, p.mcq))); said.push(`${p.mcq} multiple choice`); }
    if (p.marks != null) { setMarks(Math.max(1, Math.min(200, p.marks))); said.push(`${p.marks} marks`); }
    if (p.minutes != null) { setMinutes(Math.max(0, Math.min(600, p.minutes))); said.push(`${p.minutes} minutes`); }
    setErrors({});
    const missing = [!next.classId && 'the class', !next.subject && 'the subject', !next.chapters && 'the chapters'].filter(Boolean);
    const tail = missing.length ? `Now say ${missing[0]}.` : 'Say draft it with AI when ready.';
    return `${said.join('. ')}. ${tail}`.replace(/^\. /, '');
  };
  const applyRef = useRef(applyVoice);
  applyRef.current = applyVoice;
  useEffect(() => {
    const on = (e) => {
      e.detail.handled = true;
      e.detail.done(applyRef.current(e.detail));
    };
    window.addEventListener('awaaz:newtest', on);
    return () => window.removeEventListener('awaaz:newtest', on);
  }, []);
  // A class named when the test was asked for ("new test for class 8 B").
  useEffect(() => {
    const pre = window.__awaazNewTest;
    if (pre?.classId && classes.some((c) => c.id === pre.classId)) {
      setClassId(pre.classId);
      window.__awaazNewTest = null;
    }
  }, [classes]);

  return (
    <>
      <a className="ui-back" href="/teacher/tests">← All work</a>
      <div className="c-head">
        <div>
          <h1>New {KINDS.find((k) => k.key === kind).label.toLowerCase()}</h1>
          <p className="muted">Three steps. Nothing reaches students until you check and publish it.</p>
        </div>
        <button type="button" className="ui-linkbtn" onClick={demoFill}>Fill in a sample</button>
      </div>

      <ol className="nt-steps">
        <li className="nt-step">
          <h2><span className="nt-n" aria-hidden="true">1</span>What to test</h2>
          <div className="nt-kinds" role="radiogroup" aria-label="Type of work">
            {KINDS.map((k) => (
              <button key={k.key} type="button" role="radio" aria-checked={kind === k.key} className={kind === k.key ? 'on' : ''}
                onClick={() => { setKind(k.key); if (k.key === 'homework' || k.key === 'practice') setMinutes(0); else if (!minutes) setMinutes(30); }}>
                <strong>{k.label}</strong>
                <small>{{ test: 'Timed, marked, results published', homework: 'No timer, with a due date', assessment: 'Marked, with a due date', practice: 'For practice: no timer, no results to publish' }[k.key]}</small>
              </button>
            ))}
          </div>
          {['homework', 'assessment'].includes(kind) && (
            <div className="nt-fields nt-due">
              <Field label="Due date (optional)" id="nt-due">
                <input id="nt-due" type="date" value={due} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setDue(e.target.value)} />
              </Field>
            </div>
          )}
          <div className="nt-fields">
            <Field label="Class" id="nt-class" error={errors.classId}>
              <select id="nt-class" value={classId} onChange={(e) => { setClassId(e.target.value); setErrors({}); }} aria-invalid={!!errors.classId} aria-describedby={errors.classId ? 'nt-class-err' : undefined}>
                <option value="">Choose a class</option>
                {classes.map((c) => <option key={c.id} value={c.id}>{className(c)}</option>)}
              </select>
            </Field>
            <Field label="Subject" id="nt-subject" error={errors.subject}>
              <input id="nt-subject" value={subject} onChange={(e) => { setSubject(e.target.value); setErrors({}); }} placeholder="Science" aria-invalid={!!errors.subject} aria-describedby={errors.subject ? 'nt-subject-err' : undefined} />
            </Field>
            <Field label="Board" id="nt-board">
              <select id="nt-board" value={board} onChange={(e) => setBoard(e.target.value)}>{BOARDS.map((b) => <option key={b}>{b}</option>)}</select>
            </Field>
          </div>
          <Field label="Chapters" id="nt-ch" hint="Separate chapters with a semicolon." error={errors.chapters}>
            <input id="nt-ch" value={chapters} onChange={(e) => { setChapters(e.target.value); setErrors({}); }} placeholder="Photosynthesis; Nutrition in plants" aria-invalid={!!errors.chapters} aria-describedby={['nt-ch-hint', errors.chapters && 'nt-ch-err'].filter(Boolean).join(' ')} />
          </Field>
          {showNotes ? (
            <Field label="Syllabus points or your notes (recommended)" id="nt-notes" hint="The AI uses only what you give here and the chapter names.">
              <textarea id="nt-notes" rows={5} value={syllabus} onChange={(e) => setSyllabus(e.target.value)} aria-describedby="nt-notes-hint" />
            </Field>
          ) : (
            <button type="button" className="ui-linkbtn" onClick={() => setShowNotes(true)}>+ Add syllabus points or notes (better questions)</button>
          )}
        </li>

        <li className="nt-step">
          <h2><span className="nt-n" aria-hidden="true">2</span>The paper</h2>
          <div className="nt-fields nt-nums">
            <Field label="Written questions" id="nt-w"><input id="nt-w" type="number" min={0} max={30} value={written} onChange={num(setWritten, 0, 30)} /></Field>
            <Field label="Multiple choice" id="nt-m"><input id="nt-m" type="number" min={0} max={30} value={mcq} onChange={num(setMcq, 0, 30)} /></Field>
            <Field label="Total marks" id="nt-t"><input id="nt-t" type="number" min={1} max={200} value={marks} onChange={num(setMarks, 1, 200)} /></Field>
            <Field label="Time (minutes)" id="nt-time"><input id="nt-time" type="number" min={0} max={600} value={minutes} onChange={num(setMinutes, 0, 600)} /></Field>
          </div>
          {errors.count && <p className="f-error" role="alert">{errors.count}</p>}
          <p className="muted small">Students also get compensatory time: 20 minutes per hour (at least 5). Every question is written to be heard and answered by voice: no diagrams or maps.</p>
        </li>

        <li className="nt-step">
          <h2><span className="nt-n" aria-hidden="true">3</span>Make the paper</h2>
          <div className="nt-ways">
            <button type="button" className="nt-way is-main" onClick={draft} disabled={!!busy || ai === false}>
              <strong>{busy === 'ai' ? 'Drafting… (up to a minute)' : 'Draft it with AI'}</strong>
              <span>Questions with marking points, from your chapters. You edit everything.</span>
            </button>
            <label className={`nt-way${busy ? ' is-off' : ''}`}>
              <input type="file" accept=".pdf,.txt,application/pdf,text/plain" className="sr-only" disabled={!!busy} onChange={(e) => upload(e.target.files?.[0])} />
              <strong>{busy === 'pdf' ? 'Reading…' : 'Upload a paper'}</strong>
              <span>A typed PDF or text file, past papers too. No need to fill the steps above: the AI writes the marking guide after.</span>
            </label>
            <button type="button" className="nt-way" onClick={typeIt} disabled={!!busy}>
              <strong>Type it myself</strong>
              <span>Start with an empty paper.</span>
            </button>
          </div>
          {ai === false && <p className="f-warn">AI drafting is off on this server. Upload or type the paper instead.</p>}
        </li>
      </ol>
    </>
  );
}
