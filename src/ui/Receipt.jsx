// The signed receipt a student gets at submit, and its check. Shown to the student in
// My results and to the teacher on the review page. "Signed by the school server" means the
// server's secret signature matches: not one character has changed since submit.
import React, { useEffect, useState } from 'react';

export default function Receipt({ receipt, verify, compact }) {
  const [state, setState] = useState('checking'); // checking | valid | invalid | unsigned
  useEffect(() => {
    let alive = true;
    if (!receipt?.sig) {
      setState('unsigned');
      return undefined;
    }
    Promise.resolve(verify ? verify(receipt) : null)
      .then((ok) => alive && setState(ok === true ? 'valid' : ok === false ? 'invalid' : 'unsigned'))
      .catch(() => alive && setState('unsigned'));
    return () => {
      alive = false;
    };
  }, [receipt, verify]);
  if (!receipt) return null;
  const download = () => {
    const blob = new Blob([JSON.stringify(receipt, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `awaaz-receipt-${receipt.seal || 'test'}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const when = receipt.submitted_at ? new Date(receipt.submitted_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—';
  return (
    <div className={`ui-receipt is-${state}${compact ? ' compact' : ''}`}>
      <div className="ui-receipt-head">
        <p className="ui-section-title">Signed receipt</p>
        <span className={`ui-pill plain ${state === 'valid' ? 'good' : state === 'invalid' ? 'warn' : ''}`}>
          {state === 'checking' ? 'Checking…' : state === 'valid' ? 'Signed by the school server' : state === 'invalid' ? 'Not valid: changed after submit' : 'Not signed (this device only)'}
        </span>
      </div>
      <dl>
        <div><dt>Student</dt><dd>{receipt.student}{receipt.roll ? ` · Roll ${receipt.roll}` : ''}</dd></div>
        <div><dt>Test</dt><dd>{receipt.test}</dd></div>
        <div><dt>Submitted</dt><dd>{when}</dd></div>
        <div><dt>Seal</dt><dd className="ui-code">{receipt.seal ? `${receipt.seal.slice(0, 4)} ${receipt.seal.slice(4)}` : '—'}</dd></div>
        {!compact && <div><dt>Saves in the log</dt><dd>{receipt.events}</dd></div>}
      </dl>
      {!compact && <button type="button" className="ui-linkbtn" onClick={download}>Download the receipt</button>}
    </div>
  );
}
