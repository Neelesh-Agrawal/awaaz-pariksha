// Small helpers shared by the teacher pages.
import { navigate } from '../lib/nav.js';

export const className = (c) => (c ? `${c.name}${c.section ? ` ${c.section}` : ''}` : 'No class');
export const go = (path) => navigate(`/teacher${path === '/' ? '' : path}`);
export const when = (iso) => (iso ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—');
export const spacedCode = (c) => (c ? c.replace(/(\d{3})(\d{3})/, '$1 $2') : '—');
export const BOARDS = ['CBSE', 'ICSE', 'State board', 'NIOS', 'Other'];

const ROMAN = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10, xi: 11, xii: 12 };
/** The grade a class belongs to: "Class 6", "6", "VI" and "Std 6" are all "Class 6". */
export function gradeOf(name = '') {
  const n = String(name).trim();
  const d = n.match(/\d+/);
  if (d) return { key: `Class ${Number(d[0])}`, num: Number(d[0]) };
  const r = n.toLowerCase().match(/\b[ivx]{1,4}\b/g)?.find((w) => ROMAN[w]);
  if (r) return { key: `Class ${ROMAN[r]}`, num: ROMAN[r] };
  return { key: n || 'Other', num: 1000 };
}
/** "6B", "6 B", "Class 6-B", "VI B" typed in the class box → { name: "Class 6", section: "B" }. */
export function splitClass(name, section = '') {
  const n = String(name).trim();
  const sec = String(section).trim();
  if (sec) return { name: /^\d+$/.test(n) ? `Class ${n}` : n, section: sec.toUpperCase() };
  const m = n.match(/^(?:class|std\.?|standard|grade)?\s*(\d{1,2}|[ivx]{1,4})\s*[-\s]?\s*([a-z])$/i);
  if (m) {
    const num = /\d/.test(m[1]) ? Number(m[1]) : ROMAN[m[1].toLowerCase()];
    if (num) return { name: `Class ${num}`, section: m[2].toUpperCase() };
  }
  if (/^\d{1,2}$/.test(n)) return { name: `Class ${n}`, section: '' };
  return { name: n, section: '' };
}

// ── Work types: a paper is a test, homework, an assessment or a practice paper ──
export const KINDS = [
  { key: 'test', label: 'Test', plural: 'Tests' },
  { key: 'homework', label: 'Homework', plural: 'Homework' },
  { key: 'assessment', label: 'Assessment', plural: 'Assessments' },
  { key: 'practice', label: 'Practice', plural: 'Practice' },
];
export const kindOf = (t) => (KINDS.some((k) => k.key === t?.kind) ? t.kind : 'test');
export const kindLabel = (t) => KINDS.find((k) => k.key === kindOf(t)).label;
/** A paper shows in a tab: its own type, and Practice also holds any paper opened for practice. */
export const inKind = (t, tab) => tab === 'all' || (tab === 'practice' ? kindOf(t) === 'practice' || !!t.practice : kindOf(t) === tab);
/** "Due 24 Dec" / "Due today" / "Overdue by 2 days" for homework and assessments. */
export function dueText(due, now = new Date()) {
  const k = String(due || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!k) return '';
  const d = new Date(Number(k[1]), Number(k[2]) - 1, Number(k[3]));
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((d - today) / 864e5);
  if (days === 0) return 'Due today';
  if (days === 1) return 'Due tomorrow';
  if (days < 0) return `Overdue by ${-days} ${days === -1 ? 'day' : 'days'}`;
  return `Due ${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`;
}
/** Subjects used by these papers, sorted, without blanks or case duplicates. */
export const subjectsOf = (tests) => [...new Map(tests.map((t) => String(t.subject || '').trim()).filter(Boolean).map((s) => [s.toLowerCase(), s])).values()].sort((a, b) => a.localeCompare(b));
