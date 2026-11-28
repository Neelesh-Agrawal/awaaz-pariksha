// AI helper for misheard or unusual instructions. Runs on the server so the API key never
// reaches the browser. Without a key it answers { enabled: false } and the app uses its rules only.
import { AI_SCHEMA, buildSystemPrompt, validateAiCommand } from '../shared/aiCommands.js';

function provider(env) {
  if (env.GROQ_API_KEY) {
    return { name: 'groq', url: 'https://api.groq.com/openai/v1/chat/completions', key: env.GROQ_API_KEY, model: env.GROQ_MODEL || 'openai/gpt-oss-20b' };
  }
  if (env.XAI_API_KEY) {
    return { name: 'xai', url: 'https://api.x.ai/v1/chat/completions', key: env.XAI_API_KEY, model: env.XAI_MODEL || 'grok-3-mini' };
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

  const req = {
    model: p.model,
    messages: [
      { role: 'system', content: SYSTEM },
      { role: 'user', content: `${situation}\nStudent said: "${text}"` },
    ],
    temperature: 0,
    max_completion_tokens: 400,
  };
  if (p.name === 'groq') {
    req.response_format = { type: 'json_schema', json_schema: { name: 'command', strict: true, schema: AI_SCHEMA } };
    if (/gpt-oss/.test(p.model)) {
      req.reasoning_effort = 'low';
      req.include_reasoning = false;
    }
  } else {
    req.response_format = { type: 'json_object' };
  }

  const started = Date.now();
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 2500);
  try {
    const r = await fetch(p.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${p.key}` },
      body: JSON.stringify(req),
      signal: ac.signal,
    });
    if (!r.ok) return { status: 200, body: { cmd: null, error: `provider ${r.status}`, ms: Date.now() - started } };
    const data = await r.json();
    let raw = null;
    try {
      raw = JSON.parse(data?.choices?.[0]?.message?.content || 'null');
    } catch {
      raw = null;
    }
    return { status: 200, body: { cmd: validateAiCommand(raw, ctx), ms: Date.now() - started } };
  } catch (e) {
    return { status: 200, body: { cmd: null, error: e.name === 'AbortError' ? 'timeout' : 'network', ms: Date.now() - started } };
  } finally {
    clearTimeout(timer);
  }
}
