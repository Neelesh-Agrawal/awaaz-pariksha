// Vercel function: /api/mark (AI mark suggestions, checked by code). Uses the same GROQ_API_KEY as /api/intent.
import { handleMark } from '../server/mark.js';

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
  const out = await handleMark(req.method, body);
  res.setHeader('Cache-Control', 'no-store');
  res.status(out.status).json(out.body);
}
