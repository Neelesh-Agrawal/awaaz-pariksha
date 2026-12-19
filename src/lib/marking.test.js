import { describe, it, expect } from 'vitest';
import { checkMarks, quoteFound, buildMarkPrompt, totalOf } from '../../shared/markAgent.js';
import { mergeAi, teacherSet, approveAll, settled, studentView } from './store/marksLogic.js';
import { handleMark } from '../../server/mark.js';
import { DEMO_QUESTIONS } from './demoData.js';

const answer1 = 'Photosynthesis is how green plants make their own food using sunlight, water and carbon dioxide. It gives out oxygen.';

describe('quoteFound', () => {
  it('finds exact quotes, ignoring case and punctuation, and only whole words', () => {
    expect(quoteFound(answer1, 'green plants make their own food')).toBe(true);
    expect(quoteFound(answer1, 'Gives out OXYGEN.')).toBe(true);
    expect(quoteFound(answer1, 'plants make glucose')).toBe(false);
    expect(quoteFound(answer1, 'ox')).toBe(false);
    expect(quoteFound(answer1, '')).toBe(false);
  });
});

describe('checkMarks', () => {
  const questions = [
    { type: 'text', text: 'What is photosynthesis?', marks: 4, rubric: [{ point: 'Plants make food', marks: 2 }, { point: 'Names sunlight, water, CO2', marks: 1 }, { point: 'Oxygen given out', marks: 1 }] },
    { type: 'mcq', text: 'Which gas?', marks: 2, options: ['O2', 'CO2'], answer_index: 1 },
    { type: 'text', text: 'Why?', marks: 3, rubric: [{ point: 'x', marks: 3 }] },
  ];
  it('keeps quoted marks, removes made-up quotes, caps marks, and marks MCQ by code', () => {
    const ai = {
      questions: [
        {
          q: 1,
          feedback: 'Good.',
          points: [
            { index: 0, awarded: 2, evidence: 'green plants make their own food', reason: 'ok' },
            { index: 1, awarded: 5, evidence: 'sunlight, water and carbon dioxide', reason: 'ok' },
            { index: 2, awarded: 1, evidence: 'releases oxygen into the air', reason: 'invented' },
          ],
        },
      ],
    };
    const out = checkMarks({ questions, answers: [answer1, '', ''], choices: [null, { sel: 1, locked: true }, null] }, ai);
    expect(out[0].ai_marks).toBe(3); // 2 + 1 (capped from 5) + 0 (quote not in answer)
    expect(out[0].ai_detail.points[2].flag).toMatch(/not in the answer/);
    expect(out[0].ai_detail.points[1].flag).toMatch(/capped/);
    expect(out[1]).toMatchObject({ ai_marks: 2, ai_detail: { kind: 'mcq', chosen: 1, correct: 1 } });
    expect(out[2]).toMatchObject({ ai_marks: 0, ai_detail: { kind: 'empty' } });
    expect(totalOf(out)).toBe(5);
  });
  it('leaves written answers for the teacher when there is no AI, and flags unlocked picks', () => {
    const out = checkMarks({ questions, answers: [answer1, '', 'because'], choices: [null, { sel: 0, locked: false }, null] }, null);
    expect(out[0].ai_marks).toBe(null);
    expect(out[0].ai_detail.flags[0]).toMatch(/AI marking is off/);
    expect(out[1].ai_marks).toBe(0);
    expect(out[1].ai_detail.flags[0]).toMatch(/did not lock/);
  });
  it('counts one idea once: the same words cannot earn two points', () => {
    const ai = { questions: [{ q: 1, feedback: '', overall: 'Understands the idea.', extra: [], points: [
      { index: 0, awarded: 2, evidence: 'green plants make their own food', reason: '' },
      { index: 1, awarded: 1, evidence: 'plants make their own food', reason: 'same idea again' },
      { index: 2, awarded: 1, evidence: 'green plants make their own food', reason: 'same quote' },
    ] }] };
    const out = checkMarks({ questions, answers: [answer1, '', ''], choices: [] }, ai);
    expect(out[0].ai_marks).toBe(2);
    expect(out[0].ai_detail.points[1].flag).toMatch(/counts once/);
    expect(out[0].ai_detail.points[2].flag).toMatch(/counts once/);
    expect(out[0].ai_detail.overall).toBe('Understands the idea.');
  });
  it('keeps a correct idea that is not in the guide, with a real quote, inside the cap', () => {
    const ai = { questions: [{ q: 1, feedback: '', overall: '', points: [
      { index: 0, awarded: 2, evidence: 'green plants make their own food', reason: '' },
      { index: 1, awarded: 1, evidence: 'sunlight, water and carbon dioxide', reason: '' },
      { index: 2, awarded: 0, evidence: '', reason: '' },
    ], extra: [
      { point: 'Uses chlorophyll', awarded: 1, evidence: 'make their own food', reason: 'overlaps' },
      { point: 'Made up', awarded: 1, evidence: 'mitochondria power the cell', reason: '' },
    ] }] };
    const out = checkMarks({ questions, answers: [answer1, '', ''], choices: [] }, ai);
    expect(out[0].ai_detail.extra[0]).toMatchObject({ awarded: 0 });
    expect(out[0].ai_detail.extra[0].flag).toMatch(/counts once/);
    expect(out[0].ai_detail.extra[1]).toMatchObject({ awarded: 0 });
    expect(out[0].ai_marks).toBe(3);
  });
  it('lets a new idea fill the room left, never past the question marks', () => {
    const q2 = [{ type: 'text', text: 'Q', marks: 2, rubric: [{ point: 'a', marks: 2 }] }];
    const ans = 'plants need light. roots take up water from the soil.';
    const ai = { questions: [{ q: 1, feedback: '', overall: '', points: [{ index: 0, awarded: 1.5, evidence: 'plants need light', reason: '' }],
      extra: [{ point: 'Roots take water', awarded: 1, evidence: 'roots take up water', reason: '' }] }] };
    const out = checkMarks({ questions: q2, answers: [ans] }, ai);
    expect(out[0].ai_detail.extra[0].awarded).toBe(0.5);
    expect(out[0].ai_marks).toBe(2);
  });
  it('builds a prompt with only answered written questions', () => {
    const p = buildMarkPrompt({ questions, answers: [answer1, '', ''] });
    expect(p.count).toBe(1);
    expect(JSON.parse(p.user).questions[0]).toMatchObject({ q: 1, student_answer: answer1 });
    expect(p.system).toMatch(/word for word/);
    expect(p.system).toMatch(/Mark by meaning/);
    expect(p.system).toMatch(/One idea counts once/);
  });
});

