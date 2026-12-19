import { describe, it, expect } from 'vitest';
import { bankItems } from './pages/BankPage.jsx';

describe('question bank', () => {
  const classes = [{ id: 'c8', name: 'Class 8', section: 'B' }];
  const q = (text, extra = {}) => ({ type: 'text', text, marks: 2, rubric: [], ...extra });
  it('lists a question once, with every paper it is in, keeping the copy that has a marking guide', () => {
    const tests = [
      { id: 't1', title: 'Unit test', class_id: 'c8', subject: 'Science', kind: 'test', questions: [q('What is photosynthesis?')] },
      { id: 't2', title: 'Homework 3', class_id: 'c8', subject: 'Science', kind: 'homework', questions: [q('What is  photosynthesis ?', { rubric: [{ point: 'Plants make food', marks: 2 }] })] },
    ];
    const bank = [{ id: 'b1', title: 'Board paper', year: 2024, grade: 'X', subject: 'Science', questions: [q('Why is the sky blue?')] }];
    const items = bankItems(tests, bank, classes);
    expect(items).toHaveLength(2);
    const p = items.find((x) => /photosynthesis/.test(x.q.text));
    expect(p.sources.map((s) => s.label)).toEqual(['Test', 'Homework']);
    expect(p.q.rubric).toHaveLength(1);
    expect(p.grade).toBe('Class 8');
    const sky = items.find((x) => /sky/.test(x.q.text));
    expect(sky.sources[0]).toMatchObject({ kind: 'pyq', year: 2024, label: 'Past paper 2024' });
    expect(sky.grade).toBe('Class 10');
  });
});
