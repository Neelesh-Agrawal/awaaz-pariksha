import { describe, it, expect } from 'vitest';
import { shouldJoin, findWords, applySpelling, soundsLike, joinSpelled } from './sentences.js';

describe('pauses and short words', () => {
  it('joins a piece that cannot end a sentence, or one that carries on', () => {
    expect(shouldJoin('plants make food using', 'sunlight')).toBe(true);
    expect(shouldJoin('plants make food', 'because they have chlorophyll')).toBe(true);
    expect(shouldJoin('plants make food', 'Oxygen is released')).toBe(false);
    expect(shouldJoin('plants make food.', 'and oxygen')).toBe(false);
    expect(shouldJoin('पौधे भोजन बनाते हैं और', 'ऑक्सीजन छोड़ते हैं')).toBe(true);
  });
  it('a short word only matches itself, so "to" never changes "top"', () => {
    expect(findWords('stop at the top', 'to')).toBe(null);
    expect(findWords('go to the top', 'to')).toMatchObject({ start: 1, score: 1 });
    expect(findWords('they use sunlite', 'sunlight')).toMatchObject({ start: 2 });
  });
});

import { doubtfulWords } from './sentences.js';
describe('doubtful words', () => {
  it('flags words the other guesses heard differently, and nothing when they agree', () => {
    expect(doubtfulWords('leaves have cloro fill', ['leaves have cloro fill', 'leaves have chlorophyll'])).toEqual({ words: ['cloro', 'fill'], heardAs: ['chlorophyll'] });
    expect(doubtfulWords('plants make food', ['plants make food'])).toBe(null);
    expect(doubtfulWords('plants make food', ['plants make food', 'plants make food'])).toBe(null);
  });
});

describe('spelling a word the recogniser could mishear', () => {
  const sp = (t, prev) => applySpelling(t, prev);
  it('the spelled word replaces the sound-alike word before it', () => {
    expect(sp('he was their T H E R E too').text).toBe('he was there too');
    expect(sp('he was their t-h-e-r-e to t-o-o').text).toBe('he was there too');
    expect(sp('He was there T.H.E.R.E. two T O O.').text).toBe('He was there too.');
    expect(sp('he was their spelled t h e r e').text).toBe('he was there');
  });
  it('letters that spell a new word are joined, capitals kept', () => {
    expect(sp('plants use D N A.').text).toBe('plants use DNA.');
    expect(sp('the cell has D N A and R N A').text).toBe('the cell has DNA and RNA');
  });
  it('spelling at the start of a chunk fixes the last word said before the pause', () => {
    expect(sp('T H E R E', 'their')).toEqual({ text: '', replacePrev: 'there' });
  });
  it('ordinary sentences are left exactly as they are', () => {
    for (const t of ['I am a student. I like vitamin A', 'you are why', 'The answer is B', 'vitamin A and B', 'line one\nline two']) expect(sp(t).text).toBe(t);
  });
  it('sound-alike check and spelled fixes', () => {
    expect(soundsLike('their', 'there')).toBe(true);
    expect(soundsLike('to', 'too')).toBe(true);
    expect(soundsLike('cat', 'there')).toBe(false);
    expect(joinSpelled('t h e r e')).toBe('there');
  });
});
