// Privacy policy, in plain words. Everything here matches what the code does today.
import React, { useEffect } from 'react';
import { Masthead } from '../ui/Shell.jsx';
import './privacy.css';

const SECTIONS = [
  ['Who this is for', [
    'Awaaz Pariksha is used by schools. A school signs up, adds its classes and students, and gives students test codes. The school decides who uses it and is responsible for getting consent from each student’s parent or guardian before a student uses it.',
    'It is for school tests, homework and practice. It is not an approved platform for board or competitive exams.',
  ]],
  ['What we keep', [
    'Teachers: name, email, school name.',
    'Students: the name and roll number the teacher adds, and, only if the school chooses to add them, height, weight and date of birth. Only the student’s own school can see these details; they are never sent to the AI or shown to students. Students do not create accounts.',
    'Tests: questions, marking points and model answers written or approved by the teacher.',
    'Practice: when a student practises a paper their teacher opened for practice, their answers are saved so the teacher can see how they are doing. Practice marks are only for the teacher. The built-in practice paper is never saved anywhere but the student’s own device.',
    'Answers: the words the student said, exactly as heard, with a sealed log of every save (time and a SHA-256 fingerprint), and the marks and comments the teacher gives.',
    'Voice: while a student answers a written question in a test, their voice is recorded so the teacher can hear the student’s own words. This is not done on Android phones.',
  ]],
  ['How long', [
    'Voice recordings are deleted 30 days after the test. Their fingerprints stay in the log, so the record still shows that nothing was changed.',
    'Answers, marks and the log are kept for the school until the school asks us to delete them.',
  ]],
  ['Where it is stored', [
    'On the school’s account on Supabase, in Mumbai, India. Each school can see only its own data; this is enforced by the database, not just the app.',
    'In “demo” or “this browser only” mode, everything stays in that browser and is never sent to a server.',
  ]],
  ['Who else processes it', [
    'Google Chrome turns speech into text (Chrome’s own speech service).',
    'Groq runs the AI that drafts papers, suggests marks, translates papers and understands teachers’ voice commands. It receives the question paper, the student’s answer text and marking points when marks are suggested. It does not receive voice recordings or student names.',
    'The AI never decides anything. Teachers approve every question and every mark.',
  ]],
  ['Rights and requests', [
    'Parents and students can ask their school to see, correct or delete a student’s data. The school asks us, and we do it.',
    'Under India’s Digital Personal Data Protection Act, the school decides why data is used, and we process it on the school’s behalf.',
  ]],
];

export default function Privacy() {
  useEffect(() => {
    document.title = 'Privacy · Awaaz Pariksha';
  }, []);
  return (
    <div className="ui-page lp lp-privacy">
      <Masthead area="about" />
      <main className="pv-main" id="main">
        <p className="pv-kicker">Privacy policy · last updated 12 December 2026</p>
        <h1>What we keep, why, and for how long</h1>
        <p className="pv-lead">Plain words, no tricks. If anything here is unclear, ask your school.</p>
        {SECTIONS.map(([title, items], i) => (
          <section key={title} className="pv-sec" aria-labelledby={`pv-${i}`}>
            <h2 id={`pv-${i}`}><span className="pv-n" aria-hidden="true">{i + 1}</span>{title}</h2>
            <ul>{items.map((t) => <li key={t}>{t}</li>)}</ul>
          </section>
        ))}
      </main>
    </div>
  );
}
