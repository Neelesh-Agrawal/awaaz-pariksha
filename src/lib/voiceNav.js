import { parseNumber } from './commandParser.js';

// Spoken navigation for the two dashboards. Plain rules, no AI: what was heard becomes one
// small action, or null ("Sorry, say help to hear what you can say").

const clean = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/[.,!?;:"“”'’]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

// ── class names as Chrome writes them: "8B", "8 b", "eight bee", "class 8 section be" ──
const SECTION_WORDS = { a: 'A', ay: 'A', eh: 'A', b: 'B', be: 'B', bee: 'B', bi: 'B', c: 'C', see: 'C', sea: 'C', si: 'C', cee: 'C',
  d: 'D', dee: 'D', di: 'D', e: 'E', ee: 'E', f: 'F', ef: 'F', eff: 'F', g: 'G', gee: 'G', jee: 'G', ji: 'G', h: 'H', 'ए': 'A', 'बी': 'B', 'सी': 'C', 'डी': 'D' };
const NUM_WORDS = { zero: 0, one: 1, two: 2, to: 2, too: 2, three: 3, four: 4, for: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100 };
/** "45", "forty five", "twenty", "a hundred" → number; null if not a number. */
export function spokenNumber(str) {
  const w = String(str || '').trim().split(/\s+/).filter(Boolean);
  if (!w.length) return null;
  if (/^\d+(\.\d+)?$/.test(w[0])) return Number(w[0]);
  let n = null;
  for (const x of w.slice(0, 3)) {
    const v = x === 'a' && n === null ? null : NUM_WORDS[x];
    if (v === undefined) break;
    if (v === null) continue;
    if (v === 100) n = (n || 1) * 100;
    else n = (n || 0) + v;
  }
  if (n === null) {
    const p = parseNumber(w[0]);
    return p == null ? null : p;
  }
  return n;
}
const CLASS_REF = /\bclass\s+(?:(?:to|as|is|number|no|for)\s+)?(\d{1,2}|[a-z]+)(?:\s*(?:section\s+)?(\b[a-z]{1,3}\b|बी|ए|सी|डी))?/;
/** Finds "class 8 B" in what was heard: { num: 8, section: 'B' } (section '' when none), or null. */
export function classRef(text) {
  const t = clean(text).replace(/\b(\d+)(?:st|nd|rd|th)\b/g, '$1').replace(/\b(\d+)([a-z])\b/g, '$1 $2');
  const m = t.match(CLASS_REF);
  if (!m) return null;
  // "to" and "for" sound like two and four, but after "class" they are only ever words.
  const num = /^\d+$/.test(m[1]) ? Number(m[1]) : ['to', 'too', 'for'].includes(m[1]) ? null : NUM_WORDS[m[1]];
  if (num == null || num < 1 || num > 12) return null;
  const section = m[2] && SECTION_WORDS[m[2]] ? SECTION_WORDS[m[2]] : '';
  return { num, section };
}
/** The class in the list that "class 8 B" names: exact section first; with no section, the only class of that number. */
export function matchClass(ref, classes = []) {
  if (!ref) return null;
  const same = classes.filter((c) => Number((`${c.name}`.match(/\d+/) || [])[0]) === ref.num);
  if (ref.section) return same.find((c) => clean(c.section) === clean(ref.section)) || null;
  return same.length === 1 ? same[0] : same.find((c) => !c.section) || null;
}

// ── the New test form, by voice: fills the fields, or presses Draft / Type / Sample ──
const SUBJECTS = ['social science', 'computer science', 'mathematics', 'maths', 'math', 'science', 'english', 'hindi', 'tamil', 'history', 'geography', 'civics', 'economics', 'physics', 'chemistry', 'biology', 'evs', 'environmental studies', 'sanskrit', 'general knowledge'];
const title = (x) => x.replace(/\b[a-z]/g, (c) => c.toUpperCase()).replace(/\bEvs\b/, 'EVS');
const NUM = '(\\d+|(?:(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:\\s+(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen))?)|(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen)|hundred|a hundred)';
export function newTestCommand(text, ctx = {}) {
  const t = clean(text);
  if (!t) return null;
  if (/\b(type it (myself|yourself)|empty paper|blank paper|i ll type)\b/.test(t)) return { type: 'newTest', action: 'type' };
  if (/\bfill (in )?(a |the )?sample\b|\bsample paper\b/.test(t)) return { type: 'newTest', action: 'sample' };
  if (/\bupload\b/.test(t)) return { type: 'newTest', action: 'upload' };
  if (/\b(draft|generate)\b|\bwith ai\b|\b(make|create|write) (the |a )?(paper|questions)\b/.test(t)) return { type: 'newTest', action: 'draft' };
  const patch = {};
  const ref = classRef(t);
  if (ref) {
    const c = matchClass(ref, ctx.classes);
    if (c) patch.classId = c.id;
    else patch.missingClass = `Class ${ref.num}${ref.section ? ` ${ref.section}` : ''}`;
  }
  const board = t.match(/\b(cbse|icse|state board|nios)\b/);
  if (board) patch.board = board[1] === 'state board' ? 'State board' : board[1].toUpperCase();
  const ch = t.match(/\bchapters?\s+(?:is\s+|are\s+|name\s+)?(.+?)(?=\s+(?:subject|board|class|written|multiple|total|time)\b|$)/);
  if (ch && ch[1].trim()) {
    // Stop the chapter names before any count ("… 20 marks", "… 3 written questions", "… 30 minutes").
    const names = ch[1].replace(/\s+(?:\d+|[a-z]+(?:\s+[a-z]+)?)\s+(?:marks?|minutes?|hours?|written|multiple|mcqs?|questions?|objective)\b.*$/, '').replace(/\s+(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty)$/, '').trim();
    if (names) patch.chapters = title(names.replace(/\s+and\s+/g, '; '));
  }
  const subj = t.match(/\bsubject\s+(?:is\s+|as\s+|to\s+)?([a-z ]{2,40}?)(?=\s+(?:chapter|chapters|board|class|written|multiple|total|time)\b|$)/);
  if (subj) patch.subject = title(subj[1].trim());
  else {
    const known = SUBJECTS.find((x) => new RegExp(`\\b${x}\\b`).test(t.replace(/\bchapters?\s+.*$/, '')));
    if (known) patch.subject = title(known === 'math' || known === 'maths' ? 'mathematics' : known);
  }
  let m = t.match(new RegExp(`${NUM}\\s+(?:written|spoken|long|short|long answer|short answer|descriptive)\\s+(?:answer\\s+)?questions?`)) || t.match(new RegExp(`\\bwritten questions?\\s+${NUM}`));
  if (m && spokenNumber(m[1]) != null) patch.written = spokenNumber(m[1]);
  m = t.match(new RegExp(`${NUM}\\s+(?:multiple choice|mcqs?|objective)`)) || t.match(new RegExp(`\\b(?:multiple choice|mcqs?)\\s+(?:questions?\\s+)?${NUM}`));
  if (m && spokenNumber(m[1]) != null) patch.mcq = spokenNumber(m[1]);
  m = t.match(new RegExp(`\\btotal (?:marks\\s+|of\\s+)?${NUM}`)) || t.match(new RegExp(`${NUM}\\s+marks\\b`));
  if (m && spokenNumber(m[1]) != null) patch.marks = spokenNumber(m[1]);
  if (/\b(one|an|1) hour\b/.test(t)) patch.minutes = 60;
  m = t.match(new RegExp(`${NUM}\\s+minutes?\\b`)) || t.match(new RegExp(`\\btime\\s+(?:is\\s+)?${NUM}`));
  if (m && spokenNumber(m[1]) != null) patch.minutes = spokenNumber(m[1]);
  return Object.keys(patch).length ? { type: 'newTest', patch } : null;
}

// ── a class page, by voice: "add roll 1 Neelesh roll 2 Aryan", "remove roll 2", "read the class list" ──
const ROLL = '(?:roll|role|rol|rule)\\s*(?:no|number|num|nr)?';
const nameCase = (x) => x.trim().replace(/\s+/g, ' ').replace(/\b[a-z]/g, (c) => c.toUpperCase());
const NOT_NAME = /^(and|add|student|students|name|named|called|is|the|a|with|also|then)$/;
const cleanName = (x) => x.split(' ').filter((w) => w && !NOT_NAME.test(w)).join(' ');
/** Reads "roll 1 Neelesh roll 2 Aryan" or "Neelesh roll 1 and Aryan roll 2" into [{ roll, name }]. */
export function spokenStudents(text) {
  const t = clean(text).replace(/\b(add|enroll|include|put|new|students?|please|to (the|this) class|in (the|this) class)\b/g, ' ').replace(/\s+/g, ' ').trim();
  const rows = [];
  const rollFirst = new RegExp(`${ROLL}\\s+(\\d+|[a-z]+(?:\\s+[a-z]+)?)\\s+(.+?)(?=\\s+(?:and\\s+)?${ROLL}\\b|$)`, 'g');
  const nameFirst = new RegExp(`([a-z][a-z' ]*?)\\s+${ROLL}\\s+(\\d+|[a-z]+(?:\\s+[a-z]+)?)(?=\\s|$)`, 'g');
  const startsWithRoll = new RegExp(`^${ROLL}\\b`).test(t);
  if (startsWithRoll) {
    for (const m of t.matchAll(rollFirst)) {
      let roll = spokenNumber(m[1]);
      let name = m[2];
      if (roll == null) {
        const two = m[1].split(' ');
        roll = spokenNumber(two[0]);
        name = `${two.slice(1).join(' ')} ${name}`;
      }
      name = cleanName(name);
      if (roll != null && name) rows.push({ roll: String(roll), name: nameCase(name) });
    }
  } else {
    for (const m of t.matchAll(nameFirst)) {
      const roll = spokenNumber(m[2].split(' ')[0]);
      const name = cleanName(m[1]);
      if (roll != null && name) rows.push({ roll: String(roll), name: nameCase(name) });
    }
  }
  return rows;
}
export function classPageCommand(text) {
  const t = clean(text);
  if (!t) return null;
  let m = t.match(new RegExp(`\\b(?:remove|delete|drop)\\s+(?:the\\s+)?(?:student\\s+)?(?:${ROLL}\\s+(\\d+|[a-z]+)|([a-z][a-z ]+))$`));
  if (m && !/\bclass\b/.test(t)) return m[1] ? { type: 'classRemove', roll: String(spokenNumber(m[1]) ?? m[1]) } : { type: 'classRemove', name: nameCase(m[2]) };
  if (/\bdelete (this |the )?class\b/.test(t)) return { type: 'classSay', say: 'To delete the whole class, press Delete class. I will not do that by voice.' };
  if (/\bhow many students\b|\b(read|tell|list|say)\b.*\b(students|class list|names|list)\b|\bwho is in (this|the) class\b/.test(t)) return { type: 'classRead' };
  if (/\b(upload|import)\b/.test(t)) return { type: 'classSay', say: 'Choose the file with the Upload a file button. I will read it and show what changes.' };
  const rows = spokenStudents(t);
  if (rows.length) return { type: 'classAdd', rows };
  if (/\b(add|enroll|new)\b.*\bstudents?\b|^add$/.test(t)) return { type: 'classSay', say: 'Say add, then each roll number and name. For example: add roll 1 Neelesh, roll 2 Aryan.' };
  return null;
}

// ── a test page, by voice: questions, marks, type, correct option, text, guides, save ──
const QN = '(\\d+|[a-z]+|last)';
const LETTER = { a: 0, ay: 0, b: 1, be: 1, bee: 1, c: 2, see: 2, sea: 2, d: 3, dee: 3, di: 3, '1': 0, '2': 1, '3': 2, '4': 3, one: 0, two: 1, three: 2, four: 3 };
const qnum = (x) => (x === 'last' ? -1 : spokenNumber(x));
export function testPageCommand(text) {
  const t = clean(text);
  if (!t) return null;
  // A new, separate test is a dashboard command, not an edit of this one.
  if (/\b(new|another|separate|fresh) (test|paper|exam)\b|\bcreate (a )?(new )?(test|paper)\b/.test(t)) return null;
  let m;
  if (/\b(marking guides?|rubrics?|marking points?|marking scheme|answer key)\b/.test(t) && /\b(write|make|generate|create|add|do|fill|ai)\b/.test(t)) return { type: 'tp', op: 'guides' };
  if (/^(save|save (it|this|the (draft|test|paper|changes)|draft|changes)|keep (it|this|the changes))$/.test(t)) return { type: 'tp', op: 'save' };
  if (/\b(new draft|redraft|draft (it )?again|regenerate)\b/.test(t)) return { type: 'tp', op: 'redraft' };
  if (/\b(?:remove|delete|drop)\s+(?:the\s+)?last\s+question\b/.test(t)) return { type: 'tp', op: 'remove', n: -1 };
  m = t.match(new RegExp(`\\b(?:remove|delete|drop)\\s+(?:the\\s+)?question\\s+(?:number\\s+)?${QN}\\b`));
  if (m && qnum(m[1]) != null) return { type: 'tp', op: 'remove', n: qnum(m[1]) };
  if (/\b(?:add|insert|create|put|new|one more|another)\b.*\bquestions?\b/.test(t) && !/\bmarks?\b.*\bquestion\s+\w+\b/.test(t)) {
    const kind = /\b(multiple choice|mcq|objective|options)\b/.test(t) ? 'mcq' : 'text';
    const count = (t.match(/\badd\s+(\d+|two|three|four|five)\s+(?:more\s+)?(?:multiple choice\s+|written\s+)?questions\b/) || [])[1];
    const said = (t.match(/\bquestions?\s+(?:saying|that says|which says|asking|text|is|:)?\s*(what|why|how|which|who|when|where|name|explain|describe|define|give|list|write|state)\b(.+)$/) || []);
    return { type: 'tp', op: 'add', kind, count: count ? spokenNumber(count) : 1, text: said[1] ? `${said[1]}${said[2]}`.trim() : '' };
  }
  m = t.match(new RegExp(`\\bquestion\\s+(?:number\\s+)?${QN}\\s+(?:is\\s+)?(?:worth\\s+|marks?\\s+(?:to\\s+|is\\s+|as\\s+)?|to\\s+|gets?\\s+)?(\\d+(?:\\.\\d+)?|[a-z]+(?:\\s+[a-z]+)?)\\s*(?:and a half\\s+)?marks?\\b`)) ||
    t.match(new RegExp(`\\b(?:make|set|change|give)\\s+(?:the\\s+)?marks?\\s+(?:of|for)\\s+question\\s+${QN}\\s+(?:to|as)\\s+(\\d+|[a-z]+(?:\\s+[a-z]+)?)`)) ||
    t.match(new RegExp(`\\bquestion\\s+${QN}\\s+marks?\\s+(\\d+|[a-z]+(?:\\s+[a-z]+)?)$`));
  if (m && qnum(m[1]) != null && spokenNumber(m[2]) != null) return { type: 'tp', op: 'marks', n: qnum(m[1]), marks: spokenNumber(m[2]) + (/and a half/.test(t) ? 0.5 : 0) };
  m = t.match(new RegExp(`\\b(?:make|change|set|turn|convert)\\s+question\\s+${QN}\\s+(?:to\\s+|as\\s+|into\\s+)?(?:a\\s+)?(multiple choice|mcq|objective|written|spoken|long answer|short answer|descriptive)`));
  if (m && qnum(m[1]) != null) return { type: 'tp', op: 'type', n: qnum(m[1]), kind: /multiple|mcq|objective/.test(m[2]) ? 'mcq' : 'text' };
  m = t.match(new RegExp(`\\b(?:the\\s+)?(?:correct\\s+|right\\s+)?(?:answer|option)\\s+(?:for|of|to)\\s+question\\s+${QN}\\s+(?:is\\s+)?(?:option\\s+)?([a-d]|ay|be|bee|see|sea|dee|di|one|two|three|four|[1-4])\\b`)) ||
    t.match(new RegExp(`\\bquestion\\s+${QN}\\s+(?:correct\\s+|right\\s+)?(?:answer|option)\\s+(?:is\\s+)?(?:option\\s+)?([a-d]|ay|be|bee|see|sea|dee|di|one|two|three|four|[1-4])\\b`));
  if (m && qnum(m[1]) != null && LETTER[m[2]] != null) return { type: 'tp', op: 'answer', n: qnum(m[1]), index: LETTER[m[2]] };
  m = t.match(new RegExp(`\\boption\\s+([a-d]|ay|be|bee|see|sea|dee)\\s+(?:of|for)\\s+question\\s+${QN}\\s+(?:is|should be|to)\\s+(.+)$`));
  if (m && LETTER[m[1]] != null && qnum(m[2]) != null) return { type: 'tp', op: 'option', n: qnum(m[2]), index: LETTER[m[1]], text: m[3] };
  m = t.match(new RegExp(`\\bread\\s+(?:out\\s+)?(?:the\\s+)?question\\s+(?:number\\s+)?${QN}\\b`));
  if (m && qnum(m[1]) != null) return { type: 'tp', op: 'read', n: qnum(m[1]) };
  if (/\bhow many questions\b|\b(read|tell|summari[sz]e)\b.*\b(paper|test|questions)\b|\btotal marks\b/.test(t)) return { type: 'tp', op: 'summary' };
  m = t.match(new RegExp(`\\b(?:change|set|make|replace)\\s+question\\s+${QN}\\s+(?:text\\s+)?(?:to|as|with)\\s+(.{6,})$`)) || t.match(new RegExp(`\\bquestion\\s+${QN}\\s+(?:should be|text is|says|should say)\\s+(.{6,})$`));
  if (m && qnum(m[1]) != null) return { type: 'tp', op: 'text', n: qnum(m[1]), text: m[2] };
  m = t.match(/\b(?:title|name)\s+(?:of (?:the |this )?test\s+)?(?:is|should be|to)\s+(.{3,})$/) || t.match(/\b(?:rename|call)\s+(?:the |this )?test\s+(?:to\s+)?(.{3,})$/);
  if (m) return { type: 'tp', op: 'title', text: m[1] };
  m = t.match(new RegExp(`\\b(?:set\\s+)?time\\s+(?:to\\s+|is\\s+)?${NUM}\\s+minutes?\\b`)) || t.match(new RegExp(`\\b${NUM}\\s+minutes?\\b`));
  if (m && spokenNumber(m[1]) != null) return { type: 'tp', op: 'time', minutes: spokenNumber(m[1]) };
  if (/\b(one|an) hour\b/.test(t)) return { type: 'tp', op: 'time', minutes: 60 };
  const ref = /\bclass\b/.test(t) && /\b(set|change|make|for|assign)\b/.test(t) ? classRef(t) : null;
  if (ref) return { type: 'tp', op: 'class', ref };
  return null;
}

// ── several instructions in one breath: "create class 8 B and then a new test for it" ──
const VERBS = '(?:open|create|make|go|show|publish|unpublish|add|new|tell|read|play|give|approve|accept|suggest|sign|log|select|choose|set|draft|start|take|type|fill)';
/** Splits on "then" / "after that" / "and also", and on "and" when a new command starts after it. */
export function splitCommands(text) {
  return String(text || '')
    .split(/\s*[,;]?\s*\b(?:and then|after that|and after that|then|and also)\b\s*/i)
    .flatMap((part) => part.split(new RegExp(`\\s+and\\s+(?=${VERBS}\\b)`, 'i')))
    .map((x) => x.trim())
    .filter((x) => x && !/^(and|also|please|ok|okay)$/i.test(x));
}

// ── student home: Take test · Practice · My results ──
export function studentChoice(text) {
  const t = clean(text).replace(/\u093C/g, ''); // रिज़ल्ट → रिजल्ट: Chrome writes both
  if (!t) return null;
  // \b does not work around Devanagari letters, so Hindi words are matched on their own.
  if (/\b(results?|marks?|score|natija)\b/.test(t) || /नतीजा|नतीजे|रिजल्ट|परिणाम|अंक/.test(t) || /ரிசல்ட்|முடிவு|மதிப்பெண்|மார்க்|റിസൾട്ട്|ഫലം|മാർക്ക്|రిజల్ట్|ఫలితం|మార్కులు|ರಿಸಲ್ಟ್|ಫಲಿತಾಂಶ|ಅಂಕ/.test(t) || /^3$|\bthree\b|\bthird\b|तीन|மூன்று/.test(t)) return 'results';
  if (/\b(practi[cs]e|abhyas)\b/.test(t) || /अभ्यास|प्रैक्टिस/.test(t) || /பயிற்சி|ப்ராக்டிஸ்|பிராக்டிஸ்|പ്രാക്ടീസ്|പരിശീലന|ప్రాక్టీస్|అభ్యాస|ಪ್ರಾಕ್ಟೀಸ್|ಅಭ್ಯಾಸ/.test(t) || /^2$|\btwo\b|\bsecond\b|दो|இரண்டு/.test(t)) return 'practice';
  if (/\b(test|tests|exam|pariksha|take|join)\b/.test(t) || /परीक्षा|टेस्ट|टैस्ट|इम्तिहान/.test(t) || /டெஸ்ட்|தேர்வு|பரீட்சை|ടെസ്റ്റ്|പരീക്ഷ|టెస్ట్|పరీక్ష|ಟೆಸ್ಟ್|ಪರೀಕ್ಷೆ/.test(t) || /^1$|\bone\b|\bfirst\b|एक|ஒன்று/.test(t)) return 'test';
  return null;
}

// ── teacher dashboard ──
const TABS = [
  ['bank', /\b(question bank|bank|pyqs?|p y q|past papers?|previous year( papers?| questions?)?)\b/],
  ['analytics', /\b(analytics|analysis|how did (the|my) class do|class (performance|report)|statistics|stats|overview)\b/],
  ['results', /\b(results?|submissions?|who (has )?submitted|answer sheets?|marks?)\b/],
  ['tests', /\b(tests|papers|question papers|exams)\b/],
  ['classes', /\b(classes|class lists?|students)\b/],
];

const words = (s) => clean(s).split(' ').filter((w) => w && !['the', 'a', 'an', 'test', 'paper', 'open', 'show', 'class'].includes(w));

/** How well a spoken phrase names a title: the share of the spoken words found in the title. */
function nameHit(title, said) {
  const have = new Set(words(title));
  const got = words(said).filter((w) => !['go', 'to', 'view', 'please', 'tab'].includes(w));
  if (!have.size || !got.length) return 0;
  return got.filter((w) => have.has(w)).length / got.length;
}

/**
 * Turns a teacher's words into one action.
 * ctx: { classes: [{id, name, section}], tests: [{id, title}], page: 'test' | 'results' | … }
 * Returns { type: 'go', path, label } | { type: 'publish' } | { type: 'summary' } | { type: 'help' }
 * | { type: 'signout' } | { type: 'student' } | null.
 */
export function teacherCommand(text, ctx = {}) {
  // "8B" / "8-B" / "8th B" are what Chrome writes for "eight B": split them so "class 8 b" matches.
  const t = clean(text)
    .replace(/\b(\d+)(?:st|nd|rd|th)\b/g, '$1')
    .replace(/\b(\d+)([a-z])\b/g, '$1 $2');
  if (!t) return null;
  const mark = markCommand(t);
  if (mark) return mark;
  if (/\b(help|what can i say|commands)\b/.test(t)) return { type: 'help' };
  if (/^(stop|stop listening|voice off|that'?s all|band karo|bas)$/.test(t)) return { type: 'stopVoice' };
  if (/\b(sign|log)\s*(me\s*)?(out|off)\b|\blogout\b|\blogoff\b|\bsignout\b/.test(t)) return { type: 'signout' };
  // "create class 8 B" (Chrome may write 8B, "8 bee", "eight be"), "add a new class": with a number, create it.
  if (/\b(?:create|add|make|new|start|open a new)\s+(?:a\s+)?(?:new\s+)?class\b/.test(t)) {
    const ref = classRef(t);
    if (ref) return { type: 'createClass', name: `Class ${ref.num}`, section: ref.section };
    return { type: 'go', path: '/classes', label: 'Classes. Say create class, then the class and section, like create class 8 B' };
  }
  if (/\bstudent (app|side|view|screen)\b/.test(t)) return { type: 'student' };
  if (/\b(new|create|make|draft|add|set) (a )?(new )?(test|paper|question paper|exam)\b/.test(t)) {
    const ref = classRef(t);
    let c = ref ? matchClass(ref, ctx.classes) : null;
    if (!c && ctx.lastClassId && /\b(for )?(it|that class|this class|the same class|them)\b|\bfor (this|that)\b/.test(t)) c = (ctx.classes || []).find((x) => x.id === ctx.lastClassId) || null;
    return { type: 'go', path: '/new', label: 'New test', prefill: c ? { classId: c.id } : undefined };
  }
  if (/\b(un ?publish)\b/.test(t)) return { type: 'unpublish' };
  if (/\bpublish\b/.test(t)) return { type: 'publish' };
  if (/\b(read|tell|say|speak)\b.*\b(results?|summary|status|report)\b|\bhow did (the|my) class do\b|\bhow many (have )?submitted\b/.test(t)) return { type: 'summary' };

  // "open class 8 B", "class eight bee"
  {
    const c = /\bclass\b/.test(t) ? matchClass(classRef(t), ctx.classes) : null;
    if (c && !/\b(test|paper)\b/.test(t)) return { type: 'go', path: `/class/${c.id}`, label: `${c.name} ${c.section || ''}`.trim() };
  }
  const named = t.replace(/\beight\b/g, '8').replace(/\bnine\b/g, '9').replace(/\bten\b/g, '10').replace(/\bseven\b/g, '7').replace(/\bsix\b/g, '6');
  const cls = (ctx.classes || [])
    .map((c) => {
      const label = clean(`${c.name} ${c.section || ''}`);
      const num = (label.match(/\d+/) || [])[0];
      const sec = clean(c.section || '');
      let score = 0;
      if (num && new RegExp(`\\b${num}\\b`).test(named) && /\bclass\b/.test(named)) score = 0.7;
      if (score && sec && new RegExp(`\\b${num}\\s*${sec}\\b`).test(named.replace(/\bbee\b/g, 'b'))) score = 1;
      return { c, score };
    })
    .filter((x) => x.score)
    .sort((a, b) => b.score - a.score)[0];
  const test = (ctx.tests || [])
    .map((x) => ({ x, score: nameHit(x.title, t) }))
    .filter((m) => m.score >= 0.5)
    .sort((a, b) => b.score - a.score)[0];
  if (/\b(open|show|go to|view)\b/.test(t) || cls || test) {
    if (test && (!cls || test.score >= 0.75)) return { type: 'go', path: `/test/${test.x.id}`, label: test.x.title };
    if (cls) return { type: 'go', path: `/class/${cls.c.id}`, label: `${cls.c.name} ${cls.c.section || ''}`.trim() };
  }
  for (const [tab, re] of TABS) if (re.test(t)) return { type: 'go', path: `/${tab}`, label: tab === 'bank' ? 'Question bank' : tab[0].toUpperCase() + tab.slice(1) };
  return null;
}

// ── marking by voice (on a student's review page) ──
const num = (w) => {
  if (w == null) return null;
  const half = /\b(and a half|point five|\.5|साढ़े)\b/.test(w);
  const m = String(w).match(/\d+(?:\.\d+)?/);
  if (m) return Number(m[0]);
  const n = parseNumber(String(w).split(' ')[0]);
  return n == null ? null : n + (half ? 0.5 : 0);
};
const Q = '(?:question|q|sawal|सवाल|प्रश्न)\\s*(?:number\\s*)?([a-z0-9]+)';
const MARKS = '([a-z0-9.]+(?:\\s+and a half)?)\\s*(?:marks?|points?|अंक|नंबर)';
export function markCommand(t) {
  if (/\bapprove (all|everything|all (the )?(suggested )?marks)\b|\baccept all\b/.test(t)) return { type: 'approveAll' };
  if (/\b(next|agla) (student|child|bachcha)\b|^next$/.test(t)) return { type: 'nextStudent' };
  if (/\b(previous|pichla|last) (student|child)\b/.test(t)) return { type: 'prevStudent' };
  if (/\b(publish|release) (the )?(results?|marks)\b/.test(t)) return { type: 'publishResults' };
  if (/\b(suggest|get) (the )?marks\b|\bmark (it|this|with ai)\b/.test(t)) return { type: 'suggestMarks' };
  let m = t.match(new RegExp(`\\b(?:accept|approve|ok|okay)\\s+${Q}`));
  if (m && num(m[1]) != null) return { type: 'acceptMark', q: num(m[1]) };
  m = t.match(new RegExp(`\\b(?:play|listen to)\\s+(?:the\\s+)?(?:answer to\\s+|recording (?:of|for)\\s+)?${Q}`));
  if (m && num(m[1]) != null) return { type: 'playAnswer', q: num(m[1]) };
  m = t.match(new RegExp(`\\bread\\s+(?:the\\s+)?(?:answer\\s+(?:to|for|of)\\s+)?${Q}`));
  if (m && num(m[1]) != null) return { type: 'readAnswer', q: num(m[1]) };
  // "give question 2 three marks", "question 2 three marks", "change question 2 to 3 marks", "question 2: 3 and a half marks"
  m = t.match(new RegExp(`${Q}\\s*(?:to|gets?|is|should be|=)?\\s*${MARKS}`)) ||
    t.match(new RegExp(`\\b(?:give|mark|set)\\s+${MARKS}\\s+(?:to|for)\\s+${Q}`));
  if (m) {
    const swapped = /^(?:give|mark|set)/.test(m[0]) && !/^(?:give|mark|set)\s+(?:question|q|sawal|सवाल|प्रश्न)/.test(m[0]);
    const q = num(swapped ? m[2] : m[1]);
    const marks = num(swapped ? m[1] : m[2]);
    if (q != null && marks != null) return { type: 'setMark', q, marks };
  }
  return null;
}

export const TEACHER_VOICE_HELP =
  'You can say: open classes, create class 8 B, new test for class 8 B, sign out, open tests, results, or analytics. Open class 8 B. Open the photosynthesis test. New test. Publish this test. How did the class do. On the new test page: class 8 B, subject science, chapters photosynthesis, 3 written questions, 2 multiple choice, 20 marks, 30 minutes, then draft it with AI. When marking: suggest marks, read question 2, play question 2, give question 2 three marks, accept question 1, approve all, next student, publish results.';
