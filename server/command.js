// AI fallback for the teacher's voice commands. The rules (lib/voiceNav.js) go first; only when
// they do not understand, the AI is shown what was heard and the list of actions on screen, and
// may only pick one of them by its id, or "none". It never edits anything itself.

function provider(env) {
  if (!env.GROQ_API_KEY) return null;
  const model = env.GROQ_MODEL || 'openai/gpt-oss-20b';
  const backup = env.GROQ_BACKUP_MODEL === undefined ? 'openai/gpt-oss-120b' : env.GROQ_BACKUP_MODEL;
  return { url: 'https://api.groq.com/openai/v1/chat/completions', key: env.GROQ_API_KEY, models: [model, backup].filter((m, i, a) => m && a.indexOf(m) === i) };
}

const SYSTEM = [
  'You turn a teacher\'s spoken request into ONE action from the given list.',
  'The words come from speech recognition, so expect misheard words, Hindi or Hinglish, and casual phrasing.',
  'Pick the action the teacher most clearly means. If none fits, or it is unclear, answer "none".',
  'For actions that need a number (question number, marks), fill q and marks from what was said; otherwise use 0.',
  'Never invent an id that is not in the list.',
].join('\n');

/** POST { text, actions: [{ id, label }] } → { id, q, marks } (id is one of the given ids, or 'none'). */
export async function handleCommand(method, body, env = process.env, fetchImpl = fetch) {
  const p = provider(env);
  if (method === 'GET') return { status: 200, body: { enabled: !!p } };
  if (method !== 'POST') return { status: 405, body: { error: 'method' } };
  if (!p) return { status: 200, body: { id: 'none', ai: false } };
  const text = String(body?.text || '').slice(0, 300);
  const actions = (Array.isArray(body?.actions) ? body.actions : []).slice(0, 80).map((a) => ({ id: String(a?.id || '').slice(0, 80), label: String(a?.label || '').slice(0, 120) })).filter((a) => a.id);
  if (!text || !actions.length) return { status: 400, body: { error: 'Nothing to choose from.' } };
  const ids = [...actions.map((a) => a.id), 'none'];
  const schema = {
    type: 'object',
    additionalProperties: false,
    required: ['id', 'q', 'marks'],
    properties: { id: { type: 'string', enum: ids }, q: { type: 'integer' }, marks: { type: 'number' } },
  };
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 6000);
  try {
    for (const model of p.models) {
      const req = {
        model,
        messages: [
          { role: 'system', content: SYSTEM },
          { role: 'user', content: JSON.stringify({ heard: text, actions }) },
        ],
        temperature: 0,
        max_completion_tokens: 200,
        response_format: { type: 'json_schema', json_schema: { name: 'command', strict: true, schema } },
      };
      if (/gpt-oss/.test(model)) {
        req.reasoning_effort = 'low';
        req.include_reasoning = false;
      }
      const r = await fetchImpl(p.url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${p.key}` }, body: JSON.stringify(req), signal: ac.signal });
      if (r.status === 429 || r.status >= 500) continue;
      if (!r.ok) break;
      const data = await r.json();
      let out = null;
      try {
        out = JSON.parse(data?.choices?.[0]?.message?.content || 'null');
      } catch {
        out = null;
      }
      if (!out || !ids.includes(out.id)) continue;
      return { status: 200, body: { id: out.id, q: Number(out.q) || 0, marks: Number(out.marks) || 0, ai: true, model } };
    }
    return { status: 200, body: { id: 'none', ai: true } };
  } catch {
    return { status: 200, body: { id: 'none', ai: true } };
  } finally {
    clearTimeout(timer);
  }
}
