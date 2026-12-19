// The question-paper agent: what we ask the AI for, and the checks on what comes back.
// Shared by the server (which calls the AI) and the browser (which shows the warnings).
// The AI only drafts. Nothing reaches a student until a teacher approves and publishes it.

export const PAPER_LIMITS = { maxQuestions: 30, maxSyllabus: 6000, maxMarks: 200 };

// Words that usually mean the question needs eyes: a blind student cannot answer it by voice.
const VISUAL = /\b(figure|fig\.|diagram|graph|picture|image|photo|map|chart|shown (?:above|below|here)|given (?:above|below)|table (?:above|below)|look at|observe the|see the|label the|draw|sketch|colou?r the|identify the (?:part|figure))\b/i;

export const PAPER_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'questions'],
  properties: {
    title: { type: 'string' },
    questions: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['type', 'text', 'marks', 'chapter', 'concept', 'options', 'answer_index', 'rubric', 'model_answer'],
        properties: {
          type: { type: 'string', enum: ['text', 'mcq'] },
          text: { type: 'string' },
          marks: { type: 'number' },
          chapter: { type: 'string' },
          concept: { type: 'string' },
          options: { type: 'array', items: { type: 'string' } },
          answer_index: { type: 'integer' },
          rubric: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['point', 'marks'],
              properties: { point: { type: 'string' }, marks: { type: 'number' } },
            },
          },
          model_answer: { type: 'string' },
        },
      },
    },
  },
};

const clean = (s, max = 400) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const num = (v, lo, hi, d) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};

/** Normalise what the teacher typed into the request form. */
export function normalizePaperInput(raw = {}) {
  const written = Math.round(num(raw.written, 0, PAPER_LIMITS.maxQuestions, 4));
  const mcq = Math.round(num(raw.mcq, 0, PAPER_LIMITS.maxQuestions - written, 2));
  return {
    board: clean(raw.board, 60) || 'CBSE',
    className: clean(raw.className, 40),
    subject: clean(raw.subject, 60),
    chapters: clean(raw.chapters, 600),
    syllabus: String(raw.syllabus ?? '').trim().slice(0, PAPER_LIMITS.maxSyllabus),
    written,
    mcq,
    totalMarks: Math.round(num(raw.totalMarks, 1, PAPER_LIMITS.maxMarks, 20)),
    language: ['en-IN', 'hi-IN', 'ta-IN'].includes(raw.language) ? raw.language : 'en-IN',
    note: clean(raw.note, 400), // "what to change" when the teacher asks for a new draft
  };
}

const LANGUAGE_NAMES = { 'en-IN': 'English', 'hi-IN': 'Hindi (everyday words; keep the textbook term in brackets)', 'ta-IN': 'Tamil (everyday words; keep the textbook term in brackets)' };

export function buildPaperPrompt(input) {
  const i = normalizePaperInput(input);
  const system = [
    'You draft school question papers for blind and low-vision students, who hear each question and answer by voice.',
    'A teacher will check, edit and approve your draft. You never decide anything final.',
    'Rules:',
    '1. Use ONLY the chapters and syllabus text the teacher gives. Do not add topics from elsewhere. If the syllabus text is short, stay close to it.',
    '2. Every question must be answerable by voice without seeing anything: no figures, diagrams, graphs, maps, tables, pictures, "look at", "label" or "draw".',
    '3. Test understanding of concepts, not memorised wording: ask why, how, compare, explain, give an example, apply to a situation.',
    '4. Keep each question short and clear when read aloud: one idea per question, plain words.',
    '5. Marks of all questions must add up exactly to the total. For each question, the rubric marks must add up exactly to that question\'s marks.',
    '6. Written questions ("text"): options = [], answer_index = -1, a rubric with one point per mark (2 marks = 2 points of 1 mark, at most 8 points, a 0.5 point for half marks); each point is a separate, relevant idea a teacher can check in a spoken answer, and no two points say the same thing; and a short model answer.',
    '7. Multiple-choice questions ("mcq"): exactly 4 short options that sound different when read aloud, answer_index 0-3, rubric = one point for the correct option, model_answer = the correct option.',
    '8. chapter = which given chapter it tests; concept = the idea it checks, in 2-6 words.',
    `9. Write questions, options and model answers in ${LANGUAGE_NAMES[i.language]}.`,
  ].join('\n');
  const user = [
    `Board: ${i.board}`,
    `Class: ${i.className || 'not given'}`,
    `Subject: ${i.subject || 'not given'}`,
    `Chapters: ${i.chapters || 'not given'}`,
    i.syllabus ? `Syllabus text from the teacher:\n"""\n${i.syllabus}\n"""` : 'No syllabus text given: use only what the chapter names clearly cover at this class level.',
    `Make ${i.written} written questions and ${i.mcq} multiple-choice questions, ${i.totalMarks} marks in total.`,
    i.note ? `The teacher asked for these changes to the last draft: ${i.note}` : '',
    'Give the paper a short title.',
  ].filter(Boolean).join('\n');
  return { system, user, input: i };
}

