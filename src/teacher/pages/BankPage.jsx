// Question bank: every question from the school's own papers, plus past papers (PYQs) it uploads.
// The teacher filters by subject, chapter, type, marks and source, picks questions, and makes a new
// test, homework, assessment or practice paper from them. Questions are copied, never moved: the
// paper they came from does not change. Marking stays by meaning (see shared/markAgent.js), so a
// past-paper question with no marking guide gets one written with AI on the new paper's page.
import React, { useEffect, useMemo, useState } from 'react';
import { parsePaper } from '../../lib/paperParser.js';
import { fileToText } from '../../lib/pdfText.js';
import { validatePaper } from '../../../shared/paperAgent.js';
import { toast, confirmDialog } from '../../ui/feedback.jsx';
import { Modal, Icon } from '../Frame.jsx';
import { className, go, KINDS, kindLabel, gradeOf, BOARDS } from '../util.js';

const norm = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const blankQ = (q) => ({ type: q.type === 'mcq' ? 'mcq' : 'text', text: String(q.text || ''), marks: Number(q.marks) || 1, chapter: q.chapter || '', concept: q.concept || '', options: q.type === 'mcq' ? q.options || [] : [], answer_index: Number.isInteger(q.answer_index) ? q.answer_index : -1, rubric: q.rubric || [], model_answer: q.model_answer || '' });

/** Every question, once: the same wording in several papers is one entry that lists where it was used. */
export function bankItems(tests, bankPapers, classes) {
  const byText = new Map();
  const add = (q, src) => {
    const key = `${q.type === 'mcq' ? 'm' : 't'}|${norm(q.text)}`;
    if (!norm(q.text)) return;
    const cur = byText.get(key);
    if (cur) {
      cur.sources.push(src);
      // Keep the copy that has a marking guide.
      if (!(cur.q.rubric || []).length && (q.rubric || []).length) cur.q = blankQ(q);
      return;
    }
    byText.set(key, { key, q: blankQ(q), sources: [src], subject: src.subject, grade: src.grade });
  };
  for (const t of tests) {
    const cls = classes.find((c) => c.id === t.class_id);
    for (const q of t.questions || []) add(q, { kind: 'mine', id: t.id, title: t.title || 'Untitled paper', label: kindLabel(t), subject: t.subject || '', grade: cls ? gradeOf(cls.name).key : '', year: null });
  }
  for (const p of bankPapers) {
    for (const q of p.questions || []) add(q, { kind: 'pyq', id: p.id, title: p.title || 'Past paper', label: p.year ? `Past paper ${p.year}` : 'Past paper', subject: p.subject || '', grade: p.grade ? gradeOf(p.grade).key : '', year: p.year || null });
  }
  return [...byText.values()];
}

