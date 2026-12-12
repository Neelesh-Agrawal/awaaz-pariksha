// "Book a pilot" from the website. Online it goes to the pilot_requests table (insert only;
// read in the Supabase dashboard). Without Supabase it is kept in this browser.
export async function requestPilot(form) {
  const row = {
    name: String(form.name || '').trim().slice(0, 120),
    role: String(form.role || '').trim().slice(0, 80),
    school: String(form.school || '').trim().slice(0, 200),
    city: String(form.city || '').trim().slice(0, 80),
    contact: String(form.contact || '').trim().slice(0, 120),
    students: form.students === '' || form.students == null ? null : Math.max(0, Math.min(100000, Number(form.students) || 0)),
    note: String(form.note || '').trim().slice(0, 1000),
  };
  if (!row.name || !row.school || row.contact.length < 3) throw new Error('Please give your name, school and a phone number or email.');
  const url = import.meta.env?.VITE_SUPABASE_URL;
  const key = import.meta.env?.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) {
    const all = JSON.parse(localStorage.getItem('awaazPariksha.pilots.v1') || '[]');
    localStorage.setItem('awaazPariksha.pilots.v1', JSON.stringify([...all, { ...row, at: new Date().toISOString() }]));
    return { saved: 'device' };
  }
  const { createClient } = await import('@supabase/supabase-js');
  const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, storageKey: 'awaaz-site' } });
  const { error } = await sb.from('pilot_requests').insert(row);
  if (error) throw new Error('Could not send it. Please try again.');
  return { saved: 'server' };
}
