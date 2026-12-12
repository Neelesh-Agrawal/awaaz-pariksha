// Small helpers shared by the teacher pages.
import { navigate } from '../lib/nav.js';

export const className = (c) => (c ? `${c.name}${c.section ? ` ${c.section}` : ''}` : 'No class');
export const go = (path) => navigate(`/teacher${path === '/' ? '' : path}`);
export const when = (iso) => (iso ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—');
export const spacedCode = (c) => (c ? c.replace(/(\d{3})(\d{3})/, '$1 $2') : '—');
export const BOARDS = ['CBSE', 'ICSE', 'State board', 'NIOS', 'Other'];
