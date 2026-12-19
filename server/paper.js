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

// ── Marking guides for a paper the teacher uploaded: the questions stay exactly as they are ──
const GUIDE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['items'],
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['rubric', 'model_answer', 'answer_index', 'concept'],
        properties: {
          rubric: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['point', 'marks'], properties: { point: { type: 'string' }, marks: { type: 'number' } } } },
          model_answer: { type: 'string' },
          answer_index: { type: 'integer' },
          concept: { type: 'string' },
        },
      },
    },
  },
};
const GUIDE_SYSTEM = `You write marking guides for a teacher's existing question paper. The students are blind and answer by voice; the teacher marks with your guide.
Never change, reorder or add questions. Return exactly one item per question, in the same order.
For a spoken-answer question: one marking point per mark (a 2-mark question has 2 points of 1 mark, a 4-mark question 4 points; at most 8 points; use a 0.5 point for half marks). Each point is a separate idea a good answer must have, relevant to the question and checkable from the student's words; no two points may say the same thing. The points' marks add up EXACTLY to the question's marks. A short model answer in simple words; answer_index -1.
For a multiple-choice question: answer_index is the 0-based index of the correct option; one marking point "Chooses <the correct option>" worth all the marks; model_answer is the correct option's text.
concept: 2 to 4 words naming what the question tests. If you are unsure of the correct answer, still give your best answer; the teacher checks it.`;

/** Fixes what code can fix, flags the rest: point marks must add up; a valid option for multiple choice. */
export function checkGuide(questions, items) {
  const out = [];
  const warnings = [];
  questions.forEach((q, k) => {
    const it = items?.[k];
    const marks = Number(q.marks) || 0;
    if (!it) {
      out.push(null);
      warnings.push({ q: k, kind: 'guide', message: `Question ${k + 1}: the AI gave no marking guide. Add it yourself.` });
      return;
    }
    let rubric = (it.rubric || []).filter((r) => String(r.point || '').trim()).map((r) => ({ point: String(r.point).trim(), marks: Math.max(0, Math.round(Number(r.marks) * 2) / 2 || 0) }));
    let answer = -1;
    if (q.type === 'mcq') {
      const n = (q.options || []).length;
      answer = Number.isInteger(it.answer_index) && it.answer_index >= 0 && it.answer_index < n ? it.answer_index : -1;
      if (answer < 0) warnings.push({ q: k, kind: 'guide', message: `Question ${k + 1}: choose the correct option yourself.` });
      rubric = answer >= 0 ? [{ point: `Chooses ${String.fromCharCode(65 + answer)}: ${q.options[answer]}`, marks }] : [];
    } else {
      const sum = rubric.reduce((a, r) => a + r.marks, 0);
      if (rubric.length && sum !== marks) {
        // Put the difference on the last point if that keeps it positive; else say so.
        const last = rubric[rubric.length - 1].marks + (marks - sum);
        if (last > 0) rubric[rubric.length - 1] = { ...rubric[rubric.length - 1], marks: last };
        else warnings.push({ q: k, kind: 'guide', message: `Question ${k + 1}: the marking points add up to ${sum}, not ${marks}. Fix them.` });
      }
      if (!rubric.length) warnings.push({ q: k, kind: 'guide', message: `Question ${k + 1}: no marking points. Add them yourself.` });
    }
    out.push({ rubric, model_answer: String(it.model_answer || '').trim(), answer_index: answer, concept: String(it.concept || '').trim() });
  });
  return { guides: out, warnings };
}

async function handleGuide(body, p, env, fetchImpl) {
  const qs = (body.guide?.questions || []).slice(0, 60).map((q) => ({ type: q.type === 'mcq' ? 'mcq' : 'text', text: String(q.text || '').slice(0, 1200), marks: Number(q.marks) || 1, options: q.type === 'mcq' ? (q.options || []).map((o) => String(o).slice(0, 300)) : [] }));
  if (!qs.length) return { status: 400, body: { error: 'No questions to write a marking guide for.' } };
  const about = ['subject', 'board', 'className'].map((k) => (body.guide[k] ? `${k}: ${String(body.guide[k]).slice(0, 80)}` : '')).filter(Boolean).join('; ');
  const user = `${about ? `${about}\n` : ''}Questions (JSON):\n${JSON.stringify(qs.map((q, i) => ({ n: i + 1, ...q })))}`;
  const started = Date.now();
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), Number(env.PAPER_TIMEOUT_MS) || 50000);
  try {
    let last = 'none';
    for (const model of p.models) {
      const req = { model, messages: [{ role: 'system', content: GUIDE_SYSTEM }, { role: 'user', content: user }], temperature: 0.2, max_completion_tokens: 6000, response_format: { type: 'json_schema', json_schema: { name: 'guide', strict: true, schema: GUIDE_SCHEMA } } };
      if (/gpt-oss/.test(model)) {
        req.reasoning_effort = 'low';
        req.include_reasoning = false;
      }
      const r = await fetchImpl(p.url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${p.key}` }, body: JSON.stringify(req), signal: ac.signal });
      if (r.status === 429 || r.status >= 500) {
        last = `provider ${r.status}`;
        continue;
      }
      if (!r.ok) return { status: 502, body: { error: `The AI service answered ${r.status}.` } };
      const data = await r.json();
      let raw = null;
      try {
        raw = JSON.parse(data?.choices?.[0]?.message?.content || 'null');
      } catch {
        raw = null;
      }
      if (!raw?.items) {
        last = 'unreadable reply';
        continue;
      }
      return { status: 200, body: { ...checkGuide(qs, raw.items), model, ms: Date.now() - started } };
    }
    return { status: 503, body: { error: `The AI service is busy (${last}). Try again in a minute.` } };
  } catch (e) {
    return { status: 504, body: { error: e.name === 'AbortError' ? 'The AI took too long. Try again.' : 'Could not reach the AI service.' } };
  } finally {
    clearTimeout(timer);
  }
}

/** GET → status; POST { input } → { title, questions, warnings, total, model }; POST { guide } → { guides, warnings }. */
export async function handlePaper(method, body, env = process.env, fetchImpl = fetch) {
  const p = provider(env);
  if (method === 'GET') return { status: 200, body: { enabled: !!p, model: p?.models[0] || null } };
  if (method !== 'POST') return { status: 405, body: { error: 'method' } };
  if (!p) return { status: 200, body: { enabled: false, error: 'key not set' } };

  if (body?.guide) return handleGuide(body, p, env, fetchImpl);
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
