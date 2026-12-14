// The frame both dashboards share: a navy masthead (brand, Student / Teacher switch), a row of
// tabs, and a voice dock at the bottom that shows what the app is saying and what it heard.
// Everything is a real link or button, so it works by click, keyboard and screen reader;
// the voice dock adds speech on top, never instead.
import React from 'react';
import { Mic } from '../components/Icons.jsx';
// shell.css is loaded in main.jsx, before ui/theme.css

export function BrandMark({ size = 30 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false" className="ui-mark">
      <rect x="1" y="1" width="30" height="30" rx="8" fill="#fff" />
      <line x1="8" y1="5" x2="8" y2="27" stroke="var(--margin)" strokeWidth="1.6" />
      <rect x="12" y="13" width="3" height="6" rx="1.5" fill="var(--brand)" />
      <rect x="17" y="8" width="3" height="16" rx="1.5" fill="var(--brand)" />
      <rect x="22" y="11" width="3" height="10" rx="1.5" fill="var(--saffron)" />
    </svg>
  );
}

export function Masthead({ area, children }) {
  return (
    <header className="ui-mast">
      <div className="ui-mast-in">
        <a className="ui-brand" href={area === 'teacher' ? '/teacher' : area === 'about' ? '/' : '/student'}>
          <BrandMark />
          <span className="ui-brand-name">Awaaz Pariksha</span>
          <span className="ui-brand-hi" lang="hi">आवाज़ परीक्षा</span>
        </a>
        <div className="ui-mast-right">
          {children}
          <nav className="ui-switch" aria-label="Switch app">
            <a href="/student" aria-current={area === 'student' ? 'page' : undefined}>Student</a>
            <a href="/teacher" aria-current={area === 'teacher' ? 'page' : undefined}>Teacher</a>
            <a href="/" aria-current={area === 'about' ? 'page' : undefined}>About</a>
          </nav>
        </div>
      </div>
    </header>
  );
}

/** tabs: [{ id, label, href, hint }] — hint is a key or count shown beside the label. */
export function TabBar({ tabs, current, label, aside }) {
  return (
    <div className="ui-tabs">
      <div className="ui-tabs-in">
        <nav aria-label={label}>
          <ul>
            {tabs.map((t) => (
              <li key={t.id}>
                <a href={t.href} aria-current={current === t.id ? 'page' : undefined} onClick={t.onClick}>
                  {t.label}
                  {t.hint != null && <span className="ui-tab-hint">{t.hint}</span>}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        {aside && <div className="ui-tabs-aside">{aside}</div>}
      </div>
    </div>
  );
}

/** The microphone button. state: 'off' | 'listening' | 'speaking' | 'busy'. */
export function MicButton({ state = 'off', onClick, label = 'Voice', compact }) {
  const text = state === 'listening' ? 'Listening' : state === 'speaking' ? 'Speaking' : label;
  return (
    <button type="button" className={`ui-mic is-${state}${compact ? ' compact' : ''}`} onClick={onClick} aria-pressed={state !== 'off'}>
      <span className="ui-mic-dot"><Mic size={18} /></span>
      <span>{text}</span>
    </button>
  );
}

/** Bottom dock: what the app said, what it heard, and what you can say next. */
export function VoiceDock({ state, said, heard, hint, onMic, onClose }) {
  if (state === 'off' && !said && !heard) return null;
  return (
    <aside className={`ui-dock is-${state}`} aria-label="Voice">
      <MicButton state={state} onClick={onMic} compact />
      <div className="ui-dock-text">
        <p className="ui-dock-said" role="status" aria-live="polite">{said || (state === 'listening' ? 'Listening…' : '')}</p>
        {heard ? <p className="ui-dock-heard">Heard: “{heard}”</p> : hint ? <p className="ui-dock-hint">{hint}</p> : null}
      </div>
      {onClose && (
        <button type="button" className="ui-dock-close" onClick={onClose} aria-label="Close voice panel">×</button>
      )}
    </aside>
  );
}

export function PageHead({ title, sub, actions, eyebrow }) {
  return (
    <div className="ui-head">
      <div>
        {eyebrow && <p className="ui-eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {sub && <p className="ui-sub">{sub}</p>}
      </div>
      {actions && <div className="ui-head-actions">{actions}</div>}
    </div>
  );
}

export function Empty({ title, children, action }) {
  return (
    <div className="ui-empty">
      <p className="ui-empty-title">{title}</p>
      {children && <p className="ui-empty-text">{children}</p>}
      {action}
    </div>
  );
}

export function Stat({ value, label, tone }) {
  return (
    <div className={`ui-stat${tone ? ` ${tone}` : ''}`}>
      <span className="ui-stat-value">{value}</span>
      <span className="ui-stat-label">{label}</span>
    </div>
  );
}

/** True while the browser has a network connection. */
export function useOnline() {
  const [on, setOn] = React.useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  React.useEffect(() => {
    const up = () => setOn(true);
    const down = () => setOn(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);
  return on;
}

/** Whether the server's AI helper is on (null while checking). */
export function useAiStatus(path = '/api/mark') {
  const [on, setOn] = React.useState(null);
  React.useEffect(() => {
    fetch(path).then((r) => r.json()).then((d) => setOn(!!d.enabled)).catch(() => setOn(false));
  }, [path]);
  return on;
}

/** A quiet footer that says what is working and what the app falls back to. */
export function StatusBar({ items }) {
  return (
    <footer className="ui-status" aria-label="System status">
      <ul>
        {items.filter(Boolean).map((it) => (
          <li key={it.label} className={it.tone || ''} title={it.title || ''}>{it.label}</li>
        ))}
      </ul>
    </footer>
  );
}
