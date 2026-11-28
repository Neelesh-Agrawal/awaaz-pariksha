// The AI helper's whole vocabulary. It may only turn a spoken instruction into one of these
// commands. It never sees the student's answer and never writes answer text of its own.
// Used by the server (to build the prompt and check the reply) and by the browser (to check again).

export const AI_COMMANDS = {
  // recording and reading
  START_ANSWER: 'start recording an answer',
  STOP_ANSWER: 'stop recording and save the answer',
  PAUSE: 'pause recording',
  RESUME: 'continue recording the answer',
  READ_ANSWER: 'read the whole answer back',
  REPEAT_QUESTION: 'read the question again',
  REPEAT: 'repeat what the app just said',
  THAT_WAS_MY_ANSWER: 'the last words were answer text, not an instruction',
  // editing by naming words (never by numbers)
  REPLACE_WORD: 'change word(s) "from" to word(s) "to"',
  REMOVE_WORDS: 'delete the word(s) in "words"',
  ADD_AFTER_TEXT: 'add "text" right after the word(s) "anchor"',
  EDIT_ANSWER: 'wants to edit the answer but did not say what to change',
  UNDO: 'undo the last change',
  CLEAR_ANSWER: 'erase the whole answer',
  // moving around
  NEXT: 'next question',
  PREV: 'previous question',
  GOTO: 'go to question number "n"',
  WHERE_AM_I: 'which question am I on',
  TIME_LEFT: 'how much time is left',
  REMAINING: 'which questions are unanswered',
  MARK_REVIEW: 'mark this question for review',
  UNMARK_REVIEW: 'remove the review mark',
  THINK: 'student wants quiet time to think',
  // multiple choice (options are numbered 1 = A, 2 = B …)
  READ_OPTIONS: 'read all the options',
  READ_OPTION: 'read option number "n"',
  SELECT_OPTION: 'choose option number "n" (not locked yet)',
  LOCK_CHOICE: 'lock / finalise the chosen option',
  UNLOCK_CHOICE: 'unlock the chosen option',
  CLEAR_CHOICE: 'remove the chosen option',
  MY_CHOICE: 'which option did I choose',
  // app
  HELP: 'what can I say',
  SLOWER: 'speak slower',
  FASTER: 'speak faster',
  SUBMIT: 'submit the whole paper (the app asks yes or no first)',
  NONE: 'not an instruction, or not sure',
};

const NEEDS = {
  REPLACE_WORD: ['from', 'to'],
  REMOVE_WORDS: ['words'],
  ADD_AFTER_TEXT: ['anchor', 'text'],
  GOTO: ['n'],
  READ_OPTION: ['n'],
  SELECT_OPTION: ['n'],
};
const MCQ_ONLY = ['READ_OPTIONS', 'READ_OPTION', 'SELECT_OPTION', 'LOCK_CHOICE', 'UNLOCK_CHOICE', 'CLEAR_CHOICE', 'MY_CHOICE'];
const WRITTEN_ONLY = ['START_ANSWER', 'STOP_ANSWER', 'PAUSE', 'RESUME', 'READ_ANSWER', 'REPLACE_WORD', 'REMOVE_WORDS', 'ADD_AFTER_TEXT', 'EDIT_ANSWER', 'CLEAR_ANSWER', 'THAT_WAS_MY_ANSWER'];

const clean = (s) => (typeof s === 'string' ? s.trim().replace(/^["'“”‘’]+|["'“”‘’.?!]+$/gu, '').trim() : '');

/**
 * Check a reply against what makes sense right now. Returns an app command or null.
 * ctx: { mcq: boolean, options: number, questions: number }
 */
export function validateAiCommand(raw, ctx = {}) {
  if (!raw || typeof raw !== 'object') return null;
  const type = String(raw.type || '').toUpperCase();
  if (!(type in AI_COMMANDS) || type === 'NONE') return null;
  if (ctx.mcq && WRITTEN_ONLY.includes(type)) return null;
  if (ctx.mcq === false && MCQ_ONLY.includes(type)) return null;
  const cmd = { type };
  for (const k of NEEDS[type] || []) {
    if (k === 'n') {
      const n = Number(raw.n);
      if (!Number.isInteger(n) || n < 1) return null;
      if (type === 'GOTO' && ctx.questions && n > ctx.questions) return null;
      if (type !== 'GOTO' && ctx.options && n > ctx.options) return null;
      cmd.n = n;
    } else {
      const v = clean(raw[k]);
      if (!v || v.length > 80) return null;
      cmd[k] = v;
    }
  }
  if (type === 'REPLACE_WORD' && cmd.from.toLowerCase() === cmd.to.toLowerCase()) return null;
  return cmd;
}

export function buildSystemPrompt() {
  const list = Object.entries(AI_COMMANDS).map(([k, v]) => `${k}: ${v}`).join('\n');
  return `Map a blind student's spoken instruction (from speech recognition: may be misheard, Hinglish, Hindi or Tamil) to ONE command of a voice exam app. If unsure, NONE.
${list}
Rules: copy from/to/words/anchor/text exactly as said, same script; never translate, correct or invent. Leave out filler like "the word", "wala", "ko", "please". "2"/"too" between words = "to". Options: A=1 B=2 C=3 D=4 ("be"=B, "see"=C). SUBMIT or CLEAR_ANSWER only if clearly asked. Unused fields null.
Examples: "swap biogas with biofuel" {"type":"REPLACE_WORD","from":"biogas","to":"biofuel"} | "under wala word hata do" {"type":"REMOVE_WORDS","words":"under"} | "put sunlight after using" {"type":"ADD_AFTER_TEXT","anchor":"using","text":"sunlight"} | "that was wrong, put it back how it was" {"type":"UNDO"} | "the second one is right" {"type":"SELECT_OPTION","n":2} | "the sky is blue" {"type":"NONE"}`;
}

const STR = { type: ['string', 'null'] };
export const AI_SCHEMA = {
  type: 'object',
  properties: {
    type: { type: 'string', enum: Object.keys(AI_COMMANDS) },
    n: { type: ['integer', 'null'] },
    from: STR,
    to: STR,
    words: STR,
    anchor: STR,
    text: STR,
  },
  required: ['type', 'n', 'from', 'to', 'words', 'anchor', 'text'],
  additionalProperties: false,
};
