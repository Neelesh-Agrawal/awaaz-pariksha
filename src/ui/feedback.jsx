// Feedback for every action: a toast that says what just happened, and a confirm dialog for
// anything that cannot be undone. Both are accessible: toasts are announced to screen readers,
// the dialog traps focus, Escape cancels, and the safe choice has focus first.
import React, { useEffect, useRef, useState } from 'react';
import './feedback.css';

const bus = new EventTarget();

/** Show a short message. tone: 'good' | 'error' | 'info'. */
export function toast(message, tone = 'good') {
  if (!message) return;
  bus.dispatchEvent(new CustomEvent('toast', { detail: { id: Math.random(), message, tone } }));
}

/** Ask before something that matters. Resolves true or false. */
export function confirmDialog({ title, body = '', confirm = 'Yes', cancel = 'Cancel', danger = false }) {
  return new Promise((resolve) => {
    bus.dispatchEvent(new CustomEvent('confirm', { detail: { title, body, confirm, cancel, danger, resolve } }));
  });
}

export function FeedbackHost() {
  const [toasts, setToasts] = useState([]);
  const [ask, setAsk] = useState(null);
  const dialogRef = useRef(null);
  const lastFocus = useRef(null);

  useEffect(() => {
    const onToast = (e) => {
      const t = e.detail;
      setToasts((list) => [...list.slice(-2), t]);
      setTimeout(() => setToasts((list) => list.filter((x) => x.id !== t.id)), t.tone === 'error' ? 7000 : 4000);
    };
    const onConfirm = (e) => {
      lastFocus.current = document.activeElement;
      setAsk(e.detail);
    };
    bus.addEventListener('toast', onToast);
    bus.addEventListener('confirm', onConfirm);
    return () => {
      bus.removeEventListener('toast', onToast);
      bus.removeEventListener('confirm', onConfirm);
    };
  }, []);

  useEffect(() => {
    if (!ask) return undefined;
    const el = dialogRef.current;
    el?.querySelector('[data-cancel]')?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        close(false);
      }
      if (e.key === 'Tab') {
        const items = [...el.querySelectorAll('button')];
        const i = items.indexOf(document.activeElement);
        if (e.shiftKey && i <= 0) {
          e.preventDefault();
          items[items.length - 1].focus();
        } else if (!e.shiftKey && i === items.length - 1) {
          e.preventDefault();
          items[0].focus();
        }
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [ask]); // eslint-disable-line react-hooks/exhaustive-deps

  const close = (answer) => {
    ask?.resolve(answer);
    setAsk(null);
    setTimeout(() => lastFocus.current?.focus?.(), 0);
  };

  return (
    <>
      <div className="fb-toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`fb-toast is-${t.tone}`}>
            <span className="fb-toast-icon" aria-hidden="true">{t.tone === 'error' ? '!' : t.tone === 'info' ? 'i' : '✓'}</span>
            <span>{t.message}</span>
          </div>
        ))}
      </div>
      {ask && (
        <div className="fb-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) close(false); }}>
          <div className="fb-dialog" role="alertdialog" aria-modal="true" aria-labelledby="fb-title" aria-describedby="fb-body" ref={dialogRef}>
            <h2 id="fb-title">{ask.title}</h2>
            {ask.body && <p id="fb-body">{ask.body}</p>}
            <div className="fb-actions">
              <button type="button" className="btn" data-cancel="1" onClick={() => close(false)}>{ask.cancel}</button>
              <button type="button" className={`btn ${ask.danger ? 'danger-solid' : 'primary'}`} onClick={() => close(true)}>{ask.confirm}</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
