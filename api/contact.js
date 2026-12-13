// Vercel function: /api/contact ("Bring it to your school" form → email with Resend, when configured).
import { handleContact } from '../server/contact.js';

export default async function handler(req, res) {
  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = null;
    }
  }
  const out = await handleContact(req.method, body);
  res.setHeader('Cache-Control', 'no-store');
  res.status(out.status).json(out.body);
}