export const needsEyes = (text) => VISUAL.test(String(text || ''));

/**
 * Check and tidy a draft paper (from the AI, a PDF or the teacher's edits).
 * Returns { title, questions, warnings }. Never throws; drops what cannot be used.
 * Each warning: { q: question index or null, kind, message }.
 */
export function validatePaper(raw, input = {}) {
  const warnings = [];
  const list = Array.isArray(raw?.questions) ? raw.questions : [];
  const questions = [];
  for (const q of list.slice(0, PAPER_LIMITS.maxQuestions)) {
    const text = clean(q?.text, 600);
    if (!text) continue;
    const type = q?.type === 'mcq' ? 'mcq' : 'text';
    let options = type === 'mcq' ? (Array.isArray(q?.options) ? q.options.map((o) => clean(o, 160)).filter(Boolean).slice(0, 6) : []) : [];
    let answerIndex = type === 'mcq' ? Math.round(num(q?.answer_index, -1, options.length - 1, -1)) : -1;
    const marks = Math.round(num(q?.marks, 0, PAPER_LIMITS.maxMarks, 1) * 2) / 2;
    const rubric = (Array.isArray(q?.rubric) ? q.rubric : [])
      .map((r) => ({ point: clean(r?.point, 240), marks: Math.round(num(r?.marks, 0, PAPER_LIMITS.maxMarks, 0) * 2) / 2 }))
      .filter((r) => r.point);
    questions.push({
      type,
      text,
      marks,
      chapter: clean(q?.chapter, 80),
      concept: clean(q?.concept, 80),
      options,
      answer_index: answerIndex,
      rubric,
      model_answer: clean(q?.model_answer, 800),
    });
  }

  questions.forEach((q, k) => {
    const n = k + 1;
    if (needsEyes(q.text) || q.options.some(needsEyes)) {
      warnings.push({ q: k, kind: 'visual', message: `Question ${n} may need eyes (a figure, diagram or "look at"). A blind student cannot answer it by voice. Rewrite or remove it.` });
    }
    if (q.type === 'mcq') {
      if (q.options.length < 2) warnings.push({ q: k, kind: 'options', message: `Question ${n} is multiple choice but has fewer than 2 options.` });
      if (q.answer_index < 0) warnings.push({ q: k, kind: 'answer', message: `Question ${n} has no correct option marked.` });
      const seen = new Set(q.options.map((o) => o.toLowerCase()));
      if (seen.size < q.options.length) warnings.push({ q: k, kind: 'options', message: `Question ${n} has two options that are the same.` });
    }
    if (!q.rubric.length) {
      warnings.push({ q: k, kind: 'rubric', message: `Question ${n} has no marking points yet. Add them so marks can be suggested.` });
    } else {
      const sum = q.rubric.reduce((a, r) => a + r.marks, 0);
      if (Math.abs(sum - q.marks) > 0.01) warnings.push({ q: k, kind: 'rubric', message: `Question ${n}: marking points add up to ${sum}, but the question is worth ${q.marks}.` });
    }
  });

  const total = questions.reduce((a, q) => a + q.marks, 0);
  const want = Number(input?.totalMarks);
  if (Number.isFinite(want) && want > 0 && Math.abs(total - want) > 0.01) {
    warnings.push({ q: null, kind: 'total', message: `The questions add up to ${total} marks, not ${want}.` });
  }
  if (!questions.length) warnings.push({ q: null, kind: 'empty', message: 'No usable questions were found.' });

  return { title: clean(raw?.title, 140), questions, warnings, total };
}

/** The shape the exam engine reads: { type, marks, text, options }. */
export function toEngineQuestions(questions) {
  return (questions || []).map((q) => ({ type: q.type, marks: q.marks, text: q.text, options: q.type === 'mcq' ? q.options : [] }));
}
