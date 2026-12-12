// Vercel function: /api/translate (paper versions in the students languages). Uses the same GROQ_API_KEY as /api/intent.
import { handleTranslate } from '../server/translate.js';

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
  const out = await handleTranslate(req.method, body);
  res.setHeader('Cache-Control', 'no-store');
  res.status(out.status).json(out.body);
}
