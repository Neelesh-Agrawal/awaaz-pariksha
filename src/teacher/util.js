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
