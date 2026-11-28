import { describe, it, expect } from 'vitest';
import { validateAiCommand, buildSystemPrompt } from '../../shared/aiCommands.js';

describe('AI replies are checked before the app acts on them', () => {
  it('accepts a well-formed command and drops unused fields', () => {
    expect(validateAiCommand({ type: 'REPLACE_WORD', from: '"biogas"', to: 'biofuel.', n: null, words: null }, { mcq: false })).toEqual({ type: 'REPLACE_WORD', from: 'biogas', to: 'biofuel' });
    expect(validateAiCommand({ type: 'SELECT_OPTION', n: 2 }, { mcq: true, options: 4 })).toEqual({ type: 'SELECT_OPTION', n: 2 });
  });
  it('rejects unknown types, NONE, missing words and impossible numbers', () => {
    expect(validateAiCommand({ type: 'DELETE_EVERYTHING' }, {})).toBeNull();
    expect(validateAiCommand({ type: 'NONE' }, {})).toBeNull();
    expect(validateAiCommand({ type: 'REMOVE_WORDS', words: ' ' }, {})).toBeNull();
    expect(validateAiCommand({ type: 'SELECT_OPTION', n: 7 }, { mcq: true, options: 4 })).toBeNull();
    expect(validateAiCommand({ type: 'GOTO', n: 99 }, { questions: 8 })).toBeNull();
    expect(validateAiCommand('not json', {})).toBeNull();
  });
  it('rejects commands that make no sense for this question', () => {
    expect(validateAiCommand({ type: 'LOCK_CHOICE' }, { mcq: false })).toBeNull();
    expect(validateAiCommand({ type: 'REMOVE_WORDS', words: 'under' }, { mcq: true, options: 4 })).toBeNull();
  });
  it('the prompt forbids writing answer content', () => {
    expect(buildSystemPrompt()).toMatch(/never translate, correct or invent/i);
  });
});
