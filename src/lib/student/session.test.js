import { describe, it, expect } from 'vitest';
import { matchStudents, nameScore, spokenCode, secondsLeft, createLocalStudentBackend } from './session.js';
import { createLocalStore } from '../store/local.js';
import { seedDemo, DEMO_CODE, DEMO_STUDENTS } from '../demoData.js';

const memoryStorage = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};
const students = DEMO_STUDENTS.map((s, i) => ({ id: `s${i}`, ...s }));

describe('student name matching (one-device mode)', () => {
  it('finds the student from a name, a sentence, a misspelling or a roll number', () => {
    expect(matchStudents(students, 'Riya')[0].name).toBe('Riya Sharma');
    expect(matchStudents(students, 'my name is ria sharma')[0].name).toBe('Riya Sharma');
    expect(matchStudents(students, 'kavya')[0].name).toBe('Kavya Iyer');
    expect(matchStudents(students, 'roll number 15')[0].name).toBe('Tenzin Dorje');
    expect(matchStudents(students, '16')[0].name).toBe('Meera Pillai');
  });
  it('returns nothing for unrelated speech, and at most 3 candidates', () => {
    expect(matchStudents(students, 'photosynthesis')).toEqual([]);
    expect(matchStudents(students, 'a').length).toBeLessThanOrEqual(3);
  });
  it('scores an exact name highest', () => {
    expect(nameScore('Riya Sharma', 'Riya Sharma')).toBe(1);
    expect(nameScore('Riya Sharma', 'Meera')).toBeLessThan(0.3);
  });
});

describe('spoken test code', () => {
  it('reads digits said in English, Hindi words, Devanagari or numerals', () => {
    expect(spokenCode('four two seven nine one three')).toBe('427913');
    expect(spokenCode('427 913')).toBe('427913');
    expect(spokenCode('char do saat nau ek teen')).toBe('427913');
    expect(spokenCode('चार दो सात नौ एक तीन')).toBe('427913');
    expect(spokenCode('४२७९१३')).toBe('427913');
  });
  it('reads digits said in Tamil words, spoken forms and Tamil numerals', () => {
    expect(spokenCode('நான்கு இரண்டு ஏழு ஒன்பது ஒன்று மூன்று')).toBe('427913');
    expect(spokenCode('நாலு ரெண்டு ஏழு ஒன்பது ஒண்ணு மூணு')).toBe('427913');
    expect(spokenCode('இரட்டை நான்கு இரண்டு ஏழு ஒன்பது ஒன்று')).toBe('442791');
    expect(spokenCode('௪௨௭௯௧௩')).toBe('427913');
    expect(spokenCode('നാല് രണ്ട് ഏഴ് ഒമ്പത് ഒന്ന് മൂന്ന്')).toBe('427913');
    expect(spokenCode('నాలుగు రెండు ఏడు తొమ్మిది ఒకటి మూడు')).toBe('427913');
    expect(spokenCode('ನಾಲ್ಕು ಎರಡು ಏಳು ಒಂಬತ್ತು ಒಂದು ಮೂರು')).toBe('427913');
  });
  it('rejects anything that is not exactly 6 digits', () => {
    expect(spokenCode('four two seven')).toBe('');
    expect(spokenCode('hello')).toBe('');
    expect(spokenCode('1234567')).toBe('');
  });
});

describe('server clock', () => {
  it('counts down from the server start time, correcting this device clock', () => {
    const started = '2026-12-13T10:00:00.000Z';
    const serverNow = '2026-12-13T10:10:00.000Z';
    const deviceNow = Date.parse('2026-12-13T10:05:00.000Z'); // device is 5 minutes slow
    expect(secondsLeft({ started_at: started, server_now: serverNow, total_minutes: 40 }, deviceNow, deviceNow)).toBe(30 * 60);
    expect(secondsLeft({ started_at: started, server_now: serverNow, total_minutes: 0 }, deviceNow)).toBeNull();
  });
});

describe('one-device student flow', () => {
  const setup = async () => {
    const storage = memoryStorage();
    globalThis.localStorage = storage;
    const store = createLocalStore(storage);
    await store.signIn();
    await store.onboard({ schoolName: 'S', teacherName: 'T' });
    await seedDemo(store);
    return createLocalStudentBackend(storage);
  };

  it('joins, saves, resumes and submits with a seal', async () => {
    const b = await setup();
    const t = await b.findTest(DEMO_CODE);
    expect(t.total_minutes).toBe(40);
    expect(await b.findTest('000000')).toBeNull();
    const [riya] = await b.match(DEMO_CODE, 'riya sharma');
    const s = await b.start(DEMO_CODE, riya.student_id);
    expect(s.questions[0]).not.toHaveProperty('rubric');
    expect(s.questions[0]).not.toHaveProperty('model_answer');
    await b.event(s.attempt_id, s.token, 'answers', { answers: [['Plants make food.']], current: 0 });
    await expect(b.event(s.attempt_id, 'wrong', 'x', {})).rejects.toThrow(/Session not valid/);

    // Rejoin after a crash: a new token, the same attempt, the saved answers.
    const again = await b.start(DEMO_CODE, riya.student_id);
    expect(again.attempt_id).toBe(s.attempt_id);
    await expect(b.event(s.attempt_id, s.token, 'x', {})).rejects.toThrow(/Session not valid/);
    const r = await b.resume(again.attempt_id, again.token);
    expect(r.snapshot.answers[0][0]).toBe('Plants make food.');

    const done = await b.submit(again.attempt_id, again.token, { final: true });
    expect(done.seal).toMatch(/^[0-9A-F]{8}$/);
    await expect(b.event(again.attempt_id, again.token, 'x', {})).rejects.toThrow(/submitted/);
    expect((await b.start(DEMO_CODE, riya.student_id)).submitted).toBe(true);
  });
});
