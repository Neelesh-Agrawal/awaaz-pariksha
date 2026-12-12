// Vercel function: /api/command (AI fallback for teacher voice commands). Uses the same GROQ_API_KEY as /api/intent.
import { handleCommand } from '../server/command.js';

export const config = { maxDuration: 15 };

export default async function handler(req, res) {
  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = null;
    }
  }
  const out = await handleCommand(req.method, body);
  res.setHeader('Cache-Control', 'no-store');
  res.status(out.status).json(out.body);
}
