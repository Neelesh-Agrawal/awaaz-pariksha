// Practice students did on one practice paper: who practised, when, their exact words, and
// AI mark suggestions the teacher can ask for and change. Practice marks are for the teacher only:
// nothing here is published to students. The student's words are never changed.
import React, { useMemo, useState } from 'react';
import { answerText } from '../../lib/sentences.js';
import { OPTION_LETTERS } from '../../data/questions.js';
import { toast } from '../../ui/feedback.jsx';
import { className, kindLabel } from '../util.js';

const fmt = (n) => (n == null ? '—' : Number.isInteger(Number(n)) ? String(n) : Number(n).toFixed(1));
const when = (iso) => (iso ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—');
const finalOf = (m) => (m == null ? null : m.teacher ?? m.ai_marks ?? null);
const totalOf = (marks) => (marks?.rows || []).reduce((a, m) => a + (Number(finalOf(m)) || 0), 0);

export default function PracticePage({ store, id, data, reload }) {
  const { tests, classes, students, practice = [], loaded } = data;
  const t = tests.find((x) => x.id === id);
  const rows = useMemo(() => practice.filter((p) => p.test_id === id), [practice, id]);
  const [open, setOpen] = useState(null);
  const [busy, setBusy] = useState('');
  if (!loaded) return <div className="tf-skel" style={{ height: 320 }} />;
  if (!t) return <p>Paper not found. <a href="/teacher/results">Back to results</a></p>;
  const cls = classes.find((c) => c.id === t.class_id);
  const who = (p) => (students[t.class_id] || []).find((s) => s.id === p.student_id);
  const qs = t.questions || [];
  const max = qs.reduce((a, q) => a + (Number(q.marks) || 0), 0);
  const people = new Set(rows.map((r) => r.student_id)).size;

  const suggest = async (p) => {
    setBusy(p.id);
    try {
      const answers = (p.data?.answers || []).map((chunks) => answerText(chunks || []));
      const r = await fetch('/api/mark', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ questions: qs, answers, choices: p.data?.choices || [], doubts: p.data?.doubts || [], subject: t.subject, language: t.language }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || d.error) throw new Error(d.error || `The marking service answered ${r.status}.`);
      await store.savePracticeMarks(p.id, { at: new Date().toISOString(), ai: !!d.ai, rows: d.marks.map((m) => ({ ...m, teacher: null })) });
      toast(d.ai ? 'Marks suggested. They are for you only; students do not see practice marks.' : 'AI marking is off: multiple choice is marked; written answers are for you to read.');
      await reload();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy('');
    }
  };
  const setTeacher = async (p, n, value) => {
    const marks = { ...p.marks, rows: p.marks.rows.map((m) => (m.question_no === n ? { ...m, teacher: value === '' ? null : Math.max(0, Math.min(m.max, Math.round(Number(value) * 2) / 2)) } : m)) };
    try {
      await store.savePracticeMarks(p.id, marks);
      await reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  return (
    <>
      <a className="ui-back" href="/teacher/results">← Results</a>
      <div className="c-head">
        <div>
          <h1>{t.title}</h1>
          <p className="muted">{kindLabel(t)} · {className(cls)} · {rows.length} {rows.length === 1 ? 'practice' : 'practices'} by {people} {people === 1 ? 'student' : 'students'}. Practice marks are for you; students never see them.</p>
        </div>
      </div>
      {!rows.length ? (
        <p className="tf-muted">Nobody has practised this paper yet. Students of {className(cls)} see it in Practice on the student home after they have joined a test of this class.</p>
      ) : (
        <ol className="pr-list">
          {rows.map((p) => {
            const st = who(p);
            const answered = qs.filter((q, i) => (q.type === 'mcq' ? p.data?.choices?.[i]?.sel != null : answerText(p.data?.answers?.[i] || []).trim())).length;
            const isOpen = open === p.id;
            return (
              <li key={p.id} className="ui-sheet pr-item">
                <button type="button" className="pr-head" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : p.id)}>
                  <span className="pr-who"><strong>{st?.name || 'A student'}</strong><small>{st ? `Roll ${st.roll} · ` : ''}{when(p.submitted_at)}</small></span>
                  <span className="pr-meta">{answered}/{qs.length} answered</span>
                  <span className="pr-meta">{p.marks ? <><strong>{fmt(totalOf(p.marks))}</strong>/{fmt(max)}</> : 'Not marked'}</span>
                  <span className="pr-chev" aria-hidden="true">{isOpen ? '▴' : '▾'}</span>
                </button>
                {isOpen && (
                  <div className="pr-body">
                    <div className="t-row">
                      <button type="button" className="btn primary" disabled={busy === p.id} onClick={() => suggest(p)}>{busy === p.id ? 'Suggesting…' : p.marks ? 'Suggest marks again' : 'Suggest marks with AI'}</button>
                    </div>
                    <ol className="pr-qs">
                      {qs.map((q, i) => {
                        const m = p.marks?.rows?.find((x) => x.question_no === i + 1);
                        const det = m?.ai_detail || {};
                        const ans = q.type === 'mcq' ? null : answerText(p.data?.answers?.[i] || []);
                        const ch = p.data?.choices?.[i];
                        return (
                          <li key={i}>
                            <p className="pr-q"><strong>Q{i + 1}.</strong> {q.text} <small>({q.marks} {Number(q.marks) === 1 ? 'mark' : 'marks'})</small></p>
                            {q.type === 'mcq' ? (
                              <p className="pr-a">{ch?.sel != null ? `${OPTION_LETTERS[ch.sel]}: ${q.options[ch.sel]}${q.answer_index === ch.sel ? ' (correct)' : ''}` : <span className="muted">No option chosen.</span>}</p>
                            ) : (
                              <p className="pr-a">{ans?.trim() ? ans : <span className="muted">No answer.</span>}</p>
                            )}
                            {m && (
                              <div className="pr-mark">
                                <label>Mark <input type="number" min={0} max={m.max} step={0.5} defaultValue={finalOf(m) ?? ''} onBlur={(e) => { if (String(e.target.value) !== String(finalOf(m) ?? '')) setTeacher(p, i + 1, e.target.value); }} aria-label={`Mark for question ${i + 1}`} /> / {fmt(m.max)}</label>
                                {m.teacher != null && <span className="ui-pill good plain">Changed by you</span>}
                                {det.overall && <span className="pr-why">{det.overall}</span>}
                                {(det.points || []).filter((x) => x.awarded > 0).map((x, k) => <span key={k} className="pr-ev">✓ {x.point}: <q>{x.evidence}</q></span>)}
                                {(det.extra || []).filter((x) => x.awarded > 0).map((x, k) => <span key={`x${k}`} className="pr-ev">+ Not in the guide: {x.point}: <q>{x.evidence}</q></span>)}
                                {det.feedback && <span className="pr-why">{det.feedback}</span>}
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ol>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </>
  );
}
