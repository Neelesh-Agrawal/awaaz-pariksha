// One class: its students, and three ways to add them (one at a time, paste, or upload a file).
// Before a list is saved, the teacher sees exactly what will change. Past results stay linked:
// students are matched by roll number, and anyone with test records cannot be removed.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { parseClassList, rowChanges, parseHeight, parseWeight, parseDob, ageOn, showDob } from '../../lib/classList.js';
import { xlsxToText } from '../../lib/xlsx.js';
import { fileToText } from '../../lib/pdfText.js';
import { toast, confirmDialog } from '../../ui/feedback.jsx';
import { Field } from './Account.jsx';
import { className, go } from '../util.js';
import { Modal, Icon } from '../Frame.jsx';

/** What a pasted list would do to the class: new, changed (name or details), unchanged, and (if replacing) removed. */
function diffList(current, rows) {
  const byRoll = new Map(current.map((s) => [s.roll, s]));
  const want = new Set(rows.map((r) => r.roll));
  return {
    added: rows.filter((r) => !byRoll.has(r.roll)),
    renamed: rows.filter((r) => byRoll.has(r.roll) && rowChanges(byRoll.get(r.roll), r)).map((r) => ({ ...r, old: byRoll.get(r.roll).name })),
    same: rows.filter((r) => byRoll.has(r.roll) && !rowChanges(byRoll.get(r.roll), r)),
    missing: current.filter((s) => !want.has(s.roll)),
  };
}

