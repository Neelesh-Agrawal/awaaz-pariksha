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
    for (const l of ['hi-IN', 'ta-IN', 'ml-IN', 'te-IN', 'kn-IN']) expect(Object.keys(HOME_PROMPTS[l]).sort()).toEqual(keys);
  });
  it('never says a word the app would take as "no" in Tamil, Malayalam, Telugu or Kannada', () => {
    for (const lang of ['ta-IN', 'ml-IN', 'te-IN', 'kn-IN']) {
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

describe('the welcome is built for this device', () => {
  it('lists the other languages, in the current language, joined with or', () => {
    expect(HOME_PROMPTS['en-IN'].offer(['Hindi', 'Tamil', 'Kannada'])).toBe('To change the language, say Hindi, Tamil or Kannada.');
    expect(HOME_PROMPTS['en-IN'].offer(['Hindi'])).toBe('To change the language, say Hindi.');
    for (const l of ['hi-IN', 'ta-IN', 'ml-IN', 'te-IN', 'kn-IN']) expect(Object.keys(HOME_PROMPTS[l].langName)).toHaveLength(6);
  });
  it('understands yes and language names in the new languages', () => {
    expect(parseYesNo('അതെ')).toBe('yes');
    expect(parseYesNo('అవును')).toBe('yes');
    expect(parseYesNo('ಹೌದು')).toBe('yes');
    expect(parseLanguage('malayalam')).toBe('ml-IN');
    expect(parseLanguage('తెలుగు')).toBe('te-IN');
    expect(parseLanguage('ಕನ್ನಡ')).toBe('kn-IN');
    expect(parseLanguage('ಇಂಗ್ಲಿಷ್')).toBe('en-IN');
  });
});

describe('pickOption: choosing a practice paper by voice', async () => {
  const { pickOption } = await import('./homePrompts.js');
  const { spokenDigits } = await import('../lib/student/session.js');
  const titles = ['Fractions check', 'Sound worksheet', 'Science practice paper built in'];
  it('takes numbers, number words and ordinals', () => {
    expect(pickOption('1', titles, spokenDigits)).toBe(0);
    expect(pickOption('one', titles, spokenDigits)).toBe(0);
    expect(pickOption('number two', titles, spokenDigits)).toBe(1);
    expect(pickOption('the first one', titles, spokenDigits)).toBe(0);
    expect(pickOption('दूसरा', titles, spokenDigits)).toBe(1);
    expect(pickOption('तीन', titles, spokenDigits)).toBe(2);
    expect(pickOption('last', titles, spokenDigits)).toBe(2);
  });
  it('takes a word from the title, and start when there is one paper', () => {
    expect(pickOption('the sound one', titles, spokenDigits)).toBe(1);
    expect(pickOption('fractions please', titles, spokenDigits)).toBe(0);
    expect(pickOption('built in', titles, spokenDigits)).toBe(2);
    expect(pickOption('start', ['Science practice paper built in'], spokenDigits)).toBe(0);
    expect(pickOption('start', titles, spokenDigits)).toBe(-1);
    expect(pickOption('nine', titles, spokenDigits)).toBe(-1);
  });
});
