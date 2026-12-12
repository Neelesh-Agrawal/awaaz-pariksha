import React from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/noto-sans/400.css';
import '@fontsource/noto-sans/700.css';
import '@fontsource/noto-sans-devanagari/400.css';
import '@fontsource/noto-sans-devanagari/700.css';
import '@fontsource/noto-sans-tamil/400.css';
import '@fontsource/noto-sans-tamil/700.css';
import '@fontsource/domine/700.css';
import './App.css';

// Three screens share one page, each loaded only when needed:
//   #/teacher…   teacher dashboard
//   #/exam       a joined test (the exam engine, with online saving)
//   #/practice   the built-in practice paper (the exam engine, offline)
//   #/about      what Awaaz Pariksha is, for schools, mentors and judges
//   anything else  the student home: Take test, Practice, My results
// Moving between them reloads the page, so the exam's speech engine starts and stops cleanly.
// No StrictMode: the speech engine is a long-lived singleton with browser side effects.
const area = () => {
  const h = window.location.hash;
  if (h.startsWith('#/teacher')) return 'teacher';
  if (h.startsWith('#/exam')) return 'exam';
  if (h.startsWith('#/practice')) return 'practice';
  if (h.startsWith('#/about')) return 'about';
  return 'home';
};
const atStart = area();

window.addEventListener('hashchange', () => {
  if (area() !== atStart) window.location.reload();
});

const pages = {
  teacher: () => import('./teacher/TeacherApp.jsx'),
  exam: () => import('./App.jsx'),
  practice: () => import('./App.jsx'),
  home: () => import('./student/StudentHome.jsx'),
  about: () => import('./about/Landing.jsx'),
};
const root = createRoot(document.getElementById('root'));
pages[atStart]().then(({ default: Page }) => root.render(<Page />));
