import { describe, it, expect } from 'vitest';
import { parseClassList } from './classList.js';
import { createLocalStore, randomCode } from './store/local.js';
import { seedDemo, DEMO_CODE, DEMO_QUESTIONS, DEMO_STUDENTS } from './demoData.js';
import { validatePaper, needsEyes, normalizePaperInput, buildPaperPrompt, toEngineQuestions, PAPER_SCHEMA } from '../../shared/paperAgent.js';
import { handlePaper } from '../../server/paper.js';

const memoryStorage = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};

describe('class list', () => {
  it('reads roll and name in common layouts', () => {
    const { rows, problems } = parseClassList('Roll, Name\n14, Riya Sharma\n15\tTenzin Dorje\n16 Meera Pillai\nAarav Mehta, 11\n12. Kavya Iyer');
    expect(problems).toEqual([]);
    expect(rows).toEqual([
      { roll: '14', name: 'Riya Sharma' },
      { roll: '15', name: 'Tenzin Dorje' },
      { roll: '16', name: 'Meera Pillai' },
      { roll: '11', name: 'Aarav Mehta' },
      { roll: '12', name: 'Kavya Iyer' },
    ]);
  });
  it('flags duplicate rolls and lines without a roll number', () => {
    const { rows, problems } = parseClassList('14, Riya\n14, Kavya\nJust a name');
    expect(rows).toHaveLength(1);
    expect(problems).toHaveLength(2);
    expect(problems[0]).toMatch(/appears twice/);
  });
  it('skips a title and a header above the first student, as in a printed PDF', () => {
    const { rows, problems } = parseClassList('Class 7 A - Student list\nRoll  Name\n1   Aarav Mehta\n2   Ananya Iyer\nJust a name');
    expect(rows).toEqual([{ roll: '1', name: 'Aarav Mehta' }, { roll: '2', name: 'Ananya Iyer' }]);
    expect(problems).toHaveLength(1);
  });
  it('keeps letters in roll numbers, upper-cased', () => {
    expect(parseClassList('r103, Kavya Raman').rows).toEqual([{ roll: 'R103', name: 'Kavya Raman' }]);
  });
});

describe('paper checks', () => {
  it('spots questions that need eyes', () => {
    expect(needsEyes('Look at the diagram and name the parts.')).toBe(true);
    expect(needsEyes('Label the parts of a flower.')).toBe(true);
    expect(needsEyes('What is shown below?')).toBe(true);
    expect(needsEyes('Why do leaves need chlorophyll?')).toBe(false);
    expect(needsEyes('Explain why the sky looks blue.')).toBe(false);
  });

  it('accepts the demo paper with no warnings', () => {
    const r = validatePaper({ title: 'Demo', questions: DEMO_QUESTIONS }, { totalMarks: 20 });
    expect(r.warnings).toEqual([]);
    expect(r.total).toBe(20);
    expect(r.questions).toHaveLength(5);
  });

  it('warns on wrong totals, rubric sums, visual questions and broken MCQs', () => {
    const r = validatePaper(
      {
        questions: [
          { type: 'text', text: 'Look at the figure. What is it?', marks: 2, rubric: [{ point: 'Names it', marks: 2 }] },
          { type: 'text', text: 'Why do plants need water?', marks: 3, rubric: [{ point: 'Water is a raw material', marks: 1 }] },
          { type: 'mcq', text: 'Pick one', marks: 1, options: ['A', 'A'], answer_index: -1, rubric: [{ point: 'Right', marks: 1 }] },
          { type: 'text', text: '   ', marks: 5 },
        ],
      },
      { totalMarks: 10 },
    );
    const kinds = r.warnings.map((w) => w.kind);
    expect(r.questions).toHaveLength(3); // the blank one is dropped
    expect(kinds).toContain('visual');
    expect(kinds).toContain('rubric');
    expect(kinds).toContain('answer');
    expect(kinds).toContain('options');
    expect(kinds).toContain('total');
  });

  it('never throws on rubbish', () => {
    expect(validatePaper(null).warnings[0].kind).toBe('empty');
    expect(validatePaper({ questions: 'nope' }).questions).toEqual([]);
  });

  it('turns questions into what the exam engine reads', () => {
    expect(toEngineQuestions(DEMO_QUESTIONS.slice(3, 4))).toEqual([{ type: 'mcq', marks: 3, text: DEMO_QUESTIONS[3].text, options: DEMO_QUESTIONS[3].options }]);
    expect(toEngineQuestions(DEMO_QUESTIONS.slice(0, 1))[0].options).toEqual([]);
  });

  it('keeps the request inside limits', () => {
    const i = normalizePaperInput({ written: 99, mcq: 99, totalMarks: -5, language: 'fr', syllabus: 'x'.repeat(9000) });
    expect(i.written).toBe(30);
    expect(i.mcq).toBe(0);
    expect(i.totalMarks).toBe(1);
    expect(i.language).toBe('en-IN');
    expect(i.syllabus).toHaveLength(6000);
  });

  it('tells the AI to stay voice-answerable and within the syllabus', () => {
    const { system, user } = buildPaperPrompt({ chapters: 'Photosynthesis', written: 2, mcq: 1, totalMarks: 10, note: 'easier' });
    expect(system).toMatch(/ONLY the chapters/);
    expect(system).toMatch(/without seeing anything/);
    expect(user).toMatch(/2 written questions and 1 multiple-choice/);
    expect(user).toMatch(/easier/);
  });

  it('has a strict schema (every property required, no extras)', () => {
    const item = PAPER_SCHEMA.properties.questions.items;
    expect(item.additionalProperties).toBe(false);
    expect(item.required.sort()).toEqual(Object.keys(item.properties).sort());
  });
});

