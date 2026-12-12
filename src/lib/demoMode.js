// "Try it now": a one-click demo for mentors and visitors. It switches this browser to the
// one-device store (no account, no password), signs in a demo teacher and adds the demo class
// and the backup test (code 427913). The student side follows the same switch, so the demo test
// can be joined in this same browser. "Leave the demo" switches back to the real school data.
import { createLocalStore } from './store/local.js';
import { seedDemo, DEMO_SCHOOL } from './demoData.js';

const FLAG = 'awaazPariksha.demo.v1';

export function isDemo(storage = globalThis.localStorage) {
  try {
    return storage?.getItem(FLAG) === '1';
  } catch {
    return false;
  }
}

/** Turns the demo on and fills it with the demo school, class and backup test. Returns the test code. */
export async function enterDemo(storage = globalThis.localStorage) {
  storage.setItem(FLAG, '1');
  const store = createLocalStore(storage);
  if (!(await store.getSession())) await store.signIn('demo.teacher@awaaz.demo');
  if (!(await store.getSession())?.onboarded) await store.onboard({ schoolName: DEMO_SCHOOL, teacherName: 'Demo Teacher' });
  const existing = (await store.listTests()).find((t) => t.code && t.status === 'published');
  if (existing) return existing.code;
  const r = await seedDemo(store);
  return r.code;
}

export function leaveDemo(storage = globalThis.localStorage) {
  storage.removeItem(FLAG);
}
