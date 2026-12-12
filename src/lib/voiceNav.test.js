import { describe, it, expect } from 'vitest';
import { studentChoice, teacherCommand } from './voiceNav.js';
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
