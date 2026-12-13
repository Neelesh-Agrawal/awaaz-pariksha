import { describe, it, expect } from 'vitest';
import { isEcho } from './voice.js';

describe('echo guard', () => {
  const said = 'Class 4 E. Science. Chapters: Light, Shadows. Say draft it with AI when ready.';
  it('ignores the app hearing its own sentence', () => {
    expect(isEcho(said, said)).toBe(true);
    expect(isEcho('say draft it with ai when ready chapters light shadows', said)).toBe(true);
    expect(isEcho('say your test code', 'Say your test code.')).toBe(true);
  });
  it('accepts a person repeating a phrase the app suggested', () => {
    expect(isEcho('draft it with AI', said)).toBe(false);
    expect(isEcho('four two seven', 'Say your test code.')).toBe(false);
  });
});
