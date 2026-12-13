// "Bring it to your school" requests from the website, sent to the owner's inbox with Resend.
// Off until RESEND_API_KEY and CONTACT_TO are set on the server; the request is also saved in the
// pilot_requests table by the browser, so nothing is lost while email is off.
const clip = (v, n) => String(v ?? '').replace(/[\r\n]+/g, ' ').trim().slice(0, n);

export function cleanContact(b = {}) {
  return {
    name: clip(b.name, 120),
    role: clip(b.role, 80),
    school: clip(b.school, 200),
    city: clip(b.city, 80),
    contact: clip(b.contact, 120),
    students: b.students === '' || b.students == null ? '' : String(Math.max(0, Math.min(100000, Number(b.students) || 0))),
    note: String(b.note ?? '').trim().slice(0, 1000),
  };
}

/** GET → { enabled }; POST { name, school, contact, … } → { ok, emailed }. Returns { status, body }. */
export async function handleContact(method, body, env = process.env, fetchImpl = fetch) {
  const enabled = !!(env.RESEND_API_KEY && env.CONTACT_TO);
  if (method === 'GET') return { status: 200, body: { enabled } };
  if (method !== 'POST') return { status: 405, body: { error: 'method' } };
  const f = cleanContact(body || {});
  if (!f.name || !f.school || f.contact.length < 3) return { status: 400, body: { error: 'Please give your name, school and a phone number or email.' } };
  if (body?.website) return { status: 200, body: { ok: true, emailed: false } }; // a hidden field only bots fill in
  if (!enabled) return { status: 200, body: { ok: true, emailed: false } };
  const lines = [
    `Name: ${f.name}`,
    f.role && `Role: ${f.role}`,
    `School: ${f.school}`,
    f.city && `City: ${f.city}`,
    `Contact: ${f.contact}`,
    f.students && `Students: ${f.students}`,
    f.note && `\n${f.note}`,
  ].filter(Boolean);
  const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.contact);
  try {
    const r = await fetchImpl('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.RESEND_API_KEY}` },
      body: JSON.stringify({
        from: env.CONTACT_FROM || 'Awaaz Pariksha <onboarding@resend.dev>',
        to: [env.CONTACT_TO],
        ...(isEmail ? { reply_to: f.contact } : {}),
        subject: `Awaaz Pariksha: ${f.school} would like to try it`,
        text: lines.join('\n'),
      }),
    });
    if (!r.ok) return { status: 200, body: { ok: true, emailed: false, error: `email service answered ${r.status}` } };
    return { status: 200, body: { ok: true, emailed: true } };
  } catch {
    return { status: 200, body: { ok: true, emailed: false } };
  }
}
