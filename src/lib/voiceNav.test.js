import { describe, it, expect } from 'vitest';
import { studentChoice, teacherCommand, newTestCommand, classRef, splitCommands, classPageCommand, testPageCommand } from './voiceNav.js';
import { isDemo, enterDemo, leaveDemo } from './demoMode.js';
import { createLocalStore } from './store/local.js';

const memory = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};

describe('studentChoice', () => {
  it('understands the three tabs in plain words, numbers and Hindi', () => {
    expect(studentChoice('take test')).toBe('test');
    expect(studentChoice('I want to join my exam')).toBe('test');
    expect(studentChoice('1')).toBe('test');
    expect(studentChoice('practice')).toBe('practice');
    expect(studentChoice('number two')).toBe('practice');
    expect(studentChoice('अभ्यास')).toBe('practice');
    expect(studentChoice('பயிற்சி')).toBe('practice');
    expect(studentChoice('டெஸ்ட்')).toBe('test');
    expect(studentChoice('என் ரிசல்ட்')).toBe('results');
    expect(studentChoice('மதிப்பெண்கள்')).toBe('results');
    expect(studentChoice('my results')).toBe('results');
    expect(studentChoice('what are my marks')).toBe('results');
    expect(studentChoice('hello')).toBe(null);
    expect(studentChoice('')).toBe(null);
  });
});

describe('teacherCommand', () => {
  const ctx = {
    classes: [{ id: 'c8b', name: 'Class 8', section: 'B' }, { id: 'c9a', name: 'Class 9', section: 'A' }],
    tests: [{ id: 't1', title: 'Photosynthesis (ready-made backup)' }, { id: 't2', title: 'Fractions quiz' }],
  };
  it('moves between tabs', () => {
    expect(teacherCommand('open classes', ctx)).toMatchObject({ type: 'go', path: '/classes' });
    expect(teacherCommand('show me the tests', ctx)).toMatchObject({ type: 'go', path: '/tests' });
    expect(teacherCommand('results', ctx)).toMatchObject({ type: 'go', path: '/results' });
    expect(teacherCommand('analytics', ctx)).toMatchObject({ type: 'go', path: '/analytics' });
  });
  it('opens a class or a test by name', () => {
    expect(teacherCommand('open class 8 B', ctx)).toMatchObject({ type: 'go', path: '/class/c8b' });
    expect(teacherCommand('open class eight b', ctx)).toMatchObject({ path: '/class/c8b' });
    expect(teacherCommand('class 9', ctx)).toMatchObject({ path: '/class/c9a' });
    expect(teacherCommand('Open class 8B.', ctx)).toMatchObject({ path: '/class/c8b' });
    expect(teacherCommand('open class 8-B', ctx)).toMatchObject({ path: '/class/c8b' });
    expect(teacherCommand('show 8th B', { ...ctx })).toBe(null);
    expect(teacherCommand('stop listening', ctx)).toEqual({ type: 'stopVoice' });
    expect(teacherCommand('open the photosynthesis test', ctx)).toMatchObject({ path: '/test/t1' });
    expect(teacherCommand('fractions quiz', ctx)).toMatchObject({ path: '/test/t2' });
  });
  it('knows actions', () => {
    expect(teacherCommand('create a new test', ctx)).toMatchObject({ type: 'go', path: '/new' });
    expect(teacherCommand('publish this test', ctx)).toEqual({ type: 'publish' });
    expect(teacherCommand('unpublish', ctx)).toEqual({ type: 'unpublish' });
    expect(teacherCommand('how did the class do', ctx)).toEqual({ type: 'summary' });
    expect(teacherCommand('read the results', ctx)).toEqual({ type: 'summary' });
    expect(teacherCommand('what can I say', ctx)).toEqual({ type: 'help' });
    expect(teacherCommand('sign out', ctx)).toEqual({ type: 'signout' });
    expect(teacherCommand('banana', ctx)).toBe(null);
  });
});

describe('demo mode', () => {
  it('signs in a demo teacher, adds the demo class and publishes 427913, once', async () => {
    const s = memory();
    expect(isDemo(s)).toBe(false);
    expect(await enterDemo(s)).toBe('427913');
    expect(isDemo(s)).toBe(true);
    expect(await enterDemo(s)).toBe('427913');
    const store = createLocalStore(s);
    expect((await store.listClasses()).length).toBe(1);
    expect((await store.listTests()).length).toBe(1);
    expect(await store.listAttempts()).toEqual([]);
    leaveDemo(s);
    expect(isDemo(s)).toBe(false);
  });
});

