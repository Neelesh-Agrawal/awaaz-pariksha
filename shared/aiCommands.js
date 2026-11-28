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
  return `You turn one spoken instruction from a blind student, taken during a voice exam app, into ONE command.
The speech came from a speech recogniser, so it may be misheard, informal, Hinglish, Hindi or Tamil.
Choose the command the student most likely meant. If it is not clearly one of these, answer NONE.

Commands:
${list}

Rules:
- Copy words for "from", "to", "words", "anchor" and "text" exactly as the student said them, in the same script. Never translate, correct or invent them.
- "to", "2", "too", "two" between two words usually mean "to" in "change X to Y".
- Option letters: A=1, B=2, C=3, D=4, E=5, F=6. Misheard letters: "be"/"bee"=B, "see"/"sea"=C, "dee"=D.
- Never pick SUBMIT or CLEAR_ANSWER unless the student clearly asks for it.
- Fields that a command does not use are null.

Examples:
"can you please swap biogas with biofuel" -> {"type":"REPLACE_WORD","from":"biogas","to":"biofuel"}
"get rid of the word under" -> {"type":"REMOVE_WORDS","words":"under"}
"put sunlight just after using" -> {"type":"ADD_AFTER_TEXT","anchor":"using","text":"sunlight"}
"pollution wala word hata do" -> {"type":"REMOVE_WORDS","words":"pollution"}
"मुझे सवाल फिर से सुनना है" -> {"type":"REPEAT_QUESTION"}
"I am going with the second one" -> {"type":"SELECT_OPTION","n":2}
"yes that one is final, freeze it" -> {"type":"LOCK_CHOICE"}
"hmm what was I writing" -> {"type":"READ_ANSWER"}
"the sky is blue" -> {"type":"NONE"}`;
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
