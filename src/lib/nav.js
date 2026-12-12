// Real addresses, no "#":
//   /                  the website (what Awaaz Pariksha is, who it is for)
//   /student…          student home: /student, /student/practice, /student/results
//   /exam              a joined test        /practice   the built-in practice paper
//   /teacher…          teacher dashboard: /teacher/classes, /teacher/tests, /teacher/results/…
// Moving inside one area changes the address without a reload; moving to another area reloads,
// so the exam's speech engine starts and stops cleanly. Old "#/…" links still work.

export function areaOf(path) {
  if (/^\/teacher(\/|$)/.test(path)) return 'teacher';
  if (/^\/exam(\/|$)/.test(path)) return 'exam';
  if (/^\/practice(\/|$)/.test(path)) return 'practice';
  if (/^\/student(\/|$)/.test(path)) return 'home';
  return 'about';
}

/** Old hash addresses ("#/teacher/tests", "#/s/results", "#/") → the new path, or null. */
export function fromLegacyHash(hash) {
  const h = String(hash || '');
  if (!h.startsWith('#/')) return null;
  const p = h.slice(1);
  if (p.startsWith('/teacher') || p.startsWith('/exam') || p.startsWith('/practice')) return p;
  if (p.startsWith('/about')) return '/';
  if (p.startsWith('/s/practice')) return '/student/practice';
  if (p.startsWith('/s/results')) return '/student/results';
  return '/student';
}

export const NAV_EVENT = 'awaaz:nav';
export const currentPath = () => window.location.pathname.replace(/\/+$/, '') || '/';

/** Go to a path: in the same area without a reload, otherwise with one. */
export function navigate(path, { replace = false } = {}) {
  if (areaOf(path) !== areaOf(currentPath())) {
    if (replace) window.location.replace(path);
    else window.location.assign(path);
    return;
  }
  if (path === currentPath()) return;
  window.history[replace ? 'replaceState' : 'pushState']({}, '', path);
  window.dispatchEvent(new Event(NAV_EVENT));
  window.scrollTo(0, 0);
}

/** Calls fn whenever the address changes inside this area (links, back and forward). */
export function onNavigate(fn) {
  window.addEventListener(NAV_EVENT, fn);
  window.addEventListener('popstate', fn);
  return () => {
    window.removeEventListener(NAV_EVENT, fn);
    window.removeEventListener('popstate', fn);
  };
}