describe('marking by voice', () => {
  it('understands marks, approvals and moving between students', () => {
    expect(teacherCommand('approve all')).toEqual({ type: 'approveAll' });
    expect(teacherCommand('give question 2 three marks')).toEqual({ type: 'setMark', q: 2, marks: 3 });
    expect(teacherCommand('change question 2 to 3 marks')).toEqual({ type: 'setMark', q: 2, marks: 3 });
    expect(teacherCommand('question 4 two and a half marks')).toEqual({ type: 'setMark', q: 4, marks: 2.5 });
    expect(teacherCommand('give 4 marks to question 1')).toEqual({ type: 'setMark', q: 1, marks: 4 });
    expect(teacherCommand('accept question one')).toEqual({ type: 'acceptMark', q: 1 });
    expect(teacherCommand('read the answer to question 3')).toEqual({ type: 'readAnswer', q: 3 });
    expect(teacherCommand('play question 2')).toEqual({ type: 'playAnswer', q: 2 });
    expect(teacherCommand('next student')).toEqual({ type: 'nextStudent' });
    expect(teacherCommand('publish the results')).toEqual({ type: 'publishResults' });
    expect(teacherCommand('suggest marks')).toEqual({ type: 'suggestMarks' });
    expect(teacherCommand('publish this test')).toEqual({ type: 'publish' });
    expect(teacherCommand('log out')).toEqual({ type: 'signout' });
    expect(teacherCommand('please sign me out')).toEqual({ type: 'signout' });
    expect(teacherCommand('logout')).toEqual({ type: 'signout' });
    expect(teacherCommand('log off')).toEqual({ type: 'signout' });
    expect(teacherCommand('create class 7 A')).toEqual({ type: 'createClass', name: 'Class 7', section: 'A' });
    expect(teacherCommand('add a new class nine c')).toEqual({ type: 'createClass', name: 'Class 9', section: 'C' });
    expect(teacherCommand('create a class')).toMatchObject({ type: 'go', path: '/classes' });
    expect(teacherCommand('create a new test')).toMatchObject({ type: 'go', path: '/new' });
  });
});

describe('teacher voice: classes as Chrome writes them, and the New test form', () => {
  const classes = [{ id: 'a', name: 'Class 8', section: 'B' }, { id: 'b', name: 'Class 7', section: 'A' }];
  it('reads the section letter however it is written', () => {
    for (const h of ['create a new class 8B', 'create a new class 8 bee', 'create new class eight be', 'create class 8 b']) {
      expect(teacherCommand(h, { classes })).toEqual({ type: 'createClass', name: 'Class 8', section: 'B' });
    }
    expect(classRef('class nine see')).toEqual({ num: 9, section: 'C' });
    expect(teacherCommand('open class 8 bee', { classes })).toMatchObject({ type: 'go', path: '/class/a' });
  });
  it('a new test can name its class', () => {
    expect(teacherCommand('new test for class 8 B', { classes })).toMatchObject({ type: 'go', path: '/new', prefill: { classId: 'a' } });
  });
  it('fills the form: class, subject, chapters, counts, marks, time, then draft', () => {
    expect(newTestCommand('select class 8 B', { classes })).toEqual({ type: 'newTest', patch: { classId: 'a' } });
    expect(newTestCommand('subject science', { classes }).patch).toEqual({ subject: 'Science' });
    expect(newTestCommand('chapters photosynthesis and respiration', { classes }).patch).toEqual({ chapters: 'Photosynthesis; Respiration' });
    expect(newTestCommand('three written questions and 2 multiple choice', { classes }).patch).toEqual({ written: 3, mcq: 2 });
    expect(newTestCommand('total marks twenty five', { classes }).patch).toEqual({ marks: 25 });
    expect(newTestCommand('forty five minutes', { classes }).patch).toEqual({ minutes: 45 });
    expect(newTestCommand('class eight bee science chapters photosynthesis 20 marks', { classes }).patch).toEqual({ classId: 'a', subject: 'Science', chapters: 'Photosynthesis', marks: 20 });
    expect(newTestCommand('class 9 c', { classes }).patch).toEqual({ missingClass: 'Class 9 C' });
    expect(newTestCommand('draft it with AI', { classes })).toEqual({ type: 'newTest', action: 'draft' });
  });
});

