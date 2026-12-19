// Online store on Supabase. Used when VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are set.
// Same methods as the one-device store (local.js). Database rules live in supabase/schema.sql.

import { mergeAi, teacherSet, approveAll } from './marksLogic.js';

const fail = (error, what) => {
  if (error) throw new Error(`${what}: ${error.message || error}`);
};

/** Height, weight and date of birth that a row gives (null clears one; missing keeps it). */
const detailsOf = (r = {}) => Object.fromEntries(['height_cm', 'weight_kg', 'dob'].filter((k) => r[k] !== undefined).map((k) => [k, r[k] === '' ? null : r[k]]));

export async function createSupabaseStore(url, anonKey) {
  const { createClient } = await import('@supabase/supabase-js');
  const sb = createClient(url, anonKey, { auth: { persistSession: true, autoRefreshToken: true } });

  const teacherRow = async () => {
    const { data: u } = await sb.auth.getUser();
    if (!u?.user) return null;
    const { data, error } = await sb.from('teachers').select('id, name, school_id, schools(id, name)').eq('id', u.user.id).maybeSingle();
    fail(error, 'Reading your account');
    return data;
  };

  return {
    mode: 'online',
    async getSession() {
      const { data } = await sb.auth.getSession();
      if (!data?.session) return null;
      const t = await teacherRow();
      return { email: data.session.user.email, onboarded: !!t };
    },
    // Email and password for the finale. (Email codes need a custom email sender; later.)
    async signIn(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email: String(email).trim(), password: String(password) });
      if (error && /invalid login credentials/i.test(error.message)) throw new Error('Wrong email or password.');
      if (error && /email not confirmed/i.test(error.message)) throw new Error('This account is waiting for email confirmation. In Supabase, turn off "Confirm email" (Authentication → Sign In / Providers → Email), then try again.');
      fail(error, 'Signing in');
      return { needsCode: false };
    },
    async signUp(email, password) {
      const { data, error } = await sb.auth.signUp({ email: String(email).trim(), password: String(password) });
      fail(error, 'Creating the account');
      if (!data?.session) {
        throw new Error('Account created, but Supabase is asking for email confirmation. In Supabase, turn off "Confirm email" (Authentication → Sign In / Providers → Email), then sign in.');
      }
      return { needsCode: false };
    },
    async verify() {
      return true;
    },
    async signOut() {
      await sb.auth.signOut();
    },
    async onboard({ schoolName, teacherName }) {
      const { data, error } = await sb.rpc('onboard', { school_name: schoolName, teacher_name: teacherName });
      fail(error, 'Setting up your school');
      return data;
    },
    async me() {
      const t = await teacherRow();
      const { data: u } = await sb.auth.getUser();
      return t ? { teacher: { id: t.id, name: t.name, school_id: t.school_id }, school: t.schools, email: u?.user?.email || '' } : null;
    },
    async updateTeacher({ name }) {
      const { data: u } = await sb.auth.getUser();
      const { error } = await sb.from('teachers').update({ name }).eq('id', u.user.id);
      fail(error, 'Saving your name');
    },
    async changePassword(password) {
      const { error } = await sb.auth.updateUser({ password });
      fail(error, 'Changing the password');
    },

    async listClasses() {
      const { data, error } = await sb.from('classes').select('*').order('name').order('section');
      fail(error, 'Reading classes');
      return data;
    },
    async createClass({ name, section = '' }) {
      const { data, error } = await sb.from('classes').insert({ name: String(name).trim(), section: String(section).trim() }).select().single();
      fail(error, 'Adding the class');
      return data;
    },
    async deleteClass(id) {
      const { error } = await sb.from('classes').delete().eq('id', id);
      fail(error, 'Deleting the class');
    },
    async listStudents(classId) {
      const { data, error } = await sb.from('students').select('*').eq('class_id', classId);
      fail(error, 'Reading the class list');
      return data.sort((a, b) => a.roll.localeCompare(b.roll, 'en', { numeric: true }));
    },
    /**
     * Make the class list match these rows ({ roll, name }) without breaking past results:
     * a roll that is already there keeps its student (the name is updated), new rolls are added,
     * and rolls no longer listed are removed (refused for a student with test records).
     */
    async replaceStudents(classId, rows) {
      const cur = await this.listStudents(classId);
      const byRoll = new Map(cur.map((x) => [x.roll, x]));
      const want = new Set(rows.map((r) => r.roll));
      for (const x of cur.filter((c) => !want.has(c.roll))) await this.removeStudent(x.id, x.name);
      for (const r of rows) {
        const old = byRoll.get(r.roll);
        const more = detailsOf(r);
        if (old && (old.name !== r.name || Object.keys(more).some((k) => String(more[k] ?? '') !== String(old[k] ?? '')))) {
          const { error } = await sb.from('students').update({ name: r.name, ...more }).eq('id', old.id);
          fail(error, 'Saving the class list');
        }
      }
      const add = rows.filter((r) => !byRoll.has(r.roll)).map((r) => ({ class_id: classId, roll: r.roll, name: r.name, height_cm: null, weight_kg: null, dob: null, ...detailsOf(r) }));
      if (add.length) {
        const { error } = await sb.from('students').insert(add);
        fail(error, 'Saving the class list');
      }
      return this.listStudents(classId);
    },
    async addStudent(classId, { roll, name, ...more }) {
      const { data, error } = await sb.from('students').insert({ class_id: classId, roll: String(roll).trim(), name: String(name).trim(), ...detailsOf(more) }).select().single();
      if (error && /duplicate|unique/i.test(error.message)) throw new Error(`Roll ${roll} is already in this class.`);
      fail(error, 'Adding the student');
      return data;
    },
    /** Change a student's roll number or name. Past test records stay linked (they use the id). */
    async updateStudent(id, { roll, name, ...more }) {
      const r = String(roll).trim();
      const n = String(name).trim();
      if (!r || !n) throw new Error('Enter a roll number and a name.');
      const { data, error } = await sb.from('students').update({ roll: r, name: n, ...detailsOf(more) }).eq('id', id).select().single();
      if (error && /duplicate|unique/i.test(error.message)) throw new Error(`Roll ${r} is already in this class.`);
      fail(error, 'Saving the student');
      return data;
    },
    async removeStudent(id, name = 'This student') {
      const { count } = await sb.from('attempts').select('id', { count: 'exact', head: true }).eq('student_id', id);
      if (count) throw new Error(`${name} has test records, which are kept, so they cannot be removed.`);
      const { error } = await sb.from('students').delete().eq('id', id);
      fail(error, 'Removing the student');
    },

    async listTests() {
      const { data, error } = await sb.from('tests').select('*').order('updated_at', { ascending: false });
      fail(error, 'Reading tests');
      return data;
    },
    async getTest(id) {
      const { data, error } = await sb.from('tests').select('*').eq('id', id).maybeSingle();
      fail(error, 'Reading the test');
      return data;
    },
    async saveTest(test) {
      const fields = { ...test };
      delete fields.id;
      delete fields.code;
      delete fields.school_id;
      delete fields.teacher_id;
      delete fields.created_at;
      delete fields.updated_at;
      delete fields.published_at;
      if (test.id) {
        const cur = await this.getTest(test.id);
        if (cur?.status === 'published' && test.questions && JSON.stringify(test.questions) !== JSON.stringify(cur.questions)) {
          throw new Error('This test is published. Unpublish it before changing the questions.');
        }
        const { data, error } = await sb.from('tests').update(fields).eq('id', test.id).select().single();
        fail(error, 'Saving the test');
        return data;
      }
      const { data, error } = await sb.from('tests').insert({ ...fields, status: 'draft' }).select().single();
      fail(error, 'Creating the test');
      return data;
    },
    async deleteTest(id) {
      const { error } = await sb.from('tests').delete().eq('id', id);
      fail(error, 'Deleting the test');
    },
    async publishTest(id, preferred) {
      const t = await this.getTest(id);
      if (!t?.questions?.length) throw new Error('Add at least one question before publishing.');
      const { data, error } = await sb.rpc('publish_test', { test_id: id, preferred: preferred || null });
      fail(error, 'Publishing');
      return data;
    },
    async unpublishTest(id) {
      const { error } = await sb.from('tests').update({ status: 'draft' }).eq('id', id);
      fail(error, 'Unpublishing');
    },
    /** Every student attempt in this school: who joined, who submitted, and the seal. */
    /** Question bank: past papers this school uploaded, newest first. */
    async listBankPapers() {
      const { data, error } = await sb.from('bank_papers').select('*').order('created_at', { ascending: false });
      fail(error, 'Reading the question bank');
      return data || [];
    },
    async saveBankPaper(paper) {
      const fields = { ...paper };
      delete fields.id;
      delete fields.school_id;
      delete fields.created_at;
      const q = paper.id ? sb.from('bank_papers').update(fields).eq('id', paper.id) : sb.from('bank_papers').insert(fields);
      const { data, error } = await q.select().single();
      fail(error, 'Saving the past paper');
      return data;
    },
    async deleteBankPaper(id) {
      const { error } = await sb.from('bank_papers').delete().eq('id', id);
      fail(error, 'Deleting the past paper');
    },
    /** Every saved practice in this school, newest first. */
    async listPracticeAttempts() {
      const { data, error } = await sb.from('practice_attempts').select('id, test_id, student_id, submitted_at, data, marks').order('submitted_at', { ascending: false }).limit(500);
      fail(error, 'Reading practice');
      return data || [];
    },
    /** Only the marks column can change; the student's words never do. */
    async savePracticeMarks(id, marks) {
      const { data, error } = await sb.from('practice_attempts').update({ marks }).eq('id', id).select('id, test_id, student_id, submitted_at, data, marks').single();
      fail(error, 'Saving practice marks');
      return data;
    },
    async listAttempts() {
      const { data, error } = await sb.from('attempts').select('id, test_id, student_id, started_at, submitted_at, head_hash, receipt').order('started_at', { ascending: false });
      fail(error, 'Reading attempts');
      return (data || []).map((a) => ({ ...a, seal: a.head_hash ? a.head_hash.slice(0, 8).toUpperCase() : null }));
    },
    /** The answers a student sent: the submit event, else the last saved answers. */
    async getSubmission(attemptId) {
      const { data, error } = await sb.from('events').select('kind, data, seq').eq('attempt_id', attemptId).in('kind', ['submit', 'answers']).order('seq', { ascending: false }).limit(5);
      fail(error, 'Reading the answers');
      const ev = (data || []).find((e) => e.kind === 'submit' && e.data?.answers) || (data || []).find((e) => e.kind === 'answers');
      return ev?.data || null;
    },
    /** The events of one attempt (no answer data), for the audit trail. */
    async listEvents(attemptId) {
      const { data, error } = await sb.from('events').select('seq, kind, at:server_time, hash, prev_hash').eq('attempt_id', attemptId).order('seq');
      fail(error, 'Reading the log');
      return data || [];
    },
    async listAudio(attemptId) {
      const { data, error } = await sb.from('audio_clips').select('*').eq('attempt_id', attemptId).order('question_no').order('created_at').order('sentence_no');
      fail(error, 'Reading recordings');
      return data || [];
    },
    async audioBlob(path) {
      const { data, error } = await sb.storage.from('audio').download(path);
      if (error) return null;
      return data;
    },
    /** Deletes this school's recordings that are past their 30 days (the log keeps their hashes). */
    async cleanupAudio() {
      const { data } = await sb.from('audio_clips').select('path').lt('delete_after', new Date().toISOString()).limit(500);
      const paths = [...new Set((data || []).map((r) => r.path))];
      if (!paths.length) return 0;
      await sb.storage.from('audio').remove(paths);
      return paths.length;
    },
    /** Students asking to continue an unfinished test on another device. */
    async listRejoinRequests() {
      const { data, error } = await sb.from('rejoin_requests').select('id, attempt_id, created_at').eq('status', 'pending').order('created_at');
      if (error) return [];
      return data || [];
    },
    async decideRejoin(id, allow) {
      const { error } = await sb.rpc('decide_rejoin', { request_id: id, allow });
      fail(error, allow ? 'Allowing' : 'Refusing');
    },
    async verifyReceipt(receipt) {
      const { data, error } = await sb.rpc('verify_receipt', { receipt });
      if (error) return null;
      return data;
    },
    async listMarks(attemptIds) {
      if (!attemptIds.length) return [];
      const { data, error } = await sb.from('marks').select('*').in('attempt_id', attemptIds);
      fail(error, 'Reading marks');
      return data || [];
    },
    async saveAiMarks(attemptId, suggestions) {
      const existing = await this.listMarks([attemptId]);
      const rows = mergeAi(existing, attemptId, suggestions).map(({ updated_at, ...r }) => r); // eslint-disable-line no-unused-vars
      const { data, error } = await sb.from('marks').upsert(rows, { onConflict: 'attempt_id,question_no' }).select();
      fail(error, 'Saving the suggested marks');
      return data;
    },
    async setMark(attemptId, questionNo, patch, max) {
      const [row] = (await this.listMarks([attemptId])).filter((m) => m.question_no === questionNo);
      const base = row || { attempt_id: attemptId, question_no: questionNo, ai_marks: null, ai_detail: null, teacher_marks: null, comment: '', status: 'suggested' };
      const next = teacherSet(base, patch, max);
      const { id, updated_at, ...fields } = next; // eslint-disable-line no-unused-vars
      const { data, error } = await sb.from('marks').upsert(fields, { onConflict: 'attempt_id,question_no' }).select().single();
      fail(error, 'Saving the mark');
      return data;
    },
    async approveAllMarks(attemptId) {
      const rows = await this.listMarks([attemptId]);
      const next = approveAll(rows);
      for (let i = 0; i < rows.length; i++) {
        if (next[i].status === rows[i].status) continue;
        const { error } = await sb.from('marks').update({ teacher_marks: next[i].teacher_marks, status: next[i].status }).eq('id', rows[i].id);
        fail(error, 'Approving marks');
      }
      return this.listMarks([attemptId]);
    },
    async listMarkChanges(markIds) {
      if (!markIds.length) return [];
      const { data, error } = await sb.from('mark_changes').select('*').in('mark_id', markIds).order('at');
      fail(error, 'Reading mark history');
      return data || [];
    },
    async publishResults(testId, on = true) {
      const { error } = await sb.from('tests').update({ results_published_at: on ? new Date().toISOString() : null }).eq('id', testId);
      fail(error, 'Publishing results');
    },
    async findTestByCode() {
      throw new Error('Students join through the test-code functions added in block 2.');
    },
    async reset() {},
  };
}
