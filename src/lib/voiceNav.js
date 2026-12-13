import { parseNumber } from './commandParser.js';

// Spoken navigation for the two dashboards. Plain rules, no AI: what was heard becomes one
// small action, or null ("Sorry, say help to hear what you can say").

const clean = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/[.,!?;:"“”'’]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

// ── student home: Take test · Practice · My results ──
export function studentChoice(text) {
  const t = clean(text).replace(/\u093C/g, ''); // रिज़ल्ट → रिजल्ट: Chrome writes both
  if (!t) return null;
  // \b does not work around Devanagari letters, so Hindi words are matched on their own.
  if (/\b(results?|marks?|score|natija)\b/.test(t) || /नतीजा|नतीजे|रिजल्ट|परिणाम|अंक/.test(t) || /ரிசல்ட்|முடிவு|மதிப்பெண்|மார்க்/.test(t) || /^3$|\bthree\b|\bthird\b|तीन|மூன்று/.test(t)) return 'results';
  if (/\b(practi[cs]e|abhyas)\b/.test(t) || /अभ्यास|प्रैक्टिस/.test(t) || /பயிற்சி|ப்ராக்டிஸ்|பிராக்டிஸ்/.test(t) || /^2$|\btwo\b|\bsecond\b|दो|இரண்டு/.test(t)) return 'practice';
  if (/\b(test|tests|exam|pariksha|take|join)\b/.test(t) || /परीक्षा|टेस्ट|टैस्ट|इम्तिहान/.test(t) || /டெஸ்ட்|தேர்வு|பரீட்சை/.test(t) || /^1$|\bone\b|\bfirst\b|एक|ஒன்று/.test(t)) return 'test';
  return null;
}

// ── teacher dashboard ──
const TABS = [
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
  // "create class 7 A", "add a new class 9 C", "make a class": with a number, create it; without, open the form.
  {
    const m = t.replace(/\bseven\b/g, '7').replace(/\beight\b/g, '8').replace(/\bnine\b/g, '9').replace(/\bten\b/g, '10').replace(/\bsix\b/g, '6')
      .match(/\b(?:create|add|make|new|start|open a new)\s+(?:a\s+)?(?:new\s+)?class(?:\s+(\d{1,2})(?:\s*([a-z]))?)?\b/);
    if (m) return m[1] ? { type: 'createClass', name: `Class ${m[1]}`, section: (m[2] || '').toUpperCase() } : { type: 'go', path: '/classes', label: 'Classes. Type the class name in Add a class, or say create class 7 A' };
  }
  if (/\bstudent (app|side|view|screen)\b/.test(t)) return { type: 'student' };
  if (/\b(new|create|make|draft|add) (a )?(new )?(test|paper|question paper|exam)\b/.test(t)) return { type: 'go', path: '/new', label: 'New test' };
  if (/\b(un ?publish)\b/.test(t)) return { type: 'unpublish' };
  if (/\bpublish\b/.test(t)) return { type: 'publish' };
  if (/\b(read|tell|say|speak)\b.*\b(results?|summary|status|report)\b|\bhow did (the|my) class do\b|\bhow many (have )?submitted\b/.test(t)) return { type: 'summary' };

  // "open class 8 B", "class eight b"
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
  for (const [tab, re] of TABS) if (re.test(t)) return { type: 'go', path: `/${tab}`, label: tab[0].toUpperCase() + tab.slice(1) };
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
  'You can say: open classes, create class 7 A, sign out, open tests, results, or analytics. Open class 8 B. Open the photosynthesis test. New test. Publish this test. How did the class do. When marking: suggest marks, read question 2, play question 2, give question 2 three marks, accept question 1, approve all, next student, publish results.';
