// AI mark suggestions, checked by code. Used by the server (/api/mark) and the teacher app.
//
// Rules that make this safe to show a teacher:
//   1. Multiple choice is marked by code, never by AI.
//   2. For written answers the AI marks each rubric point, and must quote the words in the
//      student's answer that earn it. Code checks that every quote really is in the answer;
//      a quote that is not there earns nothing and is flagged.
//   3. Marks are clamped to each point's maximum, in half-mark steps.
//   4. The AI only suggests. The teacher approves or changes every mark.
//   5. The student's answer is never rewritten, by AI or by code.
//   6. The marking guide is a guide, not a word list: marks go for meaning. One idea said in
//      several ways counts once (code refuses the same words earning two points), and a correct,
//      relevant idea that is not in the guide can be suggested as an extra, inside the cap.

export const MARK_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['questions'],
  properties: {
    questions: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['q', 'points', 'extra', 'overall', 'feedback'],
        properties: {
          q: { type: 'integer' },
          extra: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['point', 'awarded', 'evidence', 'reason'],
              properties: {
                point: { type: 'string' },
                awarded: { type: 'number' },
                evidence: { type: 'string' },
                reason: { type: 'string' },
              },
            },
          },
          overall: { type: 'string' },
          points: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['index', 'awarded', 'evidence', 'reason'],
              properties: {
                index: { type: 'integer' },
                awarded: { type: 'number' },
                evidence: { type: 'string' },
                reason: { type: 'string' },
              },
            },
          },
          feedback: { type: 'string' },
        },
      },
    },
  },
};

