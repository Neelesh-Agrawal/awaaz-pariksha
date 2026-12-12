// Online store on Supabase. Used when VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are set.
// Same methods as the one-device store (local.js). Database rules live in supabase/schema.sql.

const fail = (error, what) => {
  if (error) throw new Error(`${what}: ${error.message || error}`);
};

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
      return t ? { teacher: { id: t.id, name: t.name, school_id: t.school_id }, school: t.schools } : null;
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
    async replaceStudents(classId, rows) {
      const del = await sb.from('students').delete().eq('class_id', classId);
      fail(del.error, 'Replacing the class list');
      if (!rows.length) return [];
      const { data, error } = await sb.from('students').insert(rows.map((r) => ({ class_id: classId, roll: r.roll, name: r.name }))).select();
      fail(error, 'Saving the class list');
      return data;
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
    async listAttempts() {
      const { data, error } = await sb.from('attempts').select('id, test_id, student_id, started_at, submitted_at, head_hash').order('started_at', { ascending: false });
      fail(error, 'Reading attempts');
      return (data || []).map((a) => ({ ...a, seal: a.head_hash ? a.head_hash.slice(0, 8).toUpperCase() : null }));
    },
    async findTestByCode() {
      throw new Error('Students join through the test-code functions added in block 2.');
    },
    async reset() {},
  };
}
