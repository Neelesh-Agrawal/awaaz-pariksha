// Demo data for the finale and for trying the platform: one class of made-up students, a short
// syllabus, and one ready-made test (code 427913) to fall back on if live AI drafting fails.
// The names are invented. Do not replace them with real students' names.

export const DEMO_SCHOOL = 'Demo School for the Blind';
export const DEMO_CODE = '427913';

export const DEMO_STUDENTS = [
  { roll: '11', name: 'Aarav Mehta' },
  { roll: '12', name: 'Kavya Iyer' },
  { roll: '13', name: 'Imran Shaikh' },
  { roll: '14', name: 'Riya Sharma' },
  { roll: '15', name: 'Tenzin Dorje' },
  { roll: '16', name: 'Meera Pillai' },
];

export const DEMO_SYLLABUS = `Photosynthesis: green plants make their own food. Leaves take in carbon dioxide from the air through tiny pores called stomata. Roots take in water. Chlorophyll, the green pigment in leaves, traps the energy of sunlight. Using this energy, the plant turns carbon dioxide and water into glucose (a sugar) and gives out oxygen. Glucose is stored as starch or used for energy. Plants are called producers because almost all other living things depend on the food they make. Without sunlight, photosynthesis stops.`;

export const DEMO_REQUEST = {
  board: 'CBSE',
  className: 'Class 8',
  subject: 'Science',
  chapters: 'Photosynthesis',
  syllabus: DEMO_SYLLABUS,
  written: 3,
  mcq: 2,
  totalMarks: 20,
  language: 'en-IN',
};

// A hand-checked backup paper, in the same shape the AI returns.
export const DEMO_QUESTIONS = [
  {
    type: 'text',
    text: 'What is photosynthesis? Explain it in your own words.',
    marks: 5,
    chapter: 'Photosynthesis',
    concept: 'Meaning of photosynthesis',
    options: [],
    answer_index: -1,
    rubric: [
      { point: 'Says green plants make their own food', marks: 2 },
      { point: 'Mentions sunlight as the source of energy', marks: 1 },
      { point: 'Mentions carbon dioxide and water as what the plant uses', marks: 2 },
    ],
    model_answer: 'Photosynthesis is how green plants make their own food. Using the energy of sunlight, they turn carbon dioxide from the air and water from the soil into glucose, and give out oxygen.',
  },
  {
    type: 'text',
    text: 'Why do leaves need chlorophyll?',
    marks: 4,
    chapter: 'Photosynthesis',
    concept: 'Role of chlorophyll',
    options: [],
    answer_index: -1,
    rubric: [
      { point: 'Chlorophyll traps or absorbs the energy of sunlight', marks: 2 },
      { point: 'This energy is used to make food (glucose)', marks: 2 },
    ],
    model_answer: 'Chlorophyll traps the energy of sunlight, and the leaf uses that energy to turn carbon dioxide and water into food.',
  },
  {
    type: 'text',
    text: 'A plant is kept in a dark cupboard for a week. What will happen to its food making, and why?',
    marks: 5,
    chapter: 'Photosynthesis',
    concept: 'Sunlight is needed',
    options: [],
    answer_index: -1,
    rubric: [
      { point: 'Food making (photosynthesis) stops or slows down', marks: 2 },
      { point: 'Because there is no sunlight to give energy', marks: 2 },
      { point: 'The plant uses up its stored food or becomes weak', marks: 1 },
    ],
    model_answer: 'Photosynthesis stops because there is no sunlight to provide energy, so the plant cannot make food and uses up its stored starch.',
  },
  {
    type: 'mcq',
    text: 'Which gas do leaves take in from the air for photosynthesis?',
    marks: 3,
    chapter: 'Photosynthesis',
    concept: 'Raw materials',
    options: ['Oxygen', 'Carbon dioxide', 'Nitrogen', 'Hydrogen'],
    answer_index: 1,
    rubric: [{ point: 'Chooses carbon dioxide', marks: 3 }],
    model_answer: 'Carbon dioxide',
  },
  {
    type: 'mcq',
    text: 'Why are plants called producers?',
    marks: 3,
    chapter: 'Photosynthesis',
    concept: 'Plants as producers',
    options: ['They grow very tall', 'They make their own food', 'They live for many years', 'They need a lot of water'],
    answer_index: 1,
    rubric: [{ point: 'Chooses "they make their own food"', marks: 3 }],
    model_answer: 'They make their own food',
  },
];

/** Adds the demo class and the ready-made test, if they are not there yet. Returns what it made. */
export async function seedDemo(store) {
  const classes = await store.listClasses();
  let cls = classes.find((c) => c.name === 'Class 8' && c.section === 'B');
  if (!cls) cls = await store.createClass({ name: 'Class 8', section: 'B' });
  const students = await store.listStudents(cls.id);
  if (!students.length) await store.replaceStudents(cls.id, DEMO_STUDENTS);

  const tests = await store.listTests();
  let test = tests.find((t) => t.title === 'Photosynthesis (ready-made backup)');
  if (!test) {
    test = await store.saveTest({
      title: 'Photosynthesis (ready-made backup)',
      class_id: cls.id,
      subject: 'Science',
      board: 'CBSE',
      chapters: 'Photosynthesis',
      syllabus: DEMO_SYLLABUS,
      language: 'en-IN',
      duration_min: 30,
      extra_time: true,
      total_marks: 20,
      source: 'typed',
      questions: DEMO_QUESTIONS,
      warnings: [],
    });
  }
  const code = test.code || (await store.publishTest(test.id, DEMO_CODE));
  return { classId: cls.id, testId: test.id, code };
}
