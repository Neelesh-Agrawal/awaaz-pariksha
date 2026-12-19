// The teacher dashboard's frame: a sidebar (school, sections, account; folds to icons), a top bar
// (where you are, search, voice), a search palette (Ctrl+K), a help panel, and the Overview page.
// Everything is a link or a button first; voice and shortcuts sit on top, never instead.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { navigate } from '../lib/nav.js';
import { BrandMark } from '../ui/Shell.jsx';
import { KINDS, kindOf, kindLabel, dueText } from './util.js';
import './frame.css';

const P = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' };
const ICONS = {
  home: <path {...P} d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z" />,
  classes: <><circle {...P} cx="9" cy="8" r="3.2" /><path {...P} d="M3.5 19c.6-3 2.8-4.6 5.5-4.6s4.9 1.6 5.5 4.6" /><path {...P} d="M15.5 5.2a3 3 0 0 1 0 5.6M17.5 14.6c1.6.6 2.7 2 3 4.4" /></>,
  tests: <><path {...P} d="M6 3.5h8l4 4V20a.5.5 0 0 1-.5.5h-11A.5.5 0 0 1 6 20z" /><path {...P} d="M13.5 3.5V8h4.5M9 12.5h6M9 16h4" /></>,
  results: <><path {...P} d="M4 20h16" /><rect {...P} x="5.5" y="11" width="3" height="6" rx=".8" /><rect {...P} x="10.5" y="7" width="3" height="10" rx=".8" /><rect {...P} x="15.5" y="4" width="3" height="13" rx=".8" /></>,
  analytics: <><path {...P} d="M4 18l5-6 4 3 7-9" /><path {...P} d="M15 6h5v5" /></>,
  plus: <path {...P} d="M12 5v14M5 12h14" />,
  search: <><circle {...P} cx="11" cy="11" r="6.5" /><path {...P} d="M20 20l-4.2-4.2" /></>,
  help: <><circle {...P} cx="12" cy="12" r="8.5" /><path {...P} d="M9.6 9.4a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.7M12 17h.01" /></>,
  user: <><circle {...P} cx="12" cy="8.5" r="3.5" /><path {...P} d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5" /></>,
  student: <><path {...P} d="M3 9l9-4.5L21 9l-9 4.5z" /><path {...P} d="M7 11v4.5c1.5 1.4 3 2 5 2s3.5-.6 5-2V11M21 9v5" /></>,
  globe: <><circle {...P} cx="12" cy="12" r="8.5" /><path {...P} d="M3.5 12h17M12 3.5c2.4 2.6 3.6 5.4 3.6 8.5s-1.2 5.9-3.6 8.5c-2.4-2.6-3.6-5.4-3.6-8.5S9.6 6.1 12 3.5z" /></>,
  out: <><path {...P} d="M10 4H5.5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1H10" /><path {...P} d="M15 8l4 4-4 4M19 12H9" /></>,
  menu: <path {...P} d="M4 7h16M4 12h16M4 17h16" />,
  close: <path {...P} d="M6 6l12 12M18 6L6 18" />,
  arrow: <path {...P} d="M5 12h14M13 6l6 6-6 6" />,
  check: <path {...P} d="M5 12.5l4.5 4.5L19 7.5" />,
  alert: <><path {...P} d="M12 4l9 16H3z" /><path {...P} d="M12 10v4M12 17h.01" /></>,
  bank: <><path {...P} d="M4 6.5C4 5.1 5.1 4 6.5 4H11v15H6.5A2.5 2.5 0 0 1 4 16.5z" /><path {...P} d="M20 6.5C20 5.1 18.9 4 17.5 4H13v15h4.5a2.5 2.5 0 0 0 2.5-2.5z" /><path {...P} d="M7 8h1.5M7 11h1.5M15.5 8H17M15.5 11H17" /></>,
  clock: <><circle {...P} cx="12" cy="12" r="8.5" /><path {...P} d="M12 7.5V12l3 2" /></>,
  mic: <><rect {...P} x="9" y="3.5" width="6" height="11" rx="3" /><path {...P} d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5" /></>,
  seal: <><path {...P} d="M12 3l7 3v5.5c0 4.2-3 7.5-7 9.5-4-2-7-5.3-7-9.5V6z" /><path {...P} d="M9 12l2 2 4-4" /></>,
  edit: <><path {...P} d="M4 20h4L19 9l-4-4L4 16z" /><path {...P} d="M13.5 6.5l4 4" /></>,
  chevron: <path {...P} d="M9 6l6 6-6 6" />,
  panel: <><rect {...P} x="3.5" y="4.5" width="17" height="15" rx="2.5" /><path {...P} d="M9 4.5v15" /></>,
  spark: <path {...P} d="M12 3.5l1.8 5 5 1.8-5 1.8-1.8 5-1.8-5-5-1.8 5-1.8zM18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" />,
};
export function Icon({ name, size = 20 }) {
  return <svg className="tf-ico" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">{ICONS[name]}</svg>;
}