export default function BankPage({ store, data }) {
  const { tests, classes, loaded } = data;
  const [papers, setPapers] = useState(null);
  const [f, setF] = useState({ q: '', subject: '', grade: '', type: '', marks: '', source: '', year: '' });
  const [picked, setPicked] = useState([]); // keys, in the order picked
  const [adding, setAdding] = useState(false);
  const [making, setMaking] = useState(false);
  const [showPapers, setShowPapers] = useState(false);
  const load = () => (store.listBankPapers ? store.listBankPapers().then(setPapers, (e) => { toast(e.message, 'error'); setPapers([]); }) : setPapers([]));
  useEffect(() => { load(); }, [store]); // eslint-disable-line react-hooks/exhaustive-deps

  const items = useMemo(() => (loaded && papers ? bankItems(tests, papers, classes) : []), [loaded, papers, tests, classes]);
  if (!loaded || !papers) return <div className="tf-skel" style={{ height: 320 }} />;

  const subjects = [...new Map(items.map((x) => x.subject.trim()).filter(Boolean).map((s) => [s.toLowerCase(), s])).values()].sort();
  const grades = [...new Set(items.map((x) => x.grade).filter(Boolean))].sort((a, b) => gradeOf(a).num - gradeOf(b).num);
  const years = [...new Set(papers.map((p) => p.year).filter(Boolean))].sort((a, b) => b - a);
  const marksList = [...new Set(items.map((x) => x.q.marks))].sort((a, b) => a - b);
  const words = norm(f.q).split(' ').filter(Boolean);
  const shown = items.filter((x) => {
    if (f.subject && x.subject.trim().toLowerCase() !== f.subject) return false;
    if (f.grade && x.grade !== f.grade) return false;
    if (f.type && x.q.type !== f.type) return false;
    if (f.marks && String(x.q.marks) !== f.marks) return false;
    if (f.source === 'mine' && !x.sources.some((s) => s.kind === 'mine')) return false;
    if (f.source === 'pyq' && !x.sources.some((s) => s.kind === 'pyq')) return false;
    if (f.year && !x.sources.some((s) => String(s.year) === f.year)) return false;
    if (words.length) {
      const hay = norm(`${x.q.text} ${x.q.chapter} ${x.q.concept} ${x.q.options.join(' ')} ${x.sources.map((s) => s.title).join(' ')}`);
      if (!words.every((w) => hay.includes(w))) return false;
    }
    return true;
  });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const any = Object.values(f).some(Boolean);
  const toggle = (key) => setPicked((p) => (p.includes(key) ? p.filter((k) => k !== key) : [...p, key]));
  const chosen = picked.map((k) => items.find((x) => x.key === k)).filter(Boolean);
  const chosenMarks = chosen.reduce((a, x) => a + (Number(x.q.marks) || 0), 0);

  return (
    <>
      <div className="tl-head">
        <div>
          <h1>Question bank</h1>
          <p>Every question from your papers and the past papers you add. Pick questions to make a new test, homework or practice paper. Marking is by meaning, so students get marks for a right answer in their own words.</p>
        </div>
        <div className="tl-actions">
          <button type="button" className="btn" onClick={() => setShowPapers(true)}>Past papers ({papers.length})</button>
          <button type="button" className="btn primary" onClick={() => setAdding(true)}><Icon name="plus" size={18} /> Add a past paper</button>
        </div>
      </div>

      {!items.length ? (
        <section className="an2-card an2-empty">
          <h2>The bank is empty</h2>
          <p className="muted">Questions from your tests and homework appear here by themselves. You can also add past papers (previous years’ questions) from a PDF or by pasting them.</p>
          <div className="t-row"><button type="button" className="btn primary" onClick={() => setAdding(true)}>Add a past paper</button><a className="btn" href="/teacher/new">New test</a></div>
        </section>
      ) : (
        <>
          <div className="tl-bar bk-filters" role="group" aria-label="Filters">
            <label className="tl-find"><Icon name="search" size={18} /><span className="sr-only">Find a question</span><input type="search" placeholder="Find by words, chapter or concept" value={f.q} onChange={set('q')} /></label>
            {subjects.length > 0 && <label className="tl-sort"><span>Subject</span><select value={f.subject} onChange={set('subject')}><option value="">All</option>{subjects.map((s) => <option key={s} value={s.toLowerCase()}>{s}</option>)}</select></label>}
            {grades.length > 0 && <label className="tl-sort"><span>Class</span><select value={f.grade} onChange={set('grade')}><option value="">All</option>{grades.map((g) => <option key={g}>{g}</option>)}</select></label>}
            <label className="tl-sort"><span>Type</span><select value={f.type} onChange={set('type')}><option value="">All</option><option value="text">Spoken answer</option><option value="mcq">Multiple choice</option></select></label>
            <label className="tl-sort"><span>Marks</span><select value={f.marks} onChange={set('marks')}><option value="">Any</option>{marksList.map((m) => <option key={m} value={String(m)}>{m}</option>)}</select></label>
            <label className="tl-sort"><span>From</span><select value={f.source} onChange={set('source')}><option value="">Everywhere</option><option value="mine">Your papers</option><option value="pyq">Past papers</option></select></label>
            {years.length > 0 && <label className="tl-sort"><span>Year</span><select value={f.year} onChange={set('year')}><option value="">Any</option>{years.map((y) => <option key={y} value={String(y)}>{y}</option>)}</select></label>}
            {any && <button type="button" className="ui-linkbtn" onClick={() => setF({ q: '', subject: '', grade: '', type: '', marks: '', source: '', year: '' })}>Clear filters</button>}
          </div>
          <p className="bk-count" aria-live="polite">{shown.length} of {items.length} questions{shown.length > 0 && <> · <button type="button" className="ui-linkbtn" onClick={() => setPicked((p) => [...p, ...shown.map((x) => x.key).filter((k) => !p.includes(k))])}>Pick all shown</button></>}</p>
          <ol className="bk-list">
            {shown.slice(0, 300).map((x) => {
              const on = picked.includes(x.key);
              return (
                <li key={x.key} className={`bk-q${on ? ' is-on' : ''}`}>
                  <label className="bk-pick">
                    <input type="checkbox" checked={on} onChange={() => toggle(x.key)} />
                    <span className="sr-only">Pick this question</span>
                  </label>
                  <div className="bk-main">
                    <p className="bk-text">{x.q.text}</p>
                    {x.q.type === 'mcq' && x.q.options.length > 0 && <p className="bk-opts">{x.q.options.map((o, i) => <span key={i} className={x.q.answer_index === i ? 'is-right' : ''}>{String.fromCharCode(65 + i)}. {o}</span>)}</p>}
                    <p className="bk-meta">
                      <span className={`tp2-chip${x.q.type === 'mcq' ? ' is-mcq' : ''}`}>{x.q.type === 'mcq' ? 'Multiple choice' : 'Spoken answer'}</span>
                      <span><b>{x.q.marks}</b> {Number(x.q.marks) === 1 ? 'mark' : 'marks'}</span>
                      {x.subject && <span>{x.subject}</span>}
                      {x.grade && <span>{x.grade}</span>}
                      {(x.q.concept || x.q.chapter) && <span>{[x.q.chapter, x.q.concept].filter(Boolean).join(' · ')}</span>}
                      {x.q.type !== 'mcq' && !(x.q.rubric || []).length && <span className="bk-warn">No marking guide yet</span>}
                    </p>
                    <p className="bk-src">{x.sources.slice(0, 3).map((s, i) => <span key={i} className={s.kind === 'pyq' ? 'is-pyq' : ''}>{s.label}: {s.title}</span>)}{x.sources.length > 3 && <span>and {x.sources.length - 3} more</span>}</p>
                  </div>
                </li>
              );
            })}
          </ol>
          {shown.length > 300 && <p className="tf-muted">Showing the first 300. Use the filters to narrow down.</p>}
          {!shown.length && <p className="tf-muted">No question matches these filters.</p>}
        </>
      )}

      {chosen.length > 0 && (
        <div className="bk-tray" role="region" aria-label="Picked questions">
          <p><strong>{chosen.length}</strong> {chosen.length === 1 ? 'question' : 'questions'} picked · {chosenMarks} marks</p>
          <button type="button" className="ui-linkbtn" onClick={() => setPicked([])}>Clear</button>
          <button type="button" className="btn primary" onClick={() => setMaking(true)}>Make a paper</button>
        </div>
      )}

      {adding && <AddPastPaper store={store} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); load(); }} />}
      {making && <MakePaper store={store} classes={classes} chosen={chosen} onClose={() => setMaking(false)} />}
      {showPapers && (
        <Modal title="Past papers" onClose={() => setShowPapers(false)} width={560}>
          {papers.length ? (
            <ul className="bk-papers">
              {papers.map((p) => (
                <li key={p.id}>
                  <span><strong>{p.title || 'Past paper'}</strong><small>{[p.year, p.subject, p.grade, p.board, `${(p.questions || []).length} questions`].filter(Boolean).join(' · ')}</small></span>
                  <button type="button" className="btn sm danger" onClick={async () => {
                    if (!(await confirmDialog({ title: `Delete ${p.title || 'this past paper'}?`, body: 'Its questions leave the bank. Papers you already made from them keep their copies.', confirm: 'Delete', danger: true }))) return;
                    try { await store.deleteBankPaper(p.id); toast('Past paper deleted.'); load(); } catch (e) { toast(e.message, 'error'); }
                  }}>Delete</button>
                </li>
              ))}
            </ul>
          ) : <p className="tf-muted">No past papers yet.</p>}
        </Modal>
      )}
    </>
  );
}

