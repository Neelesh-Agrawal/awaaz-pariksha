// One-device store: everything in this browser's localStorage. Used when no Supabase project
// is set up, for development and as the fallback demo ("one-device loop"). Same methods as the
// Supabase store, so screens do not care which one they talk to.

import { mergeAi, teacherSet, approveAll } from './marksLogic.js';
import { getClip } from '../audioStore.js';

const KEY = 'awaazPariksha.platform.v1';

const uid = () =>
  (globalThis.crypto?.randomUUID?.() || `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);
/** Height, weight and date of birth that a row gives (null clears one; missing keeps it). */
const detailsOf = (r = {}) => Object.fromEntries(['height_cm', 'weight_kg', 'dob'].filter((k) => r[k] !== undefined).map((k) => [k, r[k] === '' ? null : r[k]]));

export function randomCode(taken = new Set()) {
  for (let i = 0; i < 200; i++) {
    const c = String(100000 + Math.floor(Math.random() * 900000));
    if (!taken.has(c)) return c;
  }
  throw new Error('No free test code');
}

export function createLocalStore(storage = globalThis.localStorage) {
  const read = () => {
    try {
      const raw = storage.getItem(KEY);
      return raw ? JSON.parse(raw) : { session: null, school: null, teacher: null, classes: [], students: [], tests: [] };
    } catch {
      return { session: null, school: null, teacher: null, classes: [], students: [], tests: [] };
    }
  };
  const write = (db) => storage.setItem(KEY, JSON.stringify(db));
  const change = (fn) => {
    const db = read();
    const out = fn(db);
    write(db);
    return out;
  };
  const needTeacher = (db) => {
    if (!db.teacher) throw new Error('Please sign in first.');
  };

  const readAttempts = () => {
    try {
      return JSON.parse(storage.getItem('awaazPariksha.localAttempts.v1') || '{}');
    } catch {
      return {};
    }
  };

  // Practice a student finished from a class practice paper (written by the student side on this device).
  const PRACTICE = 'awaazPariksha.practiceAttempts.v1';
  const readPractice = () => {
    try {
      return JSON.parse(storage.getItem(PRACTICE) || '[]');
    } catch {
      return [];
    }
  };
  const writePractice = (list) => storage.setItem(PRACTICE, JSON.stringify(list.slice(0, 500)));

  return {
    mode: 'local',
    /** Question bank: past papers this school uploaded, newest first. */
    async listBankPapers() {
      return [...(read().bankPapers || [])].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    },
    async saveBankPaper(paper) {
      return change((db) => {
        needTeacher(db);
        db.bankPapers = db.bankPapers || [];
        if (paper.id) {
          const i = db.bankPapers.findIndex((x) => x.id === paper.id);
          if (i < 0) throw new Error('That past paper is no longer here.');
          db.bankPapers[i] = { ...db.bankPapers[i], ...paper };
          return db.bankPapers[i];
        }
        const row = { title: '', subject: '', grade: '', board: '', year: null, questions: [], ...paper, id: uid(), school_id: db.school.id, created_at: new Date().toISOString() };
        db.bankPapers.push(row);
        return row;
      });
    },
    async deleteBankPaper(id) {
      change((db) => {
        db.bankPapers = (db.bankPapers || []).filter((x) => x.id !== id);
      });
    },
    /** Every saved practice, newest first: { id, test_id, student_id, submitted_at, data, marks }. */
    async listPracticeAttempts() {
      return readPractice().sort((a, b) => String(b.submitted_at).localeCompare(String(a.submitted_at)));
    },
    /** Only the marks change; the student's words never do. */
    async savePracticeMarks(id, marks) {
      const list = readPractice();
      const row = list.find((x) => x.id === id);
      if (!row) throw new Error('That practice is no longer here.');
      row.marks = marks;
      writePractice(list);
      return row;
    },
    /** Used by the one-device student side. */
    async addPracticeAttempt(row) {
      const list = readPractice();
      const full = { id: uid(), submitted_at: new Date().toISOString(), marks: null, ...row };
      writePractice([full, ...list]);
      return full;
    },
    async getSession() {
      const db = read();
      return db.session ? { email: db.session.email, onboarded: !!db.teacher } : null;
    },
    // One device, no email: signing in only records who is using it.
    async signIn(email) {
      change((db) => {
        db.session = { email: String(email || 'teacher@this-device').trim() };
      });
      return { needsCode: false };
    },
    async signUp(email) {
      return this.signIn(email);
    },
    async verify() {
      return true;
    },
    async signOut() {
      change((db) => {
        db.session = null;
      });
    },
    async onboard({ schoolName, teacherName }) {
      return change((db) => {
        if (!db.session) throw new Error('Please sign in first.');
        if (!db.school) db.school = { id: uid(), name: String(schoolName || 'My school').trim() };
        db.teacher = { id: uid(), name: String(teacherName || 'Teacher').trim(), school_id: db.school.id };
        return db.school.id;
      });
    },
    async me() {
      const db = read();
      return db.teacher ? { teacher: db.teacher, school: db.school, email: db.session?.email || '' } : null;
    },
    async updateTeacher({ name }) {
      change((db) => {
        if (db.teacher) db.teacher.name = name;
      });
    },
    async changePassword() {},

    async listClasses() {
      const db = read();
      return [...db.classes].sort((a, b) => `${a.name} ${a.section}`.localeCompare(`${b.name} ${b.section}`, 'en', { numeric: true }));
    },
    async createClass({ name, section = '' }) {
      return change((db) => {
        needTeacher(db);
        const c = { id: uid(), school_id: db.school.id, name: String(name).trim(), section: String(section).trim(), created_at: new Date().toISOString() };
        db.classes.push(c);
        return c;
      });
    },
    async deleteClass(id) {
      change((db) => {
        db.classes = db.classes.filter((c) => c.id !== id);
        db.students = db.students.filter((s) => s.class_id !== id);
      });
    },
    async listStudents(classId) {
      return read()
        .students.filter((s) => s.class_id === classId)
        .sort((a, b) => a.roll.localeCompare(b.roll, 'en', { numeric: true }));
    },
    /** Make the class list match these rows ({ roll, name }); same rules as the online store. */
    async replaceStudents(classId, rows) {
      const attempts = Object.values(readAttempts());
      return change((db) => {
        needTeacher(db);
        const cur = db.students.filter((x) => x.class_id === classId);
        const want = new Set(rows.map((r) => r.roll));
        for (const x of cur.filter((c) => !want.has(c.roll))) {
          if (attempts.some((a) => a.student_id === x.id)) throw new Error(`${x.name} has test records, which are kept, so they cannot be removed.`);
        }
        db.students = db.students.filter((x) => x.class_id !== classId || want.has(x.roll));
        for (const r of rows) {
          const old = db.students.find((x) => x.class_id === classId && x.roll === r.roll);
          if (old) Object.assign(old, { name: r.name }, detailsOf(r));
          else db.students.push({ id: uid(), class_id: classId, roll: r.roll, name: r.name, ...detailsOf(r) });
        }
        return db.students.filter((x) => x.class_id === classId);
      });
    },
    async addStudent(classId, { roll, name, ...more }) {
      return change((db) => {
        needTeacher(db);
        const r = String(roll).trim();
        if (db.students.some((x) => x.class_id === classId && x.roll === r)) throw new Error(`Roll ${r} is already in this class.`);
        const st = { id: uid(), class_id: classId, roll: r, name: String(name).trim(), ...detailsOf(more) };
        db.students.push(st);
        return st;
      });
    },
    /** Change a student's roll number or name. Past test records stay linked (they use the id). */
    async updateStudent(id, { roll, name, ...more }) {
      return change((db) => {
        needTeacher(db);
        const st = db.students.find((x) => x.id === id);
        if (!st) throw new Error('That student is no longer in the class.');
        const r = String(roll).trim();
        const n = String(name).trim();
        if (!r || !n) throw new Error('Enter a roll number and a name.');
        if (db.students.some((x) => x.class_id === st.class_id && x.id !== id && x.roll === r)) throw new Error(`Roll ${r} is already in this class.`);
        st.roll = r;
        st.name = n;
        Object.assign(st, detailsOf(more));
        return { ...st };
      });
    },
    async removeStudent(id, name = 'This student') {
      if (Object.values(readAttempts()).some((a) => a.student_id === id)) throw new Error(`${name} has test records, which are kept, so they cannot be removed.`);
      change((db) => {
        db.students = db.students.filter((x) => x.id !== id);
      });
    },

    async listTests() {
      return [...read().tests].sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''));
    },
    async getTest(id) {
      return read().tests.find((t) => t.id === id) || null;
    },
    /** Create (no id) or update (with id) a test. Returns the saved test. */
    async saveTest(test) {
      return change((db) => {
        needTeacher(db);
        const now = new Date().toISOString();
        if (test.id) {
          const i = db.tests.findIndex((t) => t.id === test.id);
          if (i < 0) throw new Error('Test not found.');
          if (db.tests[i].status === 'published' && test.questions && JSON.stringify(test.questions) !== JSON.stringify(db.tests[i].questions)) {
            throw new Error('This test is published. Unpublish it before changing the questions.');
          }
          db.tests[i] = { ...db.tests[i], ...test, id: db.tests[i].id, code: db.tests[i].code, status: test.status || db.tests[i].status, updated_at: now };
          return db.tests[i];
        }
        const t = {
          title: '', subject: '', board: '', chapters: '', syllabus: '', language: 'en-IN', duration_min: 0, extra_time: true,
          total_marks: 0, source: 'ai', questions: [], warnings: [], class_id: null,
          ...test,
          id: uid(), school_id: db.school.id, teacher_id: db.teacher.id, status: 'draft', code: null, published_at: null, created_at: now, updated_at: now,
        };
        db.tests.push(t);
        return t;
      });
    },
    async deleteTest(id) {
      change((db) => {
        db.tests = db.tests.filter((t) => t.id !== id);
      });
    },
    async publishTest(id, preferred) {
      return change((db) => {
        const t = db.tests.find((x) => x.id === id);
        if (!t) throw new Error('Test not found.');
        if (!t.questions?.length) throw new Error('Add at least one question before publishing.');
        if (!t.code) {
          const taken = new Set(db.tests.map((x) => x.code).filter(Boolean));
          t.code = /^\d{6}$/.test(preferred || '') && !taken.has(preferred) ? preferred : randomCode(taken);
        }
        t.status = 'published';
        t.published_at = t.published_at || new Date().toISOString();
        t.updated_at = new Date().toISOString();
        return t.code;
      });
    },
    async unpublishTest(id) {
      change((db) => {
        const t = db.tests.find((x) => x.id === id);
        if (t) {
          t.status = 'draft';
          t.updated_at = new Date().toISOString();
        }
      });
    },
    /** Every student attempt made on this device (the one-device student side keeps them). */
    async listAttempts() {
      const all = readAttempts();
      return Object.values(all)
        .map((a) => ({ id: a.id, test_id: a.test_id, student_id: a.student_id, started_at: a.started_at, submitted_at: a.submitted_at || null, head_hash: a.head_hash || null, seal: a.head_hash ? a.head_hash.slice(0, 8).toUpperCase() : null }))
        .sort((x, y) => String(y.started_at).localeCompare(String(x.started_at)));
    },
    /** The answers a student sent: the submit event, else the last saved answers. */
    async getSubmission(attemptId) {
      const a = readAttempts()[attemptId];
      if (!a) return null;
      const ev = [...(a.events || [])].reverse().find((e) => e.kind === 'submit' && e.data?.answers) || [...(a.events || [])].reverse().find((e) => e.kind === 'answers');
      return ev?.data || null;
    },
    /** The events of one attempt, for the audit trail. */
    async listEvents(attemptId) {
      const a = readAttempts()[attemptId];
      return (a?.events || []).map(({ seq, kind, at, hash, prev }) => ({ seq, kind, at, hash, prev_hash: prev }));
    },
    async listAudio(attemptId) {
      return (readAttempts()[attemptId]?.audio || []).slice().sort((x, y) => x.question_no - y.question_no || String(x.created_at).localeCompare(String(y.created_at)) || x.sentence_no - y.sentence_no);
    },
    async audioBlob(path) {
      return getClip(path);
    },
    /** One device: a reload resumes on its own, so there are no rejoin requests. */
    async listRejoinRequests() {
      return [];
    },
    async decideRejoin() {},
    async verifyReceipt() {
      return null;
    },
    async cleanupAudio() {
      return 0;
    },
    async listMarks(attemptIds) {
      const ids = new Set(attemptIds);
      return (read().marks || []).filter((m) => ids.has(m.attempt_id));
    },
    async saveAiMarks(attemptId, suggestions) {
      return change((db) => {
        db.marks = db.marks || [];
        const mine = db.marks.filter((m) => m.attempt_id === attemptId);
        const rows = mergeAi(mine, attemptId, suggestions).map((r) => ({ id: r.id || uid(), ...r, updated_at: new Date().toISOString() }));
        db.marks = [...db.marks.filter((m) => m.attempt_id !== attemptId), ...rows];
        return rows;
      });
    },
    async setMark(attemptId, questionNo, patch, max) {
      return change((db) => {
        db.marks = db.marks || [];
        db.markChanges = db.markChanges || [];
        let row = db.marks.find((m) => m.attempt_id === attemptId && m.question_no === questionNo);
        if (!row) {
          row = { id: uid(), attempt_id: attemptId, question_no: questionNo, ai_marks: null, ai_detail: null, teacher_marks: null, comment: '', status: 'suggested' };
          db.marks.push(row);
        }
        const next = teacherSet(row, patch, max);
        db.markChanges.push({ mark_id: row.id, old: { ...row }, new: next, at: new Date().toISOString() });
        Object.assign(row, next, { updated_at: new Date().toISOString() });
        return row;
      });
    },
    async approveAllMarks(attemptId) {
      return change((db) => {
        db.markChanges = db.markChanges || [];
        const mine = (db.marks || []).filter((m) => m.attempt_id === attemptId);
        const next = approveAll(mine);
        mine.forEach((m, i) => {
          if (next[i].status !== m.status) db.markChanges.push({ mark_id: m.id, old: { ...m }, new: next[i], at: new Date().toISOString() });
          Object.assign(m, next[i]);
        });
        return mine;
      });
    },
    async listMarkChanges(markIds) {
      const ids = new Set(markIds);
      return (read().markChanges || []).filter((c) => ids.has(c.mark_id));
    },
    async publishResults(testId, on = true) {
      change((db) => {
        const t = db.tests.find((x) => x.id === testId);
        if (t) t.results_published_at = on ? new Date().toISOString() : null;
      });
    },
    /** For the student side (block 2): the published test with this code, or null. */
    async findTestByCode(code) {
      return read().tests.find((t) => t.code === String(code) && t.status === 'published') || null;
    },
    /** Wipe this device's platform data (not the student's practice exam). */
    async reset() {
      storage.removeItem(KEY);
    },
  };
}