/** Lower case, no punctuation, single spaces: for checking that a quote is in an answer. */
export const flatten = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[‘’]/g, "'")
    .replace(/[^\p{L}\p{N}'\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export const quoteFound = (answer, quote) => {
  const q = flatten(quote);
  return !!q && ` ${flatten(answer)} `.includes(` ${q} `);
};

const half = (n) => Math.round(Number(n) * 2) / 2;
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const sum = (xs) => xs.reduce((a, b) => a + (Number(b) || 0), 0);

/** Written questions that the AI should look at: they have marking points and an answer. */
export function toMark(questions, answers) {
  return questions
    .map((q, i) => ({ q, i, answer: String(answers[i] || '').trim() }))
    .filter(({ q, answer }) => q.type !== 'mcq' && (q.rubric || []).length && answer);
}

export function buildMarkPrompt({ questions, answers, subject = '', language = 'en-IN', doubts = [] }) {
  const items = toMark(questions, answers);
  const system = [
    'You suggest marks for a school test taken by a blind student who answered by voice.',
    'The answer text came from speech recognition, so ignore spelling, grammar, filler words, repeated words and words that sound alike (for example "sell" for "cell") when the meaning is clear.',
    '"unsure_words" lists words the speech recogniser was unsure of, with what else it heard. If the other hearing fits the meaning, treat it as what the student said.',
    'The marking points are a guide, not a list of words to find. Mark by meaning: give a point when the answer says that idea in any words, and judge the overall understanding of the question and whether the concept is applied correctly.',
    'Usually each marking point is one separate idea worth its marks; an answer worth N marks needs N relevant, different ideas.',
    'One idea counts once. Students often say the same idea in different ways to make it look like several points: if two sentences say the same thing, they earn one point only. Never use the same words as evidence for two points.',
    'Words that do not answer the question earn nothing, however many there are.',
    'Give marks only for what the answer actually says. Do not reward what the student might have meant but did not say.',
    'For every point with marks above 0, "evidence" must be copied word for word from the student answer: a short exact quote of 2 to 15 words. Never write evidence in your own words. If the point is not met, awarded is 0 and evidence is "".',
    'Partial marks are allowed in steps of 0.5, never above the marks for that point.',
    '"extra": after marking the points, read the answer again for correct ideas that answer the question but match none of the marking points (the guide cannot list every right answer). List each such idea with an exact quote and up to 1 mark. Do not list an idea that repeats a point already given, or one that is wrong or off the question. If there is none, "extra" is []. The teacher decides whether to keep it.',
    '"overall" is one short sentence for the teacher on how well the student understood the question and applied the concept.',
    '"reason" is one short sentence for the teacher. "feedback" is one or two short, kind sentences for the student: what was good, and what was missing.',
    `The test language is ${language}. Write reason and feedback in simple English.`,
  ].join('\n');
  const user = JSON.stringify({
    subject,
    questions: items.map(({ q, i, answer }) => ({
      q: i + 1,
      question: q.text,
      marking_points: (q.rubric || []).map((r, k) => ({ index: k, point: r.point, marks: Number(r.marks) || 0 })),
      model_answer: q.model_answer || '',
      student_answer: answer,
      // Words the speech recogniser was unsure of, and what else it heard. A likely recognition slip.
      unsure_words: doubts.filter((d) => d.q === i + 1).flatMap((d) => d.words.map((w) => ({ word: w, also_heard: d.heardAs }))).slice(0, 8),
    })),
  });
  return { system, user, count: items.length };
}

/**
 * Marks one submission. ai is the AI reply ({questions:[...]}) or null when there is no AI.
 * Returns [{ question_no, max, ai_marks, ai_detail }] for every question, in order.
 * ai_detail: { kind: 'mcq' | 'written' | 'empty' | 'manual', points, feedback, chosen, correct, flags }.
 */
export function checkMarks({ questions, answers = [], choices = [] }, ai) {
  const byQ = new Map((ai?.questions || []).map((x) => [Number(x.q), x]));
  return questions.map((q, i) => {
    const max = Number(q.marks) || 0;
    const question_no = i + 1;
    if (q.type === 'mcq') {
      const chosen = choices[i]?.sel ?? null;
      const correct = Number.isInteger(q.answer_index) && q.answer_index >= 0 ? q.answer_index : null;
      const flags = [];
      if (correct === null) flags.push('No correct option was set: mark by hand.');
      if (chosen !== null && choices[i] && !choices[i].locked) flags.push('The student picked this option but did not lock it.');
      return {
        question_no, max,
        ai_marks: correct === null ? null : chosen === correct ? max : 0,
        ai_detail: { kind: 'mcq', chosen, correct, points: [], feedback: '', flags },
      };
    }
    const answer = String(answers[i] || '').trim();
    if (!answer) return { question_no, max, ai_marks: 0, ai_detail: { kind: 'empty', points: [], feedback: 'No answer was given.', flags: [] } };
    const rubric = q.rubric || [];
    if (!rubric.length) return { question_no, max, ai_marks: null, ai_detail: { kind: 'manual', points: [], feedback: '', flags: ['No marking points: mark by hand.'] } };
    const got = byQ.get(question_no);
    if (!got) {
      return {
        question_no, max, ai_marks: null,
        ai_detail: { kind: 'manual', points: rubric.map((r) => ({ point: r.point, max: Number(r.marks) || 0, awarded: 0, evidence: '', reason: '', flag: '' })), feedback: '', flags: [ai ? 'The AI did not mark this question: mark by hand.' : 'AI marking is off: mark by hand.'] },
      };
    }
    const flags = [];
    const used = []; // [flattened quote, point number] already earning marks
    const overlap = (ev) => {
      const f = flatten(ev);
      return used.find(([u]) => f && (u.includes(f) || f.includes(u)));
    };
    const points = rubric.map((r, k) => {
      const pmax = Number(r.marks) || 0;
      const p = (got.points || []).find((x) => Number(x.index) === k);
      if (!p) return { point: r.point, max: pmax, awarded: 0, evidence: '', reason: '', flag: 'Not checked by the AI.' };
      let awarded = clamp(half(p.awarded), 0, pmax);
      let flag = '';
      const evidence = String(p.evidence || '').trim();
      const twice = awarded > 0 && evidence ? overlap(evidence) : null;
      if (awarded > 0 && !evidence) {
        awarded = 0;
        flag = 'No quote from the answer, so no marks.';
      } else if (awarded > 0 && !quoteFound(answer, evidence)) {
        awarded = 0;
        flag = 'The quote is not in the answer, so no marks.';
      } else if (twice) {
        awarded = 0;
        flag = `The same words already earned point ${twice[1]}: one idea counts once.`;
      }
      if (Number(p.awarded) > pmax) flag = flag || `The AI gave more than ${pmax}; capped.`;
      if (flag) flags.push(`Point ${k + 1}: ${flag}`);
      if (awarded > 0) used.push([flatten(evidence), k + 1]);
      return { point: r.point, max: pmax, awarded, evidence: awarded > 0 ? evidence : '', reason: String(p.reason || ''), flag };
    });
    // Correct ideas that are not in the guide: kept only with a real, new quote, and only inside the cap.
    let room = Math.max(0, (max || 0) - sum(points.map((p) => p.awarded)));
    const extra = (Array.isArray(got.extra) ? got.extra : []).slice(0, 4).map((x) => {
      const evidence = String(x?.evidence || '').trim();
      let awarded = clamp(half(x?.awarded), 0, 1);
      let flag = '';
      if (awarded > 0 && (!evidence || !quoteFound(answer, evidence))) {
        awarded = 0;
        flag = 'The quote is not in the answer, so no marks.';
      } else if (awarded > 0 && overlap(evidence)) {
        awarded = 0;
        flag = 'Same idea as a marking point already given: one idea counts once.';
      } else if (awarded > room) {
        awarded = half(Math.floor(room * 2) / 2);
        flag = awarded ? 'Reduced so the question stays within its marks.' : 'The question already has full marks.';
      }
      room -= awarded;
      if (awarded > 0) used.push([flatten(evidence), 'extra']);
      return { point: String(x?.point || '').slice(0, 300), awarded, evidence: awarded > 0 ? evidence : '', reason: String(x?.reason || ''), flag };
    }).filter((x) => x.point);
    const total = clamp(half(sum(points.map((p) => p.awarded)) + sum(extra.map((x) => x.awarded))), 0, max || Infinity);
    return { question_no, max, ai_marks: total, ai_detail: { kind: 'written', points, extra, overall: String(got.overall || ''), feedback: String(got.feedback || ''), flags } };
  });
}

/** The mark a teacher has settled on (or the suggestion while nothing is settled). */
export const finalMark = (m) => (m == null ? null : m.teacher_marks ?? m.ai_marks ?? null);
export const totalOf = (marks) => sum(marks.map(finalMark));
