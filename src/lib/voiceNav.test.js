import { describe, it, expect } from 'vitest';
import { studentChoice, teacherCommand, newTestCommand, classRef, splitCommands } from './voiceNav.js';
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
