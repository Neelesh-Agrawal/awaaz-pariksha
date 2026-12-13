import { describe, it, expect } from 'vitest';
import { HOME_PROMPTS, START_WORDS, CONTINUE_WORDS } from './homePrompts.js';
import { parseYesNo, parseLanguage } from '../lib/commandParser.js';

const sample = { title: 'Science', questions: 5, total_minutes: 30, name: 'Riya Sharma', roll: 14, class: '8 B' };
const allText = (p) =>
  Object.values(p)
    .map((v) => (typeof v === 'function' ? [v(sample, 1, 2), v([]), v([{ title: 'A' }])].map(String).join(' ') : v))
    .join(' ');

describe('student home prompts', () => {
  it('has the same prompts in English, Hindi and Tamil', () => {
    const keys = Object.keys(HOME_PROMPTS['en-IN']).sort();
    expect(Object.keys(HOME_PROMPTS['hi-IN']).sort()).toEqual(keys);
    expect(Object.keys(HOME_PROMPTS['ta-IN']).sort()).toEqual(keys);
  });
  it('never says a word the app would take as "no" in Tamil', () => {
    for (const lang of ['ta-IN']) {
      const words = allText(HOME_PROMPTS[lang]).split(/[\s,.!?।:]+/);
      expect(words.filter((w) => parseYesNo(w) === 'no')).toEqual([]);
    }
  });
  it('understands Tamil yes, start and continue, and switching back', () => {
    expect(parseYesNo('ஆம்')).toBe('yes');
    expect(START_WORDS.test('தொடங்கு')).toBe(true);
    expect(CONTINUE_WORDS.test('தொடரு')).toBe(true);
    expect(parseLanguage('தமிழ்')).toBe('ta-IN');
    expect(parseLanguage('tamil')).toBe('ta-IN');
    expect(parseLanguage('ஆங்கிலம்')).toBe('en-IN');
    expect(parseLanguage('இந்தி')).toBe('hi-IN');
  });
});
