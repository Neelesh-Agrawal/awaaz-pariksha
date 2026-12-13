// Versions of a published paper in the students' languages, so each student hears the questions
// in the language they chose. Only question text and options are translated (never answers or
// marking points). Technical terms keep the textbook word in brackets.

const NAMES = { 'hi-IN': 'Hindi (simple everyday Hindi in Devanagari; keep the English or textbook term in brackets after technical words)', 'ta-IN': 'Tamil (simple everyday Tamil; keep the English term in brackets after technical words)', 'ml-IN': 'Malayalam (simple everyday Malayalam; keep the English term in brackets after technical words)', 'te-IN': 'Telugu (simple everyday Telugu; keep the English term in brackets after technical words)', 'kn-IN': 'Kannada (simple everyday Kannada; keep the English term in brackets after technical words)' };

function provider(env) {
  if (!env.GROQ_API_KEY) return null;
  const model = env.GROQ_PAPER_MODEL || 'openai/gpt-oss-120b';
  const backup = env.GROQ_PAPER_BACKUP_MODEL === undefined ? 'openai/gpt-oss-20b' : env.GROQ_PAPER_BACKUP_MODEL;
  return { url: 'https://api.groq.com/openai/v1/chat/completions', key: env.GROQ_API_KEY, models: [model, backup].filter((m, i, a) => m && a.indexOf(m) === i) };
}

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['questions'],
  properties: {
    questions: {
      type: 'array',
      items: { type: 'object', additionalProperties: false, required: ['text', 'options'], properties: { text: { type: 'string' }, options: { type: 'array', items: { type: 'string' } } } },
    },
  },
};

async function one(p, lang, questions, fetchImpl, signal) {
  const system = [
    `Translate school exam questions into ${NAMES[lang]}.`,
    'They are read aloud to blind students, so keep them short, clear and natural when spoken.',
    'Keep the meaning exactly; do not add hints or answers. Keep numbers, units and names.',
    'Return the same number of questions, in the same order; for each, the same number of options.',
  ].join('\n');
  for (const model of p.models) {
    const req = {
      model,
      messages: [{ role: 'system', content: system }, { role: 'user', content: JSON.stringify({ questions }) }],
      temperature: 0.2,
      max_completion_tokens: 6000,
      response_format: { type: 'json_schema', json_schema: { name: 'translation', strict: true, schema: SCHEMA } },
    };
    if (/gpt-oss/.test(model)) {
      req.reasoning_effort = 'low';
      req.include_reasoning = false;
    }
    const r = await fetchImpl(p.url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${p.key}` }, body: JSON.stringify(req), signal });
    if (r.status === 429 || r.status >= 500) continue;
    if (!r.ok) return null;
    const data = await r.json();
    let out = null;
    try {
      out = JSON.parse(data?.choices?.[0]?.message?.content || 'null');
    } catch {
      out = null;
    }
    // Code checks: same count, same number of options, nothing empty. Otherwise, no translation.
    const ok = out?.questions?.length === questions.length && out.questions.every((q, i) => q.text?.trim() && q.options.length === questions[i].options.length);
    if (ok) return out.questions;
  }
  return null;
}

/** POST { questions: [{text, options}], to: ['hi-IN', 'ta-IN'] } → { translations: { 'hi-IN': [...] } } */
export async function handleTranslate(method, body, env = process.env, fetchImpl = fetch) {
  const p = provider(env);
  if (method === 'GET') return { status: 200, body: { enabled: !!p } };
  if (method !== 'POST') return { status: 405, body: { error: 'method' } };
  if (!p) return { status: 200, body: { translations: {}, ai: false } };
  const questions = (Array.isArray(body?.questions) ? body.questions : []).slice(0, 60).map((q) => ({ text: String(q?.text || '').slice(0, 2000), options: (Array.isArray(q?.options) ? q.options : []).map((o) => String(o).slice(0, 300)) }));
  const to = (Array.isArray(body?.to) ? body.to : []).filter((l) => NAMES[l]);
  if (!questions.length || !to.length) return { status: 400, body: { error: 'Nothing to translate.' } };
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 50000);
  try {
    const results = await Promise.all(to.map((lang) => one(p, lang, questions, fetchImpl, ac.signal).catch(() => null)));
    const translations = {};
    to.forEach((lang, i) => {
      if (results[i]) translations[lang] = results[i];
    });
    return { status: 200, body: { translations, ai: true } };
  } catch {
    return { status: 200, body: { translations: {}, ai: true } };
  } finally {
    clearTimeout(timer);
  }
}
