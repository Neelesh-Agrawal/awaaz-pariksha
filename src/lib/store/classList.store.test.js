import { describe, it, expect } from 'vitest';
import { createLocalStore } from './local.js';

const memory = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};

describe('class list edits keep past results linked', () => {
  it('merges by roll, adds and removes one student, and refuses to remove a student with test records', async () => {
    const mem = memory();
    const st = createLocalStore(mem);
    await st.signIn('t@x');
    await st.onboard({ schoolName: 'S', teacherName: 'T' });
    const c = await st.createClass({ name: 'Class 8', section: 'B' });
    await st.replaceStudents(c.id, [{ roll: '11', name: 'Aarav' }, { roll: '12', name: 'Kavya' }]);
    const before = await st.listStudents(c.id);
    await st.replaceStudents(c.id, [{ roll: '11', name: 'Aarav Mehta' }, { roll: '13', name: 'Imran' }]);
    const after = await st.listStudents(c.id);
    expect(after.map((x) => x.roll)).toEqual(['11', '13']);
    expect(after[0].id).toBe(before[0].id); // same student, new name
    expect(after[0].name).toBe('Aarav Mehta');
    const added = await st.addStudent(c.id, { roll: '14', name: 'Riya' });
    await expect(st.addStudent(c.id, { roll: '14', name: 'Someone' })).rejects.toThrow(/already/);
    mem.setItem('awaazPariksha.localAttempts.v1', JSON.stringify({ a1: { id: 'a1', student_id: added.id, events: [] } }));
    await expect(st.removeStudent(added.id, 'Riya')).rejects.toThrow(/test records/);
    await st.removeStudent(after[1].id, 'Imran');
    expect((await st.listStudents(c.id)).map((x) => x.roll)).toEqual(['11', '14']);
  });
});