describe('handleMark without a key', () => {
  it('marks multiple choice by code and returns written answers for the teacher', async () => {
    const r = await handleMark('POST', { questions: DEMO_QUESTIONS, answers: ['Plants make food.', '', '', '', ''], choices: [null, null, null, { sel: 1, locked: true }, { sel: 0, locked: true }] }, {});
    expect(r.status).toBe(200);
    expect(r.body.ai).toBe(false);
    expect(r.body.marks).toHaveLength(5);
    expect(r.body.marks[3].ai_marks).toBe(3);
    expect(r.body.marks[4].ai_marks).toBe(0);
  });
  it('uses a fake AI reply and checks it', async () => {
    const fake = async () => ({
      ok: true,
      status: 200,
      json: async () => ({ choices: [{ message: { content: JSON.stringify({ questions: [{ q: 1, feedback: 'ok', points: [{ index: 0, awarded: 2, evidence: 'Plants make food', reason: '' }] }] }) } }] }),
    });
    const r = await handleMark('POST', { questions: DEMO_QUESTIONS, answers: ['Plants make food.'], choices: [] }, { GROQ_API_KEY: 'test' }, fake);
    expect(r.body.ai).toBe(true);
    expect(r.body.marks[0].ai_detail.points[0].awarded).toBeGreaterThan(0);
  });
});

describe('marks rules', () => {
  const sugg = [
    { question_no: 1, max: 4, ai_marks: 3, ai_detail: { kind: 'written' } },
    { question_no: 2, max: 2, ai_marks: 2, ai_detail: { kind: 'mcq' } },
  ];
  it('never overwrites a mark the teacher settled', () => {
    const first = mergeAi([], 'a1', sugg);
    expect(first.map((r) => r.status)).toEqual(['suggested', 'suggested']);
    const changed = [teacherSet(first[0], { teacher_marks: 4 }, 4), first[1]];
    expect(changed[0].status).toBe('changed');
    const again = mergeAi(changed, 'a1', [{ ...sugg[0], ai_marks: 1 }, sugg[1]]);
    expect(again[0]).toMatchObject({ teacher_marks: 4, status: 'changed', ai_marks: 1 });
  });
  it('approves, checks limits, and tells when an attempt is fully marked', () => {
    const rows = mergeAi([], 'a1', sugg);
    expect(teacherSet(rows[0], { teacher_marks: 3 }, 4).status).toBe('approved');
    expect(() => teacherSet(rows[0], { teacher_marks: 5 }, 4)).toThrow(/out of 4/);
    expect(settled(rows, 2)).toBe(false);
    const all = approveAll(rows);
    expect(settled(all, 2)).toBe(true);
    expect(settled(all, 3)).toBe(false);
  });
  it('shows students nothing until results are published', () => {
    const test = { title: 'T', total_marks: 6, questions: [{ text: 'Q1', marks: 4 }, { text: 'Q2', marks: 2 }] };
    const attempt = { submitted_at: '2026-12-12', head_hash: 'abcdef0123' };
    const rows = approveAll(mergeAi([], 'a1', sugg));
    expect(studentView(test, attempt, rows).status).toBe('waiting');
    const v = studentView({ ...test, results_published_at: 'now' }, attempt, rows);
    expect(v).toMatchObject({ status: 'published', seal: 'ABCDEF01' });
    expect(v.questions.map((q) => q.marks)).toEqual([3, 2]);
    // Published, but a late student's marks are not settled yet: still waiting.
    expect(studentView({ ...test, results_published_at: 'now' }, attempt, mergeAi([], 'a2', sugg)).status).toBe('waiting');
    expect(studentView({ ...test, results_published_at: 'now' }, attempt, []).status).toBe('waiting');
  });
});
