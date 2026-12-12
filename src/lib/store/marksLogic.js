// Rules for mark rows, shared by both stores so they behave the same.
// A row: { attempt_id, question_no, ai_marks, ai_detail, teacher_marks, comment, status }.
// status: 'suggested' (AI only, nothing settled) | 'approved' (teacher accepted the AI mark)
//       | 'changed' (teacher gave a different mark). A new AI run never overwrites a settled mark.

/** New AI suggestions merged into the rows already saved for one attempt. */
export function mergeAi(existing, attemptId, suggestions) {
  return suggestions.map((s) => {
    const old = existing.find((r) => r.question_no === s.question_no);
    const settled = old && old.status !== 'suggested';
    return {
      ...(old || {}),
      attempt_id: attemptId,
      question_no: s.question_no,
      ai_marks: s.ai_marks,
      ai_detail: { ...s.ai_detail, max: s.max },
      teacher_marks: settled ? old.teacher_marks : null,
      comment: old?.comment || '',
      status: settled ? old.status : 'suggested',
    };
  });
}

/** The teacher sets (or confirms) one mark. teacher_marks null means "back to the suggestion". */
export function teacherSet(row, { teacher_marks, comment }, max) {
  const next = { ...row };
  if (comment !== undefined) next.comment = String(comment);
  if (teacher_marks !== undefined) {
    if (teacher_marks === null || teacher_marks === '') {
      next.teacher_marks = null;
      next.status = 'suggested';
    } else {
      let n = Math.round(Number(teacher_marks) * 2) / 2;
      if (!Number.isFinite(n) || n < 0) throw new Error('Marks must be 0 or more.');
      if (max != null && n > max) throw new Error(`This question is out of ${max}.`);
      next.teacher_marks = n;
      next.status = row.ai_marks != null && n === Number(row.ai_marks) ? 'approved' : 'changed';
    }
  }
  return next;
}

/** "Approve all": every suggestion with an AI mark becomes the teacher's mark. */
export function approveAll(rows) {
  return rows.map((r) => (r.status === 'suggested' && r.ai_marks != null ? { ...r, teacher_marks: Number(r.ai_marks), status: 'approved' } : r));
}

/** Is this attempt fully marked? Every question has a settled mark. */
export function settled(rows, questionCount) {
  if (rows.length < questionCount) return false;
  return rows.every((r) => r.status !== 'suggested' && r.teacher_marks != null);
}

/** What a student sees once results are published. */
export function studentView(test, attempt, rows) {
  const seal = attempt.head_hash ? attempt.head_hash.slice(0, 8).toUpperCase() : null;
  if (!attempt.submitted_at) return { status: 'not_submitted', title: test.title };
  if (!test.results_published_at) return { status: 'waiting', title: test.title, seal };
  // Published, but this student's marks are not all settled yet (for example a late submission).
  const qCount = (test.questions || []).length;
  const done = rows.filter((r) => r.status === 'approved' || r.status === 'changed');
  if (!done.length || (qCount && done.length < qCount)) return { status: 'waiting', title: test.title, seal };
  return {
    status: 'published',
    title: test.title,
    seal,
    total_marks: test.total_marks,
    questions: rows
      .filter((r) => r.status === 'approved' || r.status === 'changed')
      .sort((a, b) => a.question_no - b.question_no)
      .map((r) => ({
        question_no: r.question_no,
        text: test.questions?.[r.question_no - 1]?.text || '',
        max: Number(test.questions?.[r.question_no - 1]?.marks) || 0,
        marks: r.teacher_marks ?? r.ai_marks,
        feedback: r.comment || r.ai_detail?.feedback || '',
      })),
  };
}