describe('paper API', () => {
  const env = { GROQ_API_KEY: 'test-key' };
  const reply = (content, status = 200) => async () => ({ ok: status < 400, status, json: async () => ({ choices: [{ message: { content: JSON.stringify(content) } }] }) });

  it('is off without a key', async () => {
    expect((await handlePaper('GET', null, {})).body.enabled).toBe(false);
    expect((await handlePaper('POST', { input: { chapters: 'x' } }, {})).body.enabled).toBe(false);
  });

  it('needs chapters or syllabus', async () => {
    const r = await handlePaper('POST', { input: {} }, env, reply({}));
    expect(r.status).toBe(400);
  });

  it('returns a checked paper', async () => {
    const r = await handlePaper('POST', { input: { chapters: 'Photosynthesis', totalMarks: 20, written: 3, mcq: 2 } }, env, reply({ title: 'Photosynthesis', questions: DEMO_QUESTIONS }));
    expect(r.status).toBe(200);
    expect(r.body.questions).toHaveLength(5);
    expect(r.body.warnings).toEqual([]);
  });

  it('falls back to the second model when the first is busy', async () => {
    const calls = [];
    const fetchImpl = async (url, opts) => {
      calls.push(JSON.parse(opts.body).model);
      if (calls.length === 1) return { ok: false, status: 429, json: async () => ({}) };
      return reply({ title: 'T', questions: DEMO_QUESTIONS.slice(0, 1) })();
    };
    const r = await handlePaper('POST', { input: { chapters: 'Photosynthesis', totalMarks: 5 } }, env, fetchImpl);
    expect(calls).toEqual(['openai/gpt-oss-120b', 'openai/gpt-oss-20b']);
    expect(r.body.questions).toHaveLength(1);
  });
});

