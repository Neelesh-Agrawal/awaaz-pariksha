// AI helper for misheard or unusual instructions. Runs on the server so the API key never
// reaches the browser. Without a key it answers { enabled: false } and the app uses its rules only.
import { AI_SCHEMA, buildSystemPrompt, validateAiCommand } from '../shared/aiCommands.js';

function provider(env) {
  if (env.GROQ_API_KEY) {
    // Free-tier limits are per model, so a second model takes over when the first is busy (429).
    const model = env.GROQ_MODEL || 'openai/gpt-oss-20b';
    const backup = env.GROQ_BACKUP_MODEL === undefined ? 'openai/gpt-oss-120b' : env.GROQ_BACKUP_MODEL;
    return { name: 'groq', url: 'https://api.groq.com/openai/v1/chat/completions', key: env.GROQ_API_KEY, model, models: [model, backup].filter((m, i, a) => m && a.indexOf(m) === i) };
  }
  if (env.XAI_API_KEY) {
    const model = env.XAI_MODEL || 'grok-3-mini';
    return { name: 'xai', url: 'https://api.x.ai/v1/chat/completions', key: env.XAI_API_KEY, model, models: [model] };
  }
  return null;
}

const SYSTEM = buildSystemPrompt();

/** GET → status; POST {text, ctx} → {cmd}. Returns { status, body }. */
export async function handleIntent(method, body, env = process.env) {
  const p = provider(env);
  if (method === 'GET') return { status: 200, body: { enabled: !!p, provider: p?.name || null, model: p?.model || null } };
  if (method !== 'POST') return { status: 405, body: { error: 'method' } };
  if (!p) return { status: 200, body: { enabled: false, cmd: null, error: 'key not set' } };

  const text = typeof body?.text === 'string' ? body.text.trim().slice(0, 300) : '';
  if (!text) return { status: 400, body: { cmd: null, error: 'no text' } };
  const ctx = body?.ctx || {};
  const situation = ctx.mcq
    ? `The student is on a multiple-choice question with ${ctx.options || 4} options.`
    : `The student is on a written question${ctx.recording ? ', recording an answer' : ''}${ctx.editing ? ', editing the answer' : ''}.`;

  const request = (model) => {
    const req = {
      model,
      messages: [
        { role: 'system', content: SYSTEM },
        { role: 'user', content: `${situation}
Student said: "${text}"` },
      ],
      temperature: 0,
      max_completion_tokens: 300,
    };
    if (p.name === 'groq') {
      req.response_format = { type: 'json_schema', json_schema: { name: 'command', strict: true, schema: AI_SCHEMA } };
      if (/gpt-oss/.test(model)) {
        req.reasoning_effort = 'low';
        req.include_reasoning = false;
      }
    } else {
      req.response_format = { type: 'json_object' };
    }
    return req;
  };

  const started = Date.now();
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 2300);
  try {
    let last = 'none';
    for (const model of p.models) {
      const r = await fetch(p.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${p.key}` },
        body: JSON.stringify(request(model)),
        signal: ac.signal,
      });
      if (r.status === 429 || r.status >= 500) {
        last = `provider ${r.status}`;
        continue; // busy: try the backup model
      }
      if (!r.ok) return { status: 200, body: { cmd: null, error: `provider ${r.status}`, ms: Date.now() - started } };
      const data = await r.json();
      let raw = null;
      try {
        raw = JSON.parse(data?.choices?.[0]?.message?.content || 'null');
      } catch {
        raw = null;
      }
      return { status: 200, body: { cmd: validateAiCommand(raw, ctx), model, ms: Date.now() - started } };
    }
    return { status: 200, body: { cmd: null, error: last, ms: Date.now() - started } };
  } catch (e) {
    return { status: 200, body: { cmd: null, error: e.name === 'AbortError' ? 'timeout' : 'network', ms: Date.now() - started } };
  } finally {
    clearTimeout(timer);
  }
}