export default function ClassPage({ store, id, reload }) {
  const [cls, setCls] = useState(null);
  const [students, setStudents] = useState([]);
  const [mode, setMode] = useState('one');
  const [one, setOne] = useState({ roll: '', name: '', height_cm: '', weight_kg: '', dob: '' });
  const [errors, setErrors] = useState({});
  const [text, setText] = useState('');
  const [fileName, setFileName] = useState('');
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(null); // the student being edited
  const [find, setFind] = useState('');
  const parsed = useMemo(() => parseClassList(text), [text]);
  const diff = useMemo(() => diffList(students, parsed.rows), [students, parsed.rows]);

  const load = useCallback(async () => {
    setCls((await store.listClasses()).find((c) => c.id === id) || false);
    setStudents(await store.listStudents(id));
  }, [store, id]);
  useEffect(() => {
    load().catch((e) => toast(e.message, 'error'));
  }, [load]);

  const run = async (fn) => {
    setBusy(true);
    try {
      await fn();
      await load();
      reload?.();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  // Voice commands for this page (set up before any early return: hooks run in the same order every time).
  const voiceRef = useRef(null);
  useEffect(() => {
    const on = (e) => {
      if (!/^class/.test(e.detail.type)) return;
      e.detail.handled = true;
      if (!voiceRef.current) return e.detail.done('The class is still loading. Try again.');
      voiceRef.current(e.detail).then(e.detail.done, (err) => e.detail.done(err.message));
    };
    window.addEventListener('awaaz:page', on);
    return () => window.removeEventListener('awaaz:page', on);
  }, []);
  if (cls === null) return <p className="muted">Loading…</p>;
  if (!cls) return <p>Class not found. <a href="/teacher/classes">Back to classes</a></p>;

  const addOne = (e) => {
    e.preventDefault();
    const errs = {};
    if (!one.roll.trim()) errs.roll = 'Enter a roll number.';
    else if (students.some((s) => s.roll === one.roll.trim())) errs.roll = `Roll ${one.roll.trim()} is already in this class.`;
    if (!one.name.trim()) errs.name = 'Enter the student’s full name.';
    const more = checkDetails(one, errs);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    run(async () => {
      const st = await store.addStudent(id, { roll: one.roll.trim(), name: one.name.trim(), ...more });
      setOne({ roll: '', name: '', height_cm: '', weight_kg: '', dob: '' });
      toast(`Added ${st.name} (roll ${st.roll}).`);
      document.getElementById('c-roll')?.focus();
    });
  };

  const addList = () =>
    run(async () => {
      // Keep everyone already in the class; add new rolls and update changed names.
      const keep = students.map((s) => parsed.rows.find((r) => r.roll === s.roll) || { roll: s.roll, name: s.name });
      await store.replaceStudents(id, [...keep, ...diff.added]);
      toast(`${diff.added.length} added${diff.renamed.length ? `, ${diff.renamed.length} updated` : ''}.`);
      setText('');
      setFileName('');
    });

  const replaceList = async () => {
    const ok = await confirmDialog({
      title: `Replace the list for ${className(cls)}?`,
      body: `${diff.added.length} will be added, ${diff.renamed.length} updated, and ${diff.missing.length} removed (${diff.missing.map((s) => s.name).slice(0, 4).join(', ')}${diff.missing.length > 4 ? '…' : ''}). Students who already took a test cannot be removed.`,
      confirm: 'Replace the list',
      danger: diff.missing.length > 0,
    });
    if (!ok) return;
    run(async () => {
      await store.replaceStudents(id, parsed.rows);
      toast('Class list replaced.');
      setText('');
      setFileName('');
    });
  };

  const readFile = async (file) => {
    if (!file) return;
    setFileName(file.name);
    try {
      const r = /\.pdf$/i.test(file.name) ? await fileToText(file) : /\.xlsx$/i.test(file.name) ? { text: await xlsxToText(await file.arrayBuffer()) } : /\.xls$/i.test(file.name) ? { error: true } : { text: await file.text() };
      if (r.error) throw new Error(`${file.name} is an old Excel file. In Excel, choose Save As, then Excel Workbook (.xlsx) or CSV.`);
      if (r.scanned) throw new Error(`${file.name} is a scanned image with no text. Use a typed PDF, CSV or text file.`);
      setText(r.text.replace(/\t/g, ', '));
      setMode('paste');
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  const removeOne = async (s) => {
    const ok = await confirmDialog({ title: `Remove ${s.name}?`, body: `Roll ${s.roll} will be removed from ${className(cls)}. A student who already took a test cannot be removed.`, confirm: 'Remove', danger: true });
    if (ok) run(async () => { await store.removeStudent(s.id, s.name); toast(`Removed ${s.name}.`); });
  };

  // ── by voice (the dashboard's voice loop sends class-page commands here) ──
  voiceRef.current = async (cmd) => {
    const list = await store.listStudents(id);
    const label = className(cls);
    if (cmd.type === 'classSay') return cmd.say;
    if (cmd.type === 'classRead') {
      if (!list.length) return `${label} has no students yet. Say add, then roll number and name.`;
      const names = list.slice(0, 15).map((x) => `roll ${x.roll}, ${x.name}`).join('; ');
      return `${label} has ${list.length} ${list.length === 1 ? 'student' : 'students'}: ${names}${list.length > 15 ? ', and more' : ''}.`;
    }
    if (cmd.type === 'classAdd') {
      const added = [];
      const skipped = [];
      for (const r of cmd.rows) {
        const same = list.find((x) => String(x.roll).toUpperCase() === String(r.roll).toUpperCase());
        if (same) {
          skipped.push(same.name.toLowerCase() === r.name.toLowerCase() ? `${r.name} is already roll ${r.roll}` : `roll ${r.roll} is already ${same.name}`);
          continue;
        }
        try {
          await store.addStudent(id, { roll: r.roll, name: r.name });
          added.push(`${r.name}, roll ${r.roll}`);
        } catch (e) {
          skipped.push(`${r.name}: ${e.message}`);
        }
      }
      await load();
      const total = (await store.listStudents(id)).length;
      if (added.length) toast(`Added ${added.length} ${added.length === 1 ? 'student' : 'students'}.`);
      return `${added.length ? `Added ${added.join('; ')}.` : 'Nobody new was added.'}${skipped.length ? ` ${skipped.join('. ')}.` : ''} ${label} now has ${total} ${total === 1 ? 'student' : 'students'}.`;
    }
    if (cmd.type === 'classRemove') {
      const who = cmd.roll
        ? list.find((x) => String(x.roll).toUpperCase() === String(cmd.roll).toUpperCase())
        : list.find((x) => x.name.toLowerCase() === cmd.name.toLowerCase()) || list.find((x) => x.name.toLowerCase().startsWith(cmd.name.toLowerCase()));
      if (!who) return cmd.roll ? `There is no roll ${cmd.roll} in ${label}.` : `I could not find ${cmd.name} in ${label}.`;
      try {
        await store.removeStudent(who.id, who.name);
      } catch (e) {
        return e.message;
      }
      await load();
      toast(`Removed ${who.name}.`);
      return `Removed ${who.name}, roll ${who.roll}.`;
    }
    return '';
  };

  const deleteClass = async () => {
    const ok = await confirmDialog({ title: `Delete ${className(cls)}?`, body: 'The class and its list are deleted. Tests stay, without a class. This cannot be undone.', confirm: 'Delete class', danger: true });
    if (!ok) return;
    run(async () => {
      await store.deleteClass(id);
      toast(`Deleted ${className(cls)}.`);
      go('/classes');
    });
  };

  return (
    <>
      <a className="ui-back" href="/teacher/classes">← All classes</a>
      <div className="c-head">
        <div>
          <h1>{className(cls)}</h1>
          <p className="muted">{students.length} {students.length === 1 ? 'student' : 'students'} · students join a test by saying their name</p>
        </div>
        <button type="button" className="btn danger" onClick={deleteClass} disabled={busy}>Delete class</button>
      </div>

      <div className="c-grid">
        <section className="c-list" aria-labelledby="c-list-h">
          <h2 id="c-list-h" className="sr-only">Students</h2>
          {students.length > 10 && (
            <label className="tl-find c-find"><Icon name="search" size={18} /><span className="sr-only">Find a student</span><input type="search" placeholder="Find by name or roll number" value={find} onChange={(e) => setFind(e.target.value)} /></label>
          )}
          {students.length ? (
            <table className="c-table">
              <thead><tr><th scope="col">Roll</th><th scope="col">Name</th><th scope="col" className="c-num">Height</th><th scope="col" className="c-num">Weight</th><th scope="col">Date of birth</th><th scope="col"><span className="sr-only">Edit or remove</span></th></tr></thead>
              <tbody>
                {students.filter((s) => !find.trim() || `${s.roll} ${s.name}`.toLowerCase().includes(find.trim().toLowerCase())).map((s) => (
                  <tr key={s.id}>
                    <td className="c-roll">{s.roll}</td>
                    <td>{s.name}</td>
                    <td className="c-num">{s.height_cm != null ? <>{Number(s.height_cm)} <small>cm</small></> : <span className="c-none">—</span>}</td>
                    <td className="c-num">{s.weight_kg != null ? <>{Number(s.weight_kg)} <small>kg</small></> : <span className="c-none">—</span>}</td>
                    <td>{s.dob ? <>{showDob(s.dob)} <small className="c-age">({ageOn(s.dob)} y)</small></> : <span className="c-none">—</span>}</td>
                    <td className="c-act">
                      <button type="button" className="c-edit" aria-label={`Edit ${s.name}`} title="Edit" onClick={() => setEditing(s)} disabled={busy}><Icon name="edit" size={17} /></button>
                      <button type="button" className="c-remove" aria-label={`Remove ${s.name}`} title="Remove" onClick={() => removeOne(s)} disabled={busy}>
                        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 7h12M10 7V5h4v2M8 7l1 12h6l1-12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="c-empty">
              <p className="c-empty-title">No students yet</p>
              <p className="muted">Add them on the right: one by one, by pasting a list, or from a file.</p>
            </div>
          )}
        </section>

        <section className="c-add" aria-labelledby="c-add-h">
          <h2 id="c-add-h">Add students</h2>
          <div className="seg-tabs" role="tablist" aria-label="How to add">
            {[['one', 'One student'], ['paste', 'Paste a list'], ['file', 'Upload a file']].map(([k, label]) => (
              <button key={k} type="button" role="tab" aria-selected={mode === k} className={mode === k ? 'on' : ''} onClick={() => setMode(k)}>{label}</button>
            ))}
          </div>

          {mode === 'one' && (
            <form className="a-form" onSubmit={addOne} noValidate>
              <div className="c-row">
                <Field label="Roll number" id="c-roll" error={errors.roll}>
                  <input id="c-roll" value={one.roll} onChange={(e) => { setErrors({}); setOne({ ...one, roll: e.target.value }); }} inputMode="numeric" aria-invalid={!!errors.roll} aria-describedby={errors.roll ? 'c-roll-err' : undefined} />
                </Field>
                <Field label="Full name" id="c-name" error={errors.name}>
                  <input id="c-name" value={one.name} onChange={(e) => { setErrors({}); setOne({ ...one, name: e.target.value }); }} autoComplete="off" aria-invalid={!!errors.name} aria-describedby={errors.name ? 'c-name-err' : undefined} />
                </Field>
              </div>
              <DetailFields v={one} set={(patch) => { setErrors({}); setOne({ ...one, ...patch }); }} errors={errors} prefix="c" />
              <button className="btn primary" disabled={busy}>Add student</button>
            </form>
          )}

          {mode === 'paste' && (
            <div className="a-form">
              <Field label="One student per line: roll number, name, then (if you have them) height in cm, weight in kg, date of birth" id="c-paste" hint="For example “14, Riya Sharma, 142, 36, 12/03/2014”, or just “14, Riya Sharma”. Copy straight from a spreadsheet, header row included.">
                <textarea id="c-paste" rows={7} value={text} onChange={(e) => setText(e.target.value)} placeholder={'Roll, Name, Height, Weight, Date of birth\n11, Aarav Mehta, 140, 34, 05/08/2013\n12, Kavya Iyer'} aria-describedby="c-paste-hint" />
              </Field>
            </div>
          )}

          {mode === 'file' && (
            <div className="a-form">
              <label className="c-drop">
                <input type="file" accept=".xlsx,.xls,.csv,.txt,.pdf,text/csv,text/plain,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only" onChange={(e) => readFile(e.target.files?.[0])} />
                <span className="c-drop-title">Choose a file</span>
                <span className="muted">Excel (.xlsx), CSV, text or PDF with roll numbers and names; height, weight and date of birth columns are read too. You will see a preview before anything is saved.</span>
              </label>
            </div>
          )}

          {(mode === 'paste' || mode === 'file') && text && (
            <div className="c-preview" aria-live="polite">
              {fileName && <p className="muted small">From {fileName}</p>}
              <p><strong>{parsed.rows.length}</strong> students found: <strong>{diff.added.length}</strong> new, <strong>{diff.renamed.length}</strong> changes, {diff.same.length} already here.</p>
              {parsed.rows.some((r) => r.height_cm != null || r.weight_kg != null || r.dob) && (
                <div className="c-prev-table">
                  <table className="c-table">
                    <thead><tr><th>Roll</th><th>Name</th><th className="c-num">Height</th><th className="c-num">Weight</th><th>Date of birth</th></tr></thead>
                    <tbody>{parsed.rows.slice(0, 8).map((r) => (
                      <tr key={r.roll}><td className="c-roll">{r.roll}</td><td>{r.name}</td><td className="c-num">{r.height_cm ?? '—'}</td><td className="c-num">{r.weight_kg ?? '—'}</td><td>{r.dob ? showDob(r.dob) : '—'}</td></tr>
                    ))}</tbody>
                  </table>
                  {parsed.rows.length > 8 && <p className="muted small">and {parsed.rows.length - 8} more</p>}
                </div>
              )}
              {parsed.problems.length > 0 && (
                <ul className="f-error-list" role="alert">{parsed.problems.map((p) => <li key={p}>{p}</li>)}</ul>
              )}
              <div className="t-row">
                <button type="button" className="btn primary" disabled={busy || !parsed.rows.length || parsed.problems.length > 0 || (!diff.added.length && !diff.renamed.length)} onClick={addList}>
                  Add to the class
                </button>
                {students.length > 0 && (
                  <button type="button" className="btn" disabled={busy || !parsed.rows.length || parsed.problems.length > 0} onClick={replaceList}>
                    Replace the whole list…
                  </button>
                )}
              </div>
              {students.length > 0 && <p className="muted small">“Add” keeps everyone already in the class. “Replace” also removes students not in this list.</p>}
            </div>
          )}
        </section>
      </div>
      {editing && (
        <EditStudent
          student={editing}
          others={students.filter((x) => x.id !== editing.id)}
          onClose={() => setEditing(null)}
          onSave={(v) => run(async () => {
            const st = await store.updateStudent(editing.id, v);
            setEditing(null);
            toast(`Saved ${st.name} (roll ${st.roll}).`);
          })}
        />
      )}
    </>
  );
}

/** Fix a student's roll number or name in place. Their past tests stay with them. */
function EditStudent({ student, others, onClose, onSave }) {
  const [v, setV] = useState({ roll: student.roll, name: student.name, height_cm: student.height_cm ?? '', weight_kg: student.weight_kg ?? '', dob: student.dob || '' });
  const [errs, setErrs] = useState({});
  const [err, setErr] = useState('');
  const submit = (e) => {
    e.preventDefault();
    const roll = v.roll.trim();
    const name = v.name.trim();
    if (!roll) return setErr('Enter a roll number.');
    if (!name) return setErr('Enter the student’s full name.');
    if (others.some((x) => x.roll === roll)) return setErr(`Roll ${roll} is already ${others.find((x) => x.roll === roll).name}.`);
    const e2 = {};
    const more = checkDetails(v, e2, true);
    setErrs(e2);
    if (Object.keys(e2).length) return;
    onSave({ roll, name, ...more });
  };
  return (
    <Modal title="Edit student" onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="tf-dlg-row" style={{ gridTemplateColumns: '120px minmax(0, 1fr)' }}>
          <label className="field">Roll number<input value={v.roll} inputMode="numeric" onChange={(e) => { setErr(''); setV({ ...v, roll: e.target.value }); }} /></label>
          <label className="field">Full name<input value={v.name} autoComplete="off" onChange={(e) => { setErr(''); setV({ ...v, name: e.target.value }); }} /></label>
        </div>
        <DetailFields v={v} set={(patch) => { setErr(''); setErrs({}); setV({ ...v, ...patch }); }} errors={errs} prefix="e" />
        {err && <p className="tf-dlg-err" role="alert" style={{ marginTop: 12 }}>{err}</p>}
        <p className="tf-muted" style={{ margin: '12px 0 0' }}>Their past tests and results stay with them.</p>
        <div className="tf-dlg-actions" style={{ marginTop: 16 }}>
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary">Save</button>
        </div>
      </form>
    </Modal>
  );
}

/**
 * Reads the optional details from a form. Puts a message in errs for anything that cannot be read.
 * With clear, an empty box removes a saved value; without it, empty boxes are simply left out.
 */
function checkDetails(v, errs, clear = false) {
  const out = {};
  const h = String(v.height_cm ?? '').trim();
  const w = String(v.weight_kg ?? '').trim();
  const d = String(v.dob ?? '').trim();
  if (h) {
    const n = parseHeight(h);
    if (n == null) errs.height_cm = 'Height in cm, between 40 and 250.';
    else out.height_cm = n;
  } else if (clear) out.height_cm = null;
  if (w) {
    const n = parseWeight(w);
    if (n == null) errs.weight_kg = 'Weight in kg, between 5 and 250.';
    else out.weight_kg = n;
  } else if (clear) out.weight_kg = null;
  if (d) {
    const n = parseDob(d);
    if (!n) errs.dob = 'Enter a real date of birth.';
    else out.dob = n;
  } else if (clear) out.dob = null;
  return out;
}

/** Height, weight and date of birth: optional, as the school keeps them. */
function DetailFields({ v, set, errors = {}, prefix }) {
  const box = (key, label, props) => (
    <Field label={label} id={`${prefix}-${key}`} error={errors[key]}>
      <input id={`${prefix}-${key}`} value={v[key] ?? ''} onChange={(e) => set({ [key]: e.target.value })} aria-invalid={!!errors[key]} aria-describedby={errors[key] ? `${prefix}-${key}-err` : undefined} {...props} />
    </Field>
  );
  return (
    <div className="c-row c-details">
      {box('height_cm', 'Height (cm)', { inputMode: 'decimal', placeholder: 'Optional' })}
      {box('weight_kg', 'Weight (kg)', { inputMode: 'decimal', placeholder: 'Optional' })}
      {box('dob', 'Date of birth', { type: 'date', max: new Date().toISOString().slice(0, 10) })}
    </div>
  );
}