describe('one-device store', () => {
  it('signs in, sets up a school, and keeps classes and lists', async () => {
    const s = createLocalStore(memoryStorage());
    expect(await s.getSession()).toBeNull();
    await s.signIn('t@example.com');
    expect((await s.getSession()).onboarded).toBe(false);
    await s.onboard({ schoolName: 'School', teacherName: 'Ms Rao' });
    expect((await s.me()).teacher.name).toBe('Ms Rao');
    const c = await s.createClass({ name: 'Class 8', section: 'B' });
    await s.replaceStudents(c.id, [{ roll: '1', name: 'A' }, { roll: '2', name: 'B' }]);
    expect(await s.listStudents(c.id)).toHaveLength(2);
    await s.replaceStudents(c.id, [{ roll: '3', name: 'C' }]);
    expect((await s.listStudents(c.id)).map((x) => x.roll)).toEqual(['3']);
  });

  it('publishes with a 6-digit code and locks the questions', async () => {
    const s = createLocalStore(memoryStorage());
    await s.signIn();
    await s.onboard({ schoolName: 'S', teacherName: 'T' });
    const t = await s.saveTest({ title: 'Quiz', questions: DEMO_QUESTIONS });
    expect(t.status).toBe('draft');
    const code = await s.publishTest(t.id);
    expect(code).toMatch(/^\d{6}$/);
    expect((await s.findTestByCode(code)).id).toBe(t.id);
    await expect(s.saveTest({ id: t.id, questions: [] })).rejects.toThrow(/Unpublish/);
    await s.unpublishTest(t.id);
    expect(await s.findTestByCode(code)).toBeNull();
    await s.saveTest({ id: t.id, questions: DEMO_QUESTIONS.slice(0, 2) });
    expect(await s.publishTest(t.id)).toBe(code); // same code when published again
  });

  it('refuses to publish an empty test', async () => {
    const s = createLocalStore(memoryStorage());
    await s.signIn();
    await s.onboard({ schoolName: 'S', teacherName: 'T' });
    const t = await s.saveTest({ title: 'Empty' });
    await expect(s.publishTest(t.id)).rejects.toThrow(/at least one question/);
  });

  it('seeds the demo class and backup test once, with the demo code', async () => {
    const s = createLocalStore(memoryStorage());
    await s.signIn();
    await s.onboard({ schoolName: 'S', teacherName: 'T' });
    const a = await seedDemo(s);
    const b = await seedDemo(s);
    expect(a.code).toBe(DEMO_CODE);
    expect(b).toEqual(a);
    expect(await s.listStudents(a.classId)).toHaveLength(DEMO_STUDENTS.length);
    expect(await s.listTests()).toHaveLength(1);
  });

  it('makes codes that avoid taken ones', () => {
    const taken = new Set(['123456']);
    for (let i = 0; i < 50; i++) expect(taken.has(randomCode(taken))).toBe(false);
  });
});

describe('class list with height, weight and date of birth', () => {
  it('reads a header row in any order, with units and Indian dates', async () => {
    const { parseClassList } = await import('./classList.js');
    const { rows, problems } = parseClassList('Name\tRoll No\tDOB\tWeight\tHeight\nRiya Sharma\t14\t12/03/2014\t36 kg\t142 cm\nKavya Iyer\t15\t\t\t1.38');
    expect(problems).toEqual([]);
    expect(rows).toEqual([
      { roll: '14', name: 'Riya Sharma', height_cm: 142, weight_kg: 36, dob: '2014-03-12' },
      { roll: '15', name: 'Kavya Iyer', height_cm: 138 },
    ]);
  });
  it('reads details after the name without a header, and flags bad values', async () => {
    const { parseClassList } = await import('./classList.js');
    expect(parseClassList('14, Riya Sharma, 142, 36, 12 March 2014').rows[0]).toEqual({ roll: '14', name: 'Riya Sharma', height_cm: 142, weight_kg: 36, dob: '2014-03-12' });
    expect(parseClassList('14, Riya Sharma').rows[0]).toEqual({ roll: '14', name: 'Riya Sharma' });
    const bad = parseClassList('Roll, Name, Height, Date of birth\n14, Riya, 900, 31/02/2014');
    expect(bad.problems.join(' ')).toMatch(/height "900"/);
    expect(bad.problems.join(' ')).toMatch(/date of birth "31\/02\/2014"/);
  });
  it('reads Excel day numbers as dates and works out age', async () => {
    const { parseDob, ageOn } = await import('./classList.js');
    expect(parseDob('41710')).toBe('2014-03-12');
    expect(parseDob('2014-03-12')).toBe('2014-03-12');
    expect(ageOn('2014-03-12', new Date(2026, 11, 19))).toBe(12);
  });
});

describe('classes grouped by grade', () => {
  it('puts Class 6, 6, VI and Std 6 in one grade, and splits 6B', async () => {
    const { gradeOf, splitClass } = await import('../teacher/util.js');
    expect(['Class 6', '6', 'VI', 'Std 6'].map((n) => gradeOf(n).key)).toEqual(['Class 6', 'Class 6', 'Class 6', 'Class 6']);
    expect(gradeOf('Nursery').key).toBe('Nursery');
    expect(splitClass('6B')).toEqual({ name: 'Class 6', section: 'B' });
    expect(splitClass('Class 10-c')).toEqual({ name: 'Class 10', section: 'C' });
    expect(splitClass('VII a')).toEqual({ name: 'Class 7', section: 'A' });
    expect(splitClass('8', 'd')).toEqual({ name: 'Class 8', section: 'D' });
    expect(splitClass('Class 8')).toEqual({ name: 'Class 8', section: '' });
  });
});
