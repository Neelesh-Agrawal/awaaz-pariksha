// Vercel function: /api/paper (AI question-paper drafts). Uses the same GROQ_API_KEY as /api/intent.
import { handlePaper } from '../server/paper.js';

export const config = { maxDuration: 60 };

export default async function handler(req, res) {
  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = null;
    }
  }
  const out = await handlePaper(req.method, body);
  res.setHeader('Cache-Control', 'no-store');
  res.status(out.status).json(out.body);
}
