// Records the student's voice while they dictate an answer ("grounding"). Each stretch of
// dictation becomes one clip; the sentences said in it are stored with their offsets, so the
// teacher can play exactly the words behind any sentence. Each clip's SHA-256 goes into the
// tamper-evident log.
//
// Safety first: this must never get in the way of the exam. It runs only where MediaRecorder
// exists and not on Android (where a second microphone user can stop speech recognition),
// every step is wrapped, and any failure simply turns recording off for the session.
import { MODE } from '../lib/engine.js';
import { sha256Hex } from '../lib/audioStore.js';

export const canRecord = () =>
  typeof window !== 'undefined' &&
  typeof window.MediaRecorder !== 'undefined' &&
  !!navigator.mediaDevices?.getUserMedia &&
  !/Android/i.test(navigator.userAgent || '');

const mimeType = () => {
  for (const m of ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4']) {
    if (window.MediaRecorder.isTypeSupported?.(m)) return m;
  }
  return '';
};

/**
 * attachRecorder(engine, { attemptId, upload }) — upload(clip) receives
 * { q, blob, sha256, ms, ext, pieces: [{ n, text, from, to }] } and stores it.
 */
export function attachRecorder(engine, { upload, onState = () => {} }) {
  if (!canRecord()) {
    onState('unavailable');
    return { stop() {} };
  }
  let stream = null;
  let rec = null;
  let seg = null; // { q, start, logFrom, parts: [] }
  let dead = false;

  const fail = (why) => {
    dead = true;
    try { rec?.state !== 'inactive' && rec?.stop(); } catch { /* ignore */ }
    try { stream?.getTracks().forEach((t) => t.stop()); } catch { /* ignore */ }
    stream = null;
    rec = null;
    seg = null;
    onState(`off: ${why}`);
  };

  const start = async () => {
    if (dead || rec) return;
    try {
      if (!stream) stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const type = mimeType();
      rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      const q = engine.state.current;
      seg = { q, start: Date.now(), logFrom: engine.state.log.length, parts: [], type: rec.mimeType || type || 'audio/webm' };
      const s = seg;
      rec.ondataavailable = (e) => { if (e.data?.size) s.parts.push(e.data); };
      rec.onstop = () => finish(s);
      rec.start(1000);
      onState('recording');
    } catch (e) {
      fail(e?.name || 'microphone');
    }
  };

  const stop = () => {
    if (!rec) return;
    try {
      rec.stop();
    } catch {
      /* ignore */
    }
    rec = null;
  };

  const finish = async (s) => {
    try {
      const ms = Date.now() - s.start;
      if (!s.parts.length || ms < 600) return;
      const blob = new Blob(s.parts, { type: s.type });
      // Sentences dictated during this clip, with when each one ended.
      const said = engine.state.log.slice(s.logFrom).filter((x) => x.type === 'dictation_chunk' && x.q === s.q + 1);
      let from = 0;
      const pieces = said.map((x, i) => {
        const to = Math.max(0, Math.min(ms, Date.parse(x.ts) - s.start));
        const p = { n: i + 1, text: String(x.text || '').slice(0, 300), from: Math.max(0, from - 300), to };
        from = to;
        return p;
      });
      const sha256 = await sha256Hex(blob);
      await upload({ q: s.q + 1, blob, sha256, ms, ext: s.type.includes('mp4') ? 'm4a' : 'webm', pieces });
      onState('saved');
    } catch (e) {
      onState(`not saved: ${e?.message || 'error'}`);
    }
  };

  const unsubscribe = engine.subscribe(() => {
    if (dead) return;
    const st = engine.state;
    const dictating = st.mode === MODE.DICTATING && !st.submitted && !st.paused && engine.questions?.[st.current]?.type !== 'mcq';
    if (dictating && !rec) start();
    else if (!dictating && rec) stop();
    else if (dictating && rec && seg && seg.q !== st.current) {
      stop();
      start();
    }
    if (st.submitted && stream) {
      setTimeout(() => { try { stream?.getTracks().forEach((t) => t.stop()); } catch { /* ignore */ } stream = null; }, 1500);
    }
  });

  return {
    stop() {
      stop();
      unsubscribe?.();
    },
  };
}
