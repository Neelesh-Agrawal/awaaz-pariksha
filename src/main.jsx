import React from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/noto-sans/400.css';
import '@fontsource/noto-sans/700.css';
import '@fontsource/noto-sans-devanagari/400.css';
import '@fontsource/noto-sans-devanagari/700.css';
import '@fontsource/noto-sans-tamil/400.css';
import '@fontsource/noto-sans-tamil/700.css';
import '@fontsource/mukta/400.css';
import '@fontsource/mukta/500.css';
import '@fontsource/mukta/600.css';
import '@fontsource/mukta/700.css';
import '@fontsource/mukta/800.css';
import '@fontsource/tiro-devanagari-hindi/400.css';
import '@fontsource/tiro-devanagari-hindi/400-italic.css';
import './App.css';
import './ui/shell.css';
import './ui/feedback.css';
import './ui/theme.css';

// One page, four areas, each loaded only when needed (see src/lib/nav.js for the addresses):
//   /            the website          /student…   student home: Take test, Practice, My results
//   /exam        a joined test        /practice   the built-in practice paper (offline)
//   /teacher…    teacher dashboard
// Moving between areas reloads the page, so the exam's speech engine starts and stops cleanly.
// No StrictMode: the speech engine is a long-lived singleton with browser side effects.
import { areaOf, currentPath, fromLegacyHash, navigate, AREA_EVENT } from './lib/nav.js';
import { FeedbackHost } from './ui/feedback.jsx';

// Old "#/…" links (deck, video, bookmarks) move to the new address.
const legacy = fromLegacyHash(window.location.hash);
if (legacy) window.history.replaceState({}, '', legacy);
// The teacher address (awaaz-teacher.vercel.app) opens straight on the dashboard.
if (/^awaaz-teacher\./.test(window.location.hostname) && currentPath() === '/') window.history.replaceState({}, '', '/teacher');
let atStart = areaOf(currentPath());

// Back and forward across areas: reload into the right one.
window.addEventListener('popstate', () => {
  if (areaOf(currentPath()) !== atStart) window.location.reload();
});

// Links inside the app move without a full page load when they stay in the same area.
document.addEventListener('click', (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.target.closest?.('a[href]');
  if (!a || a.target || a.hasAttribute('download')) return;
  const href = a.getAttribute('href');
  if (!href || !href.startsWith('/') || href.startsWith('//') || href.startsWith('/api/')) return;
  e.preventDefault();
  navigate(href);
});

const pages = {
  teacher: () => import('./teacher/TeacherApp.jsx'),
  exam: () => import('./App.jsx'),
  practice: () => import('./App.jsx'),
  home: () => import('./student/StudentHome.jsx'),
  about: () => import('./about/Landing.jsx'),
  privacy: () => import('./about/Privacy.jsx'),
};
const root = createRoot(document.getElementById('root'));
pages[atStart]().then(({ default: Page }) => root.render(<><Page key={atStart} /><FeedbackHost /></>));

// Student home → test: swap the screen without reloading the page.
window.addEventListener(AREA_EVENT, (e) => {
  atStart = e.detail;
  pages[atStart]().then(({ default: Page }) => root.render(<><Page key={atStart} /><FeedbackHost /></>));
});
