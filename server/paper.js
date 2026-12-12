// AI question-paper drafts. Runs on the server so the API key never reaches the browser.
// Without a key it answers { enabled: false } and teachers upload or type their paper instead.
import { PAPER_SCHEMA, buildPaperPrompt, validatePaper } from '../shared/paperAgent.js';

function provider(env) {
  if (!env.GROQ_API_KEY) return null;
  // A larger model than the instruction helper: drafting needs more reasoning than a command.
  const model = env.GROQ_PAPER_MODEL || 'openai/gpt-oss-120b';
  const backup = env.GROQ_PAPER_BACKUP_MODEL === undefined ? 'openai/gpt-oss-20b' : env.GROQ_PAPER_BACKUP_MODEL;
  return { url: 'https://api.groq.com/openai/v1/chat/completions', key: env.GROQ_API_KEY, models: [model, backup].filter((m, i, a) => m && a.indexOf(m) === i) };
}

/** GET → status; POST { input } → { title, questions, warnings, total, model }. Returns { status, body }. */
export async function handlePaper(method, body, env = process.env, fetchImpl = fetch) {
  const p = provider(env);
  if (method === 'GET') return { status: 200, body: { enabled: !!p, model: p?.models[0] || null } };
  if (method !== 'POST') return { status: 405, body: { error: 'method' } };
  if (!p) return { status: 200, body: { enabled: false, error: 'key not set' } };

  const { system, user, input } = buildPaperPrompt(body?.input || {});
  if (!input.chapters && !input.syllabus) return { status: 400, body: { error: 'Give at least the chapters or some syllabus text.' } };
  if (input.written + input.mcq < 1) return { status: 400, body: { error: 'Ask for at least one question.' } };

  const started = Date.now();
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), Number(env.PAPER_TIMEOUT_MS) || 50000);
  try {
    let last = 'none';
    for (const model of p.models) {
      const req = {
        model,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        temperature: 0.4,
        max_completion_tokens: 6000,
        response_format: { type: 'json_schema', json_schema: { name: 'paper', strict: true, schema: PAPER_SCHEMA } },
      };
      if (/gpt-oss/.test(model)) {
        req.reasoning_effort = 'low';
        req.include_reasoning = false;
      }
      const r = await fetchImpl(p.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${p.key}` },
        body: JSON.stringify(req),
        signal: ac.signal,
      });
      if (r.status === 429 || r.status >= 500) {
        last = `provider ${r.status}`;
        continue; // busy: try the backup model
      }
      if (!r.ok) return { status: 502, body: { error: `The AI service answered ${r.status}.`, ms: Date.now() - started } };
      const data = await r.json();
      let raw = null;
      try {
        raw = JSON.parse(data?.choices?.[0]?.message?.content || 'null');
      } catch {
        raw = null;
      }
      if (!raw) {
        last = 'unreadable reply';
        continue;
      }
      const paper = validatePaper(raw, input);
      // Marks that do not add up: ask once more, saying exactly what was wrong.
      const totalWarn = paper.warnings.find((w) => w.kind === 'total');
      if (totalWarn && !body?.retried) {
        const again = await handlePaper('POST', { ...body, retried: true, input: { ...body.input, note: `${body.input?.note ? `${body.input.note}. ` : ''}Last time: ${totalWarn.message} Make the question marks add up exactly to ${input.totalMarks}.` } }, env, fetchImpl);
        if (again.status === 200 && !again.body.warnings?.some((w) => w.kind === 'total')) return again;
      }
      return { status: 200, body: { ...paper, model, ms: Date.now() - started } };
    }
    return { status: 503, body: { error: `The AI service is busy (${last}). Try again in a minute.`, ms: Date.now() - started } };
  } catch (e) {
    return { status: 504, body: { error: e.name === 'AbortError' ? 'The AI took too long. Try fewer questions, or try again.' : 'Could not reach the AI service.', ms: Date.now() - started } };
  } finally {
    clearTimeout(timer);
  }
}