/** Upload a PDF or paste the text of a past paper; its numbered questions go into the bank. */
function AddPastPaper({ store, onClose, onSaved }) {
  const [v, setV] = useState({ title: '', subject: '', grade: '', board: 'CBSE', year: '' });
  const [text, setText] = useState('');
  const [fileName, setFileName] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const parsed = useMemo(() => (text.trim() ? parsePaper(text) : { questions: [] }), [text]);
  const readFile = async (file) => {
    if (!file) return;
    setErr('');
    setBusy(true);
    try {
      const r = await fileToText(file);
      if (r.scanned) throw new Error(`${file.name} is a scanned image with no text. Use a typed PDF, or paste the questions.`);
      setText(r.text);
      setFileName(file.name);
      const p = parsePaper(r.text);
      setV((x) => ({ ...x, title: x.title || p.title || file.name.replace(/\.[^.]+$/, ''), year: x.year || (file.name.match(/\b(19|20)\d{2}\b/) || [''])[0] }));
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };
  const save = async (e) => {
    e.preventDefault();
    if (!parsed.questions.length) return setErr('No questions found. Number each question (1., 2., Q1…) and try again.');
    const year = v.year ? Number(v.year) : null;
    if (year && (year < 1990 || year > new Date().getFullYear())) return setErr('Enter a year between 1990 and this year.');
    setBusy(true);
    try {
      const qs = parsed.questions.map((q) => blankQ({ type: q.type, text: q.text, marks: q.marks || 1, options: q.options || [] }));
      const checked = validatePaper({ questions: qs });
      await store.saveBankPaper({ title: v.title.trim() || 'Past paper', subject: v.subject.trim(), grade: v.grade.trim(), board: v.board, year, questions: checked.questions });
      toast(`${qs.length} questions added to the bank.`);
      onSaved();
    } catch (e2) {
      setErr(e2.message);
      setBusy(false);
    }
  };
  return (
    <Modal title="Add a past paper" onClose={onClose} width={620}>
      <form onSubmit={save} noValidate className="tf-dlg-form">
        <label className="c-drop bk-drop">
          <input type="file" accept=".pdf,.txt,application/pdf,text/plain" className="sr-only" onChange={(e) => readFile(e.target.files?.[0])} />
          <span className="c-drop-title">{fileName || 'Choose a PDF'}</span>
          <span className="muted">A typed PDF of the question paper. Or paste the questions below.</span>
        </label>
        <label className="field">Questions<textarea rows={6} value={text} onChange={(e) => { setErr(''); setText(e.target.value); }} placeholder={'1. What is photosynthesis? (2 marks)\n2. Which gas do plants give out?\n   a) Oxygen  b) Carbon dioxide  c) Nitrogen  d) Hydrogen'} /></label>
        {text.trim() && <p className="tf-muted" aria-live="polite">{parsed.questions.length} {parsed.questions.length === 1 ? 'question' : 'questions'} found{parsed.questions.length ? `, ${parsed.questions.filter((q) => q.type === 'mcq').length} multiple choice` : ''}.</p>}
        <div className="tf-dlg-row bk-row">
          <label className="field">Title<input value={v.title} onChange={(e) => setV((x) => ({ ...x, title: e.target.value }))} placeholder="e.g. Science board paper" /></label>
          <label className="field">Year<input value={v.year} inputMode="numeric" onChange={(e) => setV((x) => ({ ...x, year: e.target.value.replace(/\D/g, '').slice(0, 4) }))} placeholder="e.g. 2024" /></label>
        </div>
        <div className="tf-dlg-row bk-row3">
          <label className="field">Subject<input value={v.subject} onChange={(e) => setV((x) => ({ ...x, subject: e.target.value }))} placeholder="Science" /></label>
          <label className="field">Class<input value={v.grade} onChange={(e) => setV((x) => ({ ...x, grade: e.target.value }))} placeholder="Class 10" /></label>
          <label className="field">Board<select value={v.board} onChange={(e) => setV((x) => ({ ...x, board: e.target.value }))}>{BOARDS.map((b) => <option key={b}>{b}</option>)}</select></label>
        </div>
        {err && <p className="tf-dlg-err" role="alert">{err}</p>}
        <div className="tf-dlg-actions">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={busy || !parsed.questions.length}>{busy ? 'Saving…' : 'Add to the bank'}</button>
        </div>
      </form>
    </Modal>
  );
}

/** A new draft paper from the picked questions, then straight to its page to check and publish. */
function MakePaper({ store, classes, chosen, onClose }) {
  const subjects = [...new Set(chosen.map((x) => x.subject).filter(Boolean))];
  const [v, setV] = useState({ kind: 'test', classId: classes.length === 1 ? classes[0].id : '', title: '', subject: subjects[0] || '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const total = chosen.reduce((a, x) => a + (Number(x.q.marks) || 0), 0);
  const noGuide = chosen.filter((x) => x.q.type !== 'mcq' && !(x.q.rubric || []).length).length;
  const make = async (e) => {
    e.preventDefault();
    if (!v.classId) return setErr('Choose the class.');
    setBusy(true);
    try {
      const kind = v.kind;
      const label = KINDS.find((k) => k.key === kind).label.toLowerCase();
      const checked = validatePaper({ questions: chosen.map((x) => x.q) });
      const t = await store.saveTest({
        class_id: v.classId, subject: v.subject.trim(), title: v.title.trim() || `${v.subject.trim() || 'New'} ${label}`, kind, practice: kind === 'practice',
        duration_min: kind === 'homework' || kind === 'practice' ? 0 : Math.max(10, Math.round(total * 1.5)), extra_time: true, total_marks: total,
        source: 'typed', questions: checked.questions, warnings: checked.warnings,
      });
      toast(noGuide ? `Draft made. ${noGuide} ${noGuide === 1 ? 'question has' : 'questions have'} no marking guide: use “Write marking guides with AI”, then check and publish.` : 'Draft made. Check it, then publish.');
      go(`/test/${t.id}`);
    } catch (e2) {
      setErr(e2.message);
      setBusy(false);
    }
  };
  return (
    <Modal title={`Make a paper from ${chosen.length} ${chosen.length === 1 ? 'question' : 'questions'}`} onClose={onClose} width={540}>
      <form onSubmit={make} noValidate className="tf-dlg-form">
        <div className="nt-kinds bk-kinds" role="radiogroup" aria-label="Type of work">
          {KINDS.map((k) => <button key={k.key} type="button" role="radio" aria-checked={v.kind === k.key} className={v.kind === k.key ? 'on' : ''} onClick={() => setV((x) => ({ ...x, kind: k.key }))}><strong>{k.label}</strong></button>)}
        </div>
        <div className="tf-dlg-row">
          <label className="field">Class<select value={v.classId} onChange={(e) => { setErr(''); setV((x) => ({ ...x, classId: e.target.value })); }}><option value="">Choose a class</option>{[...classes].sort((a, b) => gradeOf(a.name).num - gradeOf(b.name).num || (a.section || '').localeCompare(b.section || '')).map((c) => <option key={c.id} value={c.id}>{className(c)}</option>)}</select></label>
          <label className="field">Subject<input value={v.subject} onChange={(e) => setV((x) => ({ ...x, subject: e.target.value }))} /></label>
        </div>
        <label className="field">Title<input value={v.title} onChange={(e) => setV((x) => ({ ...x, title: e.target.value }))} placeholder={`${v.subject || 'New'} ${KINDS.find((k) => k.key === v.kind).label.toLowerCase()}`} /></label>
        <p className="tf-muted" style={{ margin: 0 }}>{total} marks. The questions are copied; the papers they came from do not change.{noGuide ? ` ${noGuide} ${noGuide === 1 ? 'question needs' : 'questions need'} a marking guide: the AI can write it on the next page.` : ''}</p>
        {err && <p className="tf-dlg-err" role="alert">{err}</p>}
        <div className="tf-dlg-actions">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={busy}>{busy ? 'Making…' : 'Make the draft'}</button>
        </div>
      </form>
    </Modal>
  );
}
