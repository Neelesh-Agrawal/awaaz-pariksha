// AI mark suggestions for one submission. Runs on the server so the API key never reaches the
// browser. The reply is checked by code (shared/markAgent.js) before it is returned: quotes
// must be in the answer, marks are capped, and multiple choice is marked by code only.
// Without a key, multiple choice is still marked and written answers are left for the teacher.
import { MARK_SCHEMA, buildMarkPrompt, checkMarks } from '../shared/markAgent.js';

function provider(env) {
  if (!env.GROQ_API_KEY) return null;
  const model = env.GROQ_MARK_MODEL || env.GROQ_PAPER_MODEL || 'openai/gpt-oss-120b';
  const backup = env.GROQ_MARK_BACKUP_MODEL === undefined ? 'openai/gpt-oss-20b' : env.GROQ_MARK_BACKUP_MODEL;
  return { url: 'https://api.groq.com/openai/v1/chat/completions', key: env.GROQ_API_KEY, models: [model, backup].filter((m, i, a) => m && a.indexOf(m) === i) };
}

const clean = (body) => {
  const questions = Array.isArray(body?.questions) ? body.questions.slice(0, 60) : [];
  return {
    questions: questions.map((q) => ({
      type: q?.type === 'mcq' ? 'mcq' : 'text',
      text: String(q?.text || '').slice(0, 2000),
      marks: Number(q?.marks) || 0,
      options: Array.isArray(q?.options) ? q.options.map((o) => String(o).slice(0, 300)) : [],
      answer_index: Number.isInteger(q?.answer_index) ? q.answer_index : -1,
      rubric: Array.isArray(q?.rubric) ? q.rubric.slice(0, 12).map((r) => ({ point: String(r?.point || '').slice(0, 400), marks: Number(r?.marks) || 0 })) : [],
      model_answer: String(q?.model_answer || '').slice(0, 2000),
    })),
    answers: (Array.isArray(body?.answers) ? body.answers : []).map((a) => String(a || '').slice(0, 6000)),
    choices: Array.isArray(body?.choices) ? body.choices : [],
    doubts: (Array.isArray(body?.doubts) ? body.doubts : []).slice(0, 80).map((d) => ({
      q: Number(d?.q) || 0,
      words: (Array.isArray(d?.words) ? d.words : []).slice(0, 4).map((w) => String(w).slice(0, 40)),
      heardAs: (Array.isArray(d?.heardAs) ? d.heardAs : []).slice(0, 4).map((w) => String(w).slice(0, 40)),
    })),
    subject: String(body?.subject || '').slice(0, 80),
    language: String(body?.language || 'en-IN').slice(0, 10),
  };
};

/** GET → status; POST { questions, answers, choices } → { marks, model, ms }. Returns { status, body }. */
export async function handleMark(method, body, env = process.env, fetchImpl = fetch) {
  const p = provider(env);
  if (method === 'GET') return { status: 200, body: { enabled: !!p, model: p?.models[0] || null } };
  if (method !== 'POST') return { status: 405, body: { error: 'method' } };
  const input = clean(body);
  if (!input.questions.length) return { status: 400, body: { error: 'No questions to mark.' } };

  const started = Date.now();
  const { system, user, count } = buildMarkPrompt(input);
  if (!p || !count) return { status: 200, body: { marks: checkMarks(input, null), model: null, ai: !!p, ms: Date.now() - started } };

  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), Number(env.MARK_TIMEOUT_MS) || 50000);
  try {
    let last = 'none';
    for (const model of p.models) {
      const req = {
        model,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        temperature: 0,
        max_completion_tokens: 5000,
        response_format: { type: 'json_schema', json_schema: { name: 'marks', strict: true, schema: MARK_SCHEMA } },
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
        continue;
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
      return { status: 200, body: { marks: checkMarks(input, raw), model, ai: true, ms: Date.now() - started } };
    }
    return { status: 503, body: { error: `The AI service is busy (${last}). Try again in a minute.`, ms: Date.now() - started } };
  } catch (e) {
    return { status: 504, body: { error: e.name === 'AbortError' ? 'The AI took too long. Try again.' : 'Could not reach the AI service.', ms: Date.now() - started } };
  } finally {
    clearTimeout(timer);
  }
}
