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
  const t = clean(text);
  if (!t) return null;
  // \b does not work around Devanagari letters, so Hindi words are matched on their own.
  if (/\b(results?|marks?|score|natija)\b/.test(t) || /नतीजा|रिजल्ट|अंक/.test(t) || /^3$|\bthree\b|\bthird\b|तीन/.test(t)) return 'results';
  if (/\b(practi[cs]e|abhyas)\b/.test(t) || /अभ्यास|प्रैक्टिस/.test(t) || /^2$|\btwo\b|\bsecond\b|दो/.test(t)) return 'practice';
  if (/\b(test|exam|pariksha|take|join)\b/.test(t) || /परीक्षा|टेस्ट/.test(t) || /^1$|\bone\b|\bfirst\b|एक/.test(t)) return 'test';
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
  const t = clean(text);
  if (!t) return null;
  if (/\b(help|what can i say|commands)\b/.test(t)) return { type: 'help' };
  if (/\b(sign|log) ?out\b/.test(t)) return { type: 'signout' };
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

export const TEACHER_VOICE_HELP =
  'You can say: open classes, open tests, results, or analytics. Open class 8 B. Open the photosynthesis test. New test. Publish this test. How did the class do. Sign out.';