const className = (c) => (c ? `${c.name}${c.section ? ` ${c.section}` : ''}` : 'No class');
const initials = (name = '') => name.split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase() || '·';

export const NAV = [
  { id: 'overview', label: 'Overview', href: '/teacher', icon: 'home' },
  { id: 'classes', label: 'Classes', href: '/teacher/classes', icon: 'classes' },
  { id: 'tests', label: 'Tests', href: '/teacher/tests', icon: 'tests' },
  { id: 'results', label: 'Results', href: '/teacher/results', icon: 'results' },
  { id: 'analytics', label: 'Analytics', href: '/teacher/analytics', icon: 'analytics' },
  { id: 'bank', label: 'Question bank', href: '/teacher/bank', icon: 'bank' },
];

/** Where the teacher is, as a trail of links: Tests › Photosynthesis. */
export function crumbsFor(route, data) {
  const t = (id) => data.tests.find((x) => x.id === id);
  const c = (id) => data.classes.find((x) => x.id === id);
  let m;
  if (route === '/' || route === '') return [{ label: 'Overview' }];
  if (route === '/classes') return [{ label: 'Classes' }];
  if ((m = route.match(/^\/class\/([\w-]+)/))) return [{ label: 'Classes', href: '/teacher/classes' }, { label: className(c(m[1])) }];
  if (route === '/tests') return [{ label: 'Tests' }];
  if (route === '/new') return [{ label: 'Tests', href: '/teacher/tests' }, { label: 'New test' }];
  if ((m = route.match(/^\/test\/([\w-]+)/))) return [{ label: 'Tests', href: '/teacher/tests' }, { label: t(m[1])?.title || 'Test' }];
  if ((m = route.match(/^\/results\/([\w-]+)\/([\w-]+)/))) {
    return [{ label: 'Results', href: '/teacher/results' }, { label: t(m[1])?.title || 'Test', href: `/teacher/results/${m[1]}` }, { label: 'Marking' }];
  }
  if ((m = route.match(/^\/results\/([\w-]+)/))) return [{ label: 'Results', href: '/teacher/results' }, { label: t(m[1])?.title || 'Test' }];
  if ((m = route.match(/^\/practice\/([\w-]+)/))) return [{ label: 'Results', href: '/teacher/results' }, { label: `Practice: ${t(m[1])?.title || 'paper'}` }];
  if (route === '/results') return [{ label: 'Results' }];
  if (route === '/analytics') return [{ label: 'Analytics' }];
  if (route === '/bank') return [{ label: 'Question bank' }];
  if (route === '/profile') return [{ label: 'Profile and settings' }];
  return [{ label: 'Overview', href: '/teacher' }];
}

/** Things that need the teacher, most urgent first. Shared by the sidebar badge and Overview. */
export function todoList(data, settled) {
  const out = [];
  const { tests, attempts, marks, classes, counts } = data;
  for (const t of tests) {
    const subs = attempts.filter((a) => a.test_id === t.id && a.submitted_at);
    const qn = (t.questions || []).length;
    const rows = (aid) => marks.filter((m) => m.attempt_id === aid);
    const unmarked = subs.filter((a) => !rows(a.id).length).length;
    const toCheck = subs.filter((a) => rows(a.id).length && !settled(rows(a.id), qn)).length;
    const sub = `${kindLabel(t)} · ${t.title || 'Untitled'}`;
    if (unmarked) out.push({ key: `u-${t.id}`, tone: 'warn', icon: 'spark', title: `${unmarked} ${unmarked === 1 ? 'answer sheet' : 'answer sheets'} not marked`, sub, cat: 'mark', kind: kindOf(t), href: `/teacher/results/${t.id}`, cta: 'Mark' });
    if (toCheck) out.push({ key: `c-${t.id}`, tone: 'warn', icon: 'check', title: `${toCheck} suggested ${toCheck === 1 ? 'mark sheet' : 'mark sheets'} to check`, sub, cat: 'mark', kind: kindOf(t), href: `/teacher/results/${t.id}`, cta: 'Review' });
    if (subs.length && !unmarked && !toCheck && !t.results_published_at) out.push({ key: `p-${t.id}`, tone: 'good', icon: 'seal', title: 'All marks approved: ready to publish', sub, cat: 'publish', kind: kindOf(t), href: `/teacher/results/${t.id}`, cta: 'Publish' });
    if (t.status === 'published' && ['homework', 'assessment'].includes(kindOf(t)) && t.due_at) {
      const left = Math.round((new Date(`${t.due_at}T00:00`) - new Date(new Date().toDateString())) / 864e5);
      const size = counts[t.class_id] || 0;
      if (left >= 0 && left <= 2 && subs.length < size) out.push({ key: `w-${t.id}`, tone: 'warn', icon: 'clock', title: `${dueText(t.due_at)}: ${size - subs.length} of ${size} not handed in`, sub, cat: 'due', kind: kindOf(t), href: `/teacher/results/${t.id}`, cta: 'Open' });
    }
    if (t.status !== 'published') out.push({ key: `d-${t.id}`, tone: '', icon: 'tests', title: 'Draft not published yet', sub, cat: 'draft', kind: kindOf(t), href: `/teacher/test/${t.id}`, cta: 'Open' });
  }
  for (const c of classes) {
    if (!(counts[c.id] > 0)) out.push({ key: `s-${c.id}`, tone: '', icon: 'classes', title: 'Class has no students yet', sub: className(c), cat: 'class', href: `/teacher/class/${c.id}`, cta: 'Add students' });
  }
  for (const r of data.rejoins || []) out.unshift({ key: `r-${r.id}`, tone: 'bad', icon: 'alert', title: 'A student asks to continue on another device', sub: 'Allow or refuse at the top of the page', cat: 'request', href: null });
  return out;
}

