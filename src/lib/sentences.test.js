import { describe, it, expect } from 'vitest';
import { shouldJoin, findWords } from './sentences.js';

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