describe('several instructions at once', () => {
  it('splits on then / after that, and on "and" before a new command', () => {
    expect(splitCommands('create class 8 B and then create a new test for it')).toEqual(['create class 8 B', 'create a new test for it']);
    expect(splitCommands('open class 7 A then show me the results')).toEqual(['open class 7 A', 'show me the results']);
    expect(splitCommands('create class 9 C and open the tests')).toEqual(['create class 9 C', 'open the tests']);
    expect(splitCommands('chapters photosynthesis and respiration')).toEqual(['chapters photosynthesis and respiration']);
    expect(splitCommands('3 written questions and 2 multiple choice')).toEqual(['3 written questions and 2 multiple choice']);
  });
  it('"a new test for it" uses the class just created or opened', () => {
    const classes = [{ id: 'z', name: 'Class 9', section: 'C' }];
    expect(teacherCommand('create a new test for it', { classes, lastClassId: 'z' })).toMatchObject({ path: '/new', prefill: { classId: 'z' } });
  });
});

describe('class page by voice', () => {
  const add = (h) => classPageCommand(h);
  it('adds students however the roll and name are said', () => {
    const two = [{ roll: '1', name: 'Neelesh' }, { roll: '2', name: 'Aryan' }];
    expect(add('add roll no 1 neelesh roll no 2 aryan')).toEqual({ type: 'classAdd', rows: two });
    expect(add('Add Roll No. 1 Neelesh, Roll No. 2 Aryan')).toEqual({ type: 'classAdd', rows: two });
    expect(add('add neelesh roll 1 and aryan roll 2')).toEqual({ type: 'classAdd', rows: two });
    expect(add('add student riya sharma roll number fourteen').rows).toEqual([{ roll: '14', name: 'Riya Sharma' }]);
    expect(add('role number 3 kavya nair').rows).toEqual([{ roll: '3', name: 'Kavya Nair' }]);
  });
  it('removes, reads, and explains', () => {
    expect(add('remove roll 2')).toEqual({ type: 'classRemove', roll: '2' });
    expect(add('remove aryan')).toEqual({ type: 'classRemove', name: 'Aryan' });
    expect(add('how many students')).toEqual({ type: 'classRead' });
    expect(add('add students').type).toBe('classSay');
    expect(add('delete this class').type).toBe('classSay');
  });
});

describe('test page by voice', () => {
  const tp = (h) => testPageCommand(h);
  it('adds questions instead of making a new test', () => {
    expect(tp('add one more question')).toMatchObject({ op: 'add', kind: 'text', count: 1 });
    expect(tp('add a multiple choice question')).toMatchObject({ op: 'add', kind: 'mcq' });
    expect(tp('add another question what is respiration')).toMatchObject({ op: 'add', text: 'what is respiration' });
    expect(tp('add 2 more questions')).toMatchObject({ op: 'add', count: 2 });
    expect(tp('create a new test')).toBeNull();
    expect(tp('new test for class 6 b')).toBeNull();
  });
  it('edits questions, marks, type, answers and options', () => {
    expect(tp('remove question 3')).toMatchObject({ op: 'remove', n: 3 });
    expect(tp('delete the last question')).toMatchObject({ op: 'remove', n: -1 });
    expect(tp('question 2 is worth 4 marks')).toMatchObject({ op: 'marks', n: 2, marks: 4 });
    expect(tp('set marks of question 1 to five')).toMatchObject({ op: 'marks', n: 1, marks: 5 });
    expect(tp('make question 3 multiple choice')).toMatchObject({ op: 'type', n: 3, kind: 'mcq' });
    expect(tp('the correct answer for question 4 is B')).toMatchObject({ op: 'answer', n: 4, index: 1 });
    expect(tp('option b of question 4 is stomata')).toMatchObject({ op: 'option', n: 4, index: 1, text: 'stomata' });
    expect(tp('change question 2 to what is chlorophyll')).toMatchObject({ op: 'text', n: 2, text: 'what is chlorophyll' });
    expect(tp('question 6 should be why do leaves fall')).toMatchObject({ op: 'text', n: 6 });
    expect(tp('set class to 7 a')).toMatchObject({ op: 'class', ref: { num: 7, section: 'A' } });
    expect(tp('write the marking guides with AI')).toMatchObject({ op: 'guides' });
    expect(tp('save')).toMatchObject({ op: 'save' });
    expect(tp('how many questions')).toMatchObject({ op: 'summary' });
  });
});

describe('question bank by voice', () => {
  it('opens the bank for "question bank", "PYQs" and "past papers"', async () => {
    const { teacherCommand } = await import('./voiceNav.js');
    for (const s of ['open the question bank', 'show PYQs', 'past papers', 'previous year questions']) {
      expect(teacherCommand(s, { classes: [], tests: [] })).toMatchObject({ type: 'go', path: '/bank' });
    }
    expect(teacherCommand('open tests', { classes: [], tests: [] })).toMatchObject({ type: 'go', path: '/tests' });
  });
});
