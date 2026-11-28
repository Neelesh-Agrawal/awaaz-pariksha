// Vercel function: /api/intent. Set GROQ_API_KEY in the Vercel project settings to turn the AI helper on.
import { handleIntent } from '../server/intent.js';

export default async function handler(req, res) {
  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = null;
    }
  }
  const out = await handleIntent(req.method, body);
  res.setHeader('Cache-Control', 'no-store');
  res.status(out.status).json(out.body);
}