// ───────────────────────────── frame ─────────────────────────────

export function TeacherFrame({ me, demo, tab, route, data, todoCount, voice, onMic, onSignOut, onLeaveDemo, footer, children }) {
  const [menu, setMenu] = useState(false);
  const [palette, setPalette] = useState(false);
  const [help, setHelp] = useState(false);
  // Folded sidebar (icons only) is remembered in this browser.
  const [slim, setSlim] = useState(() => { try { return localStorage.getItem('awaazPariksha.sideSlim') === '1'; } catch { return false; } });
  const toggleSlim = () => setSlim((v) => { try { localStorage.setItem('awaazPariksha.sideSlim', v ? '0' : '1'); } catch { /* ignore */ } return !v; });
  const crumbs = crumbsFor(route, data);
  useEffect(() => setMenu(false), [route]);
  // The phone menu: focus moves into it, Escape closes it.
  useEffect(() => {
    if (!menu) return undefined;
    document.querySelector('.tf-side a[aria-current="page"], .tf-side a')?.focus();
    const onKey = (e) => { if (e.key === 'Escape') setMenu(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menu]);
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        setPalette((p) => !p);
      } else if (e.key === '/' && !/input|textarea|select/i.test(document.activeElement?.tagName || '') && !document.activeElement?.isContentEditable) {
        e.preventDefault();
        setPalette(true);
      } else if (e.key === '?' && e.shiftKey && !/input|textarea|select/i.test(document.activeElement?.tagName || '')) {
        setHelp(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const counts = {
    classes: data.loaded ? data.classes.length : null,
    tests: data.loaded ? data.tests.length : null,
    results: todoCount || null,
  };
  const school = me.school?.name || 'Your school';
  return (
    <div className={`tf${menu ? ' is-menu' : ''}${slim ? ' is-slim' : ''}`}>
      <a className="tf-skip" href="#tf-main">Skip to content</a>
      <aside className="tf-side" aria-label="Dashboard">
        <div className="tf-side-top">
          <a className="tf-brand" href="/teacher" aria-label="Awaaz Pariksha, teacher overview">
            <BrandMark size={30} />
            <span className="tf-label">Awaaz Pariksha</span>
          </a>
          <button type="button" className="tf-iconbtn tf-only-d tf-fold" aria-label={slim ? 'Expand the sidebar' : 'Collapse the sidebar to icons'} aria-expanded={!slim} title={slim ? 'Expand' : 'Collapse'} onClick={toggleSlim}><Icon name="panel" /></button>
          <button type="button" className="tf-iconbtn tf-only-m" aria-label="Close menu" onClick={() => setMenu(false)}><Icon name="close" /></button>
        </div>
        <div className="tf-side-scroll">
        <div className="tf-org" title={school}>
          <span className="tf-org-badge" aria-hidden="true">{initials(school)}</span>
          <span className="tf-org-text tf-label">
            <strong>{school}</strong>
            <small>{demo ? 'Demo workspace' : 'School workspace'} · Teacher</small>
          </span>
        </div>
        <nav className="tf-nav" aria-label="Sections">
          <ul>
            {NAV.map((n) => (
              <li key={n.id}>
                <a href={n.href} aria-current={tab === n.id ? 'page' : undefined} title={slim ? n.label : undefined}>
                  <Icon name={n.icon} />
                  <span className="tf-label">{n.label}</span>
                  {counts[n.id] != null && <span className={`tf-count${n.id === 'results' ? ' is-due' : ''}`} aria-label={n.id === 'results' ? `${counts[n.id]} to do` : `${counts[n.id]}`}>{counts[n.id]}</span>}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="tf-side-sec">
          <p className="tf-side-k tf-label">Other apps</p>
          <ul className="tf-nav tf-nav-sm">
            <li><a href="/student" title={slim ? 'Student app' : undefined}><Icon name="student" /><span className="tf-label">Student app</span></a></li>
            <li><a href="/" title={slim ? 'Website' : undefined}><Icon name="globe" /><span className="tf-label">Website</span></a></li>
          </ul>
        </div>
        </div>
        <ul className="tf-nav tf-nav-sm tf-side-help">
          <li><button type="button" onClick={() => setHelp(true)} title={slim ? 'Help and shortcuts' : undefined}><Icon name="help" /><span className="tf-label">Help and shortcuts</span></button></li>
        </ul>
        <div className="tf-me">
          <a className="tf-me-link" href="/teacher/profile" aria-current={route === '/profile' ? 'page' : undefined}>
            <span className="tf-avatar" aria-hidden="true">{initials(me.teacher.name)}</span>
            <span className="tf-me-text tf-label"><strong>{me.teacher.name}</strong><small>Profile and settings</small></span>
          </a>
          <button type="button" className="tf-iconbtn" onClick={demo ? onLeaveDemo : onSignOut} aria-label={demo ? 'Leave the demo' : 'Sign out'} title={demo ? 'Leave the demo' : 'Sign out'}><Icon name="out" /></button>
        </div>
      </aside>
      <button type="button" className="tf-scrim" aria-label="Close menu" tabIndex={-1} onClick={() => setMenu(false)} />

      <div className="tf-body">
        {demo && (
          <div className="tf-demo" role="note">
            <span className="tf-demo-dot" aria-hidden="true" />
            <span><strong>Demo workspace.</strong> A sample school saved in this browser only. Students can join test <strong>427 913</strong> in this browser.</span>
            <button type="button" onClick={onLeaveDemo}>Leave the demo</button>
          </div>
        )}
        <header className="tf-top">
          <button type="button" className="tf-iconbtn tf-only-m" aria-label="Open menu" aria-expanded={menu} onClick={() => setMenu(true)}><Icon name="menu" /></button>
          <nav className="tf-crumbs" aria-label="You are here">
            <ol>
              {crumbs.map((c, i) => (
                <li key={i}>{c.href ? <a href={c.href}>{c.label}</a> : <span aria-current={i === crumbs.length - 1 ? 'page' : undefined}>{c.label}</span>}</li>
              ))}
            </ol>
          </nav>
          <div className="tf-top-r">
            <button type="button" className="tf-search" onClick={() => setPalette(true)} aria-label="Search classes, tests and pages (Ctrl K)">
              <Icon name="search" size={18} /><span>Search classes, tests…</span><kbd>Ctrl K</kbd>
            </button>
            <button type="button" className={`tf-voice is-${voice}`} onClick={() => onMic()} aria-pressed={voice !== 'off'} title="Voice commands (Alt+V), or say “Awaaz”">
              <span className="tf-voice-dot"><Icon name="mic" size={16} /></span>
              <span className="tf-voice-label">{voice === 'listening' ? 'Listening' : voice === 'speaking' ? 'Speaking' : voice === 'busy' ? 'Working' : 'Voice'}</span>
            </button>
          </div>
        </header>
        <main className="tf-main" id="tf-main" tabIndex={-1}>{children}</main>
        {footer}
      </div>
      {palette && <Palette data={data} onClose={() => setPalette(false)} onHelp={() => { setPalette(false); setHelp(true); }} />}
      {help && <Help onClose={() => setHelp(false)} />}
    </div>
  );
}

/** Keep focus inside a dialog; Escape closes it; focus returns where it was. */
function useDialog(ref, onClose) {
  useEffect(() => {
    const back = document.activeElement;
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); }
      if (e.key === 'Tab' && ref.current) {
        const els = [...ref.current.querySelectorAll('button, input, select, textarea, a[href]')].filter((x) => !x.disabled);
        if (!els.length) return;
        if (e.shiftKey && document.activeElement === els[0]) { e.preventDefault(); els[els.length - 1].focus(); } else if (!e.shiftKey && document.activeElement === els[els.length - 1]) { e.preventDefault(); els[0].focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      back?.focus?.();
    };
  }, [ref, onClose]);
}

/** A small pop-up form: title, body, focus kept inside, Escape or the scrim closes it. */
export function Modal({ title, onClose, children, width = 480 }) {
  const box = useRef(null);
  useDialog(box, onClose);
  useEffect(() => { box.current?.querySelector('input, select, textarea, button:not(.tf-iconbtn)')?.focus(); }, []);
  return (
    <div className="tf-modal" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="tf-dlg" role="dialog" aria-modal="true" aria-labelledby="tf-dlg-h" ref={box} style={{ width: `min(${width}px, 100%)` }}>
        <div className="tf-dlg-head">
          <h2 id="tf-dlg-h">{title}</h2>
          <button type="button" className="tf-iconbtn" aria-label="Close" onClick={onClose}><Icon name="close" /></button>
        </div>
        <div className="tf-dlg-body">{children}</div>
      </div>
    </div>
  );
}

function Palette({ data, onClose, onHelp }) {
  const [q, setQ] = useState('');
  const [at, setAt] = useState(0);
  const box = useRef(null);
  useDialog(box, onClose);
  const items = useMemo(() => {
    const list = [
      ...NAV.map((n) => ({ group: 'Go to', label: n.label, href: n.href, icon: n.icon })),
      { group: 'Actions', label: 'New test', href: '/teacher/new', icon: 'plus' },
      { group: 'Actions', label: 'Add a class', href: '/teacher/classes#add', icon: 'classes' },
      { group: 'Actions', label: 'Profile and settings', href: '/teacher/profile', icon: 'user' },
      { group: 'Actions', label: 'Help and voice commands', run: onHelp, icon: 'help' },
      ...data.classes.map((c) => ({ group: 'Classes', label: className(c), sub: `${data.counts[c.id] ?? 0} students`, href: `/teacher/class/${c.id}`, icon: 'classes' })),
      ...data.tests.map((t) => ({ group: 'Tests', label: t.title || 'Untitled test', sub: t.status === 'published' ? `Published · code ${String(t.code || '').replace(/(\d{3})(\d{3})/, '$1 $2')}` : 'Draft', href: `/teacher/test/${t.id}`, icon: 'tests' })),
      ...data.tests.filter((t) => t.status === 'published').map((t) => ({ group: 'Results', label: `Results: ${t.title}`, href: `/teacher/results/${t.id}`, icon: 'results' })),
    ];
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return words.length ? list.filter((it) => words.every((w) => `${it.label} ${it.sub || ''} ${it.group}`.toLowerCase().includes(w))) : list;
  }, [q, data, onHelp]);
  useEffect(() => setAt(0), [q]);
  const pick = (it) => {
    onClose();
    if (it.run) it.run();
    else navigate(it.href);
  };
  let lastGroup = '';
  return (
    <div className="tf-modal" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="tf-palette" role="dialog" aria-modal="true" aria-label="Search" ref={box}>
        <div className="tf-pal-in">
          <Icon name="search" />
          <input
            autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search classes, tests and pages"
            role="combobox" aria-expanded="true" aria-controls="tf-pal-list" aria-activedescendant={items[at] ? `tf-pal-${at}` : undefined}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setAt((a) => Math.min(items.length - 1, a + 1)); }
              if (e.key === 'ArrowUp') { e.preventDefault(); setAt((a) => Math.max(0, a - 1)); }
              if (e.key === 'Enter' && items[at]) { e.preventDefault(); pick(items[at]); }
            }}
          />
          <kbd>Esc</kbd>
        </div>
        <ul className="tf-pal-list" id="tf-pal-list" role="listbox" aria-label="Results">
          {!items.length && <li className="tf-pal-none">Nothing matches “{q}”.</li>}
          {items.map((it, i) => {
            const head = it.group !== lastGroup ? it.group : null;
            lastGroup = it.group;
            return (
              <React.Fragment key={`${it.group}-${it.label}-${i}`}>
                {head && <li className="tf-pal-group" role="presentation">{head}</li>}
                <li id={`tf-pal-${i}`} role="option" aria-selected={i === at} className={i === at ? 'is-on' : ''} onMouseEnter={() => setAt(i)} onMouseDown={(e) => { e.preventDefault(); pick(it); }}>
                  <Icon name={it.icon} size={18} />
                  <span className="tf-pal-label">{it.label}</span>
                  {it.sub && <span className="tf-pal-sub">{it.sub}</span>}
                </li>
              </React.Fragment>
            );
          })}
        </ul>
        <p className="tf-pal-foot"><kbd>↑</kbd><kbd>↓</kbd> to move · <kbd>Enter</kbd> to open · <kbd>Esc</kbd> to close</p>
      </div>
    </div>
  );
}

function Help({ onClose }) {
  const box = useRef(null);
  useDialog(box, onClose);
  // The same phrases the rules in lib/voiceNav.js understand (TEACHER_VOICE_HELP), grouped.
  const groups = [
    ['Move around', ['open classes', 'open tests', 'results', 'analytics', 'open class 8 B', 'open the photosynthesis test', 'sign out']],
    ['Classes and tests', ['create class 8 B', 'new test for class 8 B', 'add roll 1 Neelesh', 'publish this test', 'add a question', 'question 2 is worth 4 marks']],
    ['Marking', ['suggest marks', 'read question 2', 'play question 2', 'give question 2 three marks', 'accept question 1', 'approve all', 'next student', 'publish results']],
    ['Ask', ['how did the class do', 'help', 'stop']],
  ];
  return (
    <div className="tf-modal" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="tf-help" role="dialog" aria-modal="true" aria-labelledby="tf-help-h" ref={box}>
        <div className="tf-help-head">
          <h2 id="tf-help-h">Help</h2>
          <button type="button" className="tf-iconbtn" aria-label="Close help" autoFocus onClick={onClose}><Icon name="close" /></button>
        </div>
        <div className="tf-help-grid">
          <section>
            <h3>Keyboard</h3>
            <dl className="tf-keys">
              <div><dt><kbd>Ctrl</kbd> <kbd>K</kbd> or <kbd>/</kbd></dt><dd>Search classes, tests and pages</dd></div>
              <div><dt><kbd>Alt</kbd> <kbd>V</kbd></dt><dd>Start or stop voice commands</dd></div>
              <div><dt><kbd>?</kbd></dt><dd>Open this help</dd></div>
              <div><dt><kbd>Tab</kbd></dt><dd>Move through every control; all of it works without a mouse</dd></div>
            </dl>
            <h3>How a test runs</h3>
            <ol className="tf-steps">
              <li><strong>Classes:</strong> add a class and its students (paste, CSV, TXT or PDF).</li>
              <li><strong>Tests:</strong> draft a paper with AI, upload one, or type it. Check every question.</li>
              <li><strong>Publish:</strong> students join with the 6-digit code and their name.</li>
              <li><strong>Results:</strong> the AI suggests marks with quotes; you accept or change each one.</li>
              <li><strong>Publish results:</strong> students hear their marks in My results.</li>
            </ol>
          </section>
          <section>
            <h3>Voice commands</h3>
            <p className="tf-muted">Say “Awaaz” at any time, or press Voice. Plain words work too.</p>
            {groups.map(([h, list]) => (
              <div key={h} className="tf-say-group">
                <p className="tf-say-h">{h}</p>
                <ul className="tf-say">{list.map((g) => <li key={g}>“{g}”</li>)}</ul>
              </div>
            ))}
          </section>
        </div>
      </div>
    </div>
  );
}

// ───────────────────────────── Overview ─────────────────────────────

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};
const ago = (iso) => {
  if (!iso) return '';
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};

export function Overview({ me, data, todo, settled }) {
  const { classes, tests, attempts, counts, students, marks, loaded } = data;
  if (!loaded) return <OverviewSkeleton />;
  const first = me.teacher.name.split(/\s+/)[0];
  const totalStudents = Object.values(counts).reduce((a, b) => a + (b || 0), 0);
  const live = tests.filter((t) => t.status === 'published');
  const subs = attempts.filter((a) => a.submitted_at);
  const writing = attempts.filter((a) => !a.submitted_at);
  const toMark = todo.filter((x) => x.key[0] === 'u' || x.key[0] === 'c').length;
  const nameOf = (a) => {
    const t = tests.find((x) => x.id === a.test_id);
    return (students[t?.class_id] || []).find((s) => s.id === a.student_id)?.name || 'A student';
  };
  const steps = [
    { done: classes.length > 0, label: 'Add a class', href: '/teacher/classes' },
    { done: totalStudents > 0, label: 'Add its students', href: classes[0] ? `/teacher/class/${classes[0].id}` : '/teacher/classes' },
    { done: tests.length > 0, label: 'Draft a test', href: '/teacher/new' },
    { done: live.length > 0, label: 'Publish it and share the code', href: tests[0] ? `/teacher/test/${tests[0].id}` : '/teacher/tests' },
    { done: subs.length > 0, label: 'A student submits', href: '/teacher/results' },
  ];
  const setupLeft = steps.filter((s) => !s.done).length;
  const dateLine = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
  return (
    <div className="ov">
      <section className="ov-hero ui-rise">
        <div>
          <p className="ov-date">{dateLine}</p>
          <h1>{greeting()}, {first}.</h1>
          <p className="ov-lead">
            {todo.length ? <>You have <strong>{todo.length} {todo.length === 1 ? 'thing' : 'things'}</strong> waiting below{toMark ? `, including ${toMark} to mark` : ''}.</> : 'Everything is up to date.'}
            {writing.length ? <> <span className="ov-live"><i aria-hidden="true" />{writing.length} {writing.length === 1 ? 'student is' : 'students are'} writing now</span></> : null}
          </p>
        </div>
        <div className="ov-quick" role="group" aria-label="Quick actions">
          <a className="ov-q" href="/teacher/new"><Icon name="spark" /><span><strong>New test</strong><small>Draft with AI or upload</small></span></a>
          <a className="ov-q" href="/teacher/classes#add"><Icon name="classes" /><span><strong>Add a class</strong><small>Paste or upload a list</small></span></a>
          <a className="ov-q" href="/teacher/results"><Icon name="results" /><span><strong>Mark answers</strong><small>AI suggests, you decide</small></span></a>
        </div>
      </section>

      <section className="ov-kpis" aria-label="At a glance">
        <Kpi icon="classes" label="Students" value={totalStudents} sub={`in ${classes.length} ${classes.length === 1 ? 'class' : 'classes'}`} href="/teacher/classes" />
        <Kpi icon="tests" label="Live tests" value={live.length} sub={`${tests.length - live.length} ${tests.length - live.length === 1 ? 'draft' : 'drafts'}`} href="/teacher/tests" />
        <Kpi icon="seal" label="Submitted" value={subs.length} sub={writing.length ? `${writing.length} writing now` : 'sealed answer sheets'} href="/teacher/results" tone={writing.length ? 'live' : ''} />
        <Kpi icon="check" label="To mark" value={toMark} sub={toMark ? 'tests need your marks' : 'all caught up'} href="/teacher/results" tone={toMark ? 'warn' : 'good'} />
      </section>

      <section className="ov-card ov-live-card" aria-labelledby="ov-live">
        <div className="ov-card-head"><h2 id="ov-live">Live tests</h2><a href="/teacher/tests" className="ov-more">All tests <Icon name="arrow" size={16} /></a></div>
        {live.length ? (
          <ul className="ov-tests">
            {live.slice(0, 8).map((t) => {
              const size = counts[t.class_id] || 0;
              const mine = attempts.filter((a) => a.test_id === t.id);
              const done = mine.filter((a) => a.submitted_at).length;
              const pct = size ? Math.min(100, Math.round((done / size) * 100)) : 0;
              const cls = classes.find((c) => c.id === t.class_id);
              return (
                <li key={t.id}>
                  <a href={`/teacher/results/${t.id}`}>
                    <span className="ov-t-main">
                      <strong>{t.title}</strong>
                      <small>{className(cls)} · code <b className="ui-code">{String(t.code || '').replace(/(\d{3})(\d{3})/, '$1 $2')}</b>{t.results_published_at ? ' · results published' : ''}</small>
                    </span>
                    <span className="ov-t-prog">
                      <span className="ov-t-bar" aria-hidden="true"><i style={{ width: `${pct}%` }} /></span>
                      <small><strong>{done}</strong>/{size} submitted</small>
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="ov-emptyline"><p>No live test. Publish a test and students join it with its 6-digit code.</p><a className="btn sm primary" href={tests[0] ? `/teacher/test/${tests[0].id}` : '/teacher/new'}>{tests[0] ? 'Open your draft' : 'New test'}</a></div>
        )}
      </section>

      <div className="ov-grid">
        <div className="ov-col">
          <TodoCard todo={todo} />
        </div>

        <div className="ov-col">
          {setupLeft > 0 && (
            <section className="ov-card ov-setup" aria-labelledby="ov-setup">
              <div className="ov-card-head"><h2 id="ov-setup">Get your school ready</h2><span className="ov-cap">{steps.length - setupLeft} of {steps.length}</span></div>
              <span className="ov-setup-bar" aria-hidden="true"><i style={{ width: `${((steps.length - setupLeft) / steps.length) * 100}%` }} /></span>
              <ol className="ov-steps">
                {steps.map((s) => (
                  <li key={s.label} className={s.done ? 'is-done' : ''}>
                    <span className="ov-step-dot" aria-hidden="true">{s.done ? <Icon name="check" size={14} /> : null}</span>
                    {s.done ? <span>{s.label}<span className="sr-only"> (done)</span></span> : <a href={s.href}>{s.label}</a>}
                  </li>
                ))}
              </ol>
            </section>
          )}

          <ActivityCard attempts={attempts} practice={data.practice || []} tests={tests} marks={marks} settled={settled} nameOf={nameOf} />
        </div>
      </div>

    </div>
  );
}

const TODO_CATS = [
  { key: 'all', label: 'All' },
  { key: 'mark', label: 'To mark' },
  { key: 'publish', label: 'To publish' },
  { key: 'due', label: 'Due soon' },
  { key: 'draft', label: 'Drafts' },
  { key: 'class', label: 'Classes' },
  { key: 'request', label: 'Requests' },
];

/** Filter chips with counts; categories with nothing in them are hidden. */
function Chips({ cats, list, value, onChange, label, field = 'cat' }) {
  const count = (k) => (k === 'all' ? list.length : list.filter((x) => x[field] === k).length);
  const shown = cats.filter((c) => c.key === 'all' || count(c.key));
  if (shown.length <= 2) return null;
  return (
    <div className="ov-chips" role="group" aria-label={label}>
      {shown.map((c) => (
        <button key={c.key} type="button" aria-pressed={value === c.key} onClick={() => onChange(c.key)}>{c.label}<span>{count(c.key)}</span></button>
      ))}
    </div>
  );
}

function TodoCard({ todo }) {
  const [cat, setCat] = useState('all');
  const [kind, setKind] = useState('all');
  const kinds = KINDS.filter((k) => todo.some((x) => x.kind === k.key));
  const byCat = todo.filter((x) => cat === 'all' || x.cat === cat);
  const shown = byCat.filter((x) => kind === 'all' || x.kind === kind);
  useEffect(() => {
    if (cat !== 'all' && !todo.some((x) => x.cat === cat)) setCat('all');
  }, [todo, cat]);
  return (
    <section className="ov-card" aria-labelledby="ov-todo">
      <div className="ov-card-head">
        <h2 id="ov-todo">Needs your attention</h2>
        {kinds.length > 1 && (
          <label className="ov-kind"><span className="sr-only">Type of work</span>
            <select value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="all">All work</option>
              {kinds.map((k) => <option key={k.key} value={k.key}>{k.plural}</option>)}
            </select>
          </label>
        )}
        {todo.length > 0 && kinds.length <= 1 && <span className="ov-badge">{todo.length}</span>}
      </div>
      <Chips cats={TODO_CATS} list={todo} value={cat} onChange={setCat} label="Show" />
      {shown.length ? (
        <ul className="ov-todo ov-scroll">
          {shown.map((x) => (
            <li key={x.key} className={`is-${x.tone || 'plain'}`}>
              <span className="ov-todo-ico"><Icon name={x.icon} size={18} /></span>
              <span className="ov-todo-text"><strong>{x.title}</strong><small>{x.sub}</small></span>
              {x.href && <a className="btn sm" href={x.href}>{x.cta}<span className="sr-only">: {x.sub}</span></a>}
            </li>
          ))}
        </ul>
      ) : todo.length ? (
        <p className="tf-muted">Nothing here for this filter.</p>
      ) : (
        <div className="ov-clear"><span><Icon name="check" size={22} /></span><p><strong>All clear.</strong> New submissions and drafts show up here.</p></div>
      )}
    </section>
  );
}

function ActivityCard({ attempts, practice = [], tests, marks, settled, nameOf }) {
  const [kind, setKind] = useState('all');
  const [what, setWhat] = useState('all');
  const items = useMemo(() => [
    ...attempts.map((a) => {
      const t = tests.find((x) => x.id === a.test_id);
      const rows = marks.filter((m) => m.attempt_id === a.id);
      const st = !a.submitted_at ? 'Writing' : settled(rows, (t?.questions || []).length) ? 'Marked' : 'Submitted';
      return { key: a.id, a, t, st, at: a.submitted_at || a.started_at, kind: kindOf(t), what: st.toLowerCase(), href: a.submitted_at ? `/teacher/results/${a.test_id}/${a.id}` : null };
    }),
    // Practice from class practice papers: always kind "practice", whatever the paper's own type.
    ...practice.map((p) => {
      const t = tests.find((x) => x.id === p.test_id);
      return { key: `p-${p.id}`, a: p, t, st: 'Practised', at: p.submitted_at, kind: 'practice', what: 'submitted', href: `/teacher/practice/${p.test_id}` };
    }),
  ].sort((x, y) => Date.parse(y.at || 0) - Date.parse(x.at || 0)).slice(0, 60), [attempts, practice, tests, marks, settled]);
  const shown = items.filter((x) => (kind === 'all' || x.kind === kind) && (what === 'all' || x.what === what));
  const cats = [{ key: 'all', label: 'All' }, ...KINDS.map((k) => ({ key: k.key, label: k.plural }))];
  return (
    <section className="ov-card" aria-labelledby="ov-act">
      <div className="ov-card-head">
        <h2 id="ov-act">Recent activity</h2>
        {items.length > 0 && (
          <label className="ov-kind"><span className="sr-only">Show</span>
            <select value={what} onChange={(e) => setWhat(e.target.value)}>
              <option value="all">Everything</option>
              <option value="writing">Writing now</option>
              <option value="submitted">Submitted</option>
              <option value="marked">Marked</option>
            </select>
          </label>
        )}
      </div>
      <Chips cats={cats} list={items} value={kind} onChange={setKind} label="Type of work" field="kind" />
      {shown.length ? (
        <ul className="ov-feed ov-scroll">
          {shown.map(({ key, a, t, st, at, kind: k, href }) => (
            <li key={key}>
              <span className="ov-av" aria-hidden="true">{initials(nameOf(a))}</span>
              <span className="ov-feed-text">
                <strong>{nameOf(a)}</strong> <span>{st === 'Writing' ? 'started' : st === 'Practised' ? 'practised' : 'submitted'}</span> {href ? <a className="ov-feed-t" href={href}>{t?.title || 'a paper'}</a> : <span className="ov-feed-t">{t?.title || 'a paper'}</span>}
                <small>{k === 'practice' ? 'Practice' : t ? kindLabel(t) : ''} · {ago(at)}</small>
              </span>
              <span className={`ov-st is-${st.toLowerCase()}`}>{st}</span>
            </li>
          ))}
        </ul>
      ) : items.length ? <p className="tf-muted">Nothing here for this filter.</p> : <p className="tf-muted">Nothing yet. When students join a test or homework, you see it here as it happens.</p>}
    </section>
  );
}

function Kpi({ icon, label, value, sub, href, tone = '' }) {
  return (
    <a className={`ov-kpi${tone ? ` is-${tone}` : ''}`} href={href}>
      <span className="ov-kpi-top"><span className="ov-kpi-ico"><Icon name={icon} size={18} /></span>{label}</span>
      <span className="ov-kpi-val">{value}</span>
      <span className="ov-kpi-sub">{sub}</span>
    </a>
  );
}

export function OverviewSkeleton() {
  return (
    <div className="ov" aria-busy="true" aria-label="Loading">
      <div className="tf-skel" style={{ height: 120 }} />
      <div className="ov-kpis">{[0, 1, 2, 3].map((i) => <div key={i} className="tf-skel" style={{ height: 110 }} />)}</div>
      <div className="ov-grid"><div className="tf-skel" style={{ height: 260 }} /><div className="tf-skel" style={{ height: 260 }} /></div>
    </div>
  );
}
