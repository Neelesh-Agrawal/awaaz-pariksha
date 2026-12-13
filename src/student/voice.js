// Speak-and-listen helper for the student home and the teacher dashboard (the exam has its own
// engine in lib/speech.js). Three rules learned the hard way:
//  1. Never listen while the app is still talking: Chrome reports "done" before the audio has
//     left the speakers, so we wait until speechSynthesis is really quiet, plus a short gap.
//  2. Ignore our own echo: on a laptop without headphones the microphone hears the app's last
//     sentence ("…say yes or no") and would take it as the answer.
//  3. Keep short words: a one-word reply ("yes", "test") sometimes never becomes "final" in
//     Chrome, so the last interim result is used when listening ends.

const SR = () => (typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null);
export const canListen = () => !!SR();

let current = null;
let lastSaid = '';

export function stopVoice() {
  try {
    window.speechSynthesis?.cancel();
  } catch {
    /* ignore */
  }
  try {
    current?.abort();
  } catch {
    /* ignore */
  }
  current = null;
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Speaks the text; resolves only when the speech has really finished (or a safety timeout). */
export function speak(text, lang = 'en-IN') {
  stopVoice();
  lastSaid = String(text || '');
  return new Promise((resolve) => {
    const synth = window.speechSynthesis;
    if (!synth || !text) return resolve();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    const voices = synth.getVoices();
    const voice = voices.find((v) => v.lang === lang) || voices.find((v) => v.lang?.startsWith(lang.slice(0, 2)));
    if (voice) u.voice = voice;
    let finished = false;
    const done = async () => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      // Wait until the synthesiser is really quiet, then a short gap for the audio tail.
      for (let i = 0; i < 40 && synth.speaking; i++) await wait(100);
      await wait(450);
      resolve();
    };
    // Long safety timeout: some voices never fire onend; slower Hindi voices need more time.
    const timer = setTimeout(done, 5000 + text.length * 140);
    u.onend = done;
    u.onerror = done;
    setTimeout(() => synth.speak(u), 60); // Chrome drops speak() issued right after cancel()
  });
}

/**
 * Can this device speak the language? 'yes' | 'no' | 'unknown' (the voice list never loaded).
 * Chrome on a laptop has Google's online Hindi voice but no Tamil one; Windows has Tamil only if
 * the Tamil voice is installed. Without a voice the student would hear nothing, so we check first.
 */
export async function voiceStatus(lang) {
  const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
  if (!synth) return 'no';
  let voices = synth.getVoices();
  for (let i = 0; i < 15 && !voices.length; i++) {
    await wait(100);
    voices = synth.getVoices();
  }
  if (!voices.length) return 'unknown';
  const two = lang.slice(0, 2).toLowerCase();
  const has = (list) => list.some((v) => (v.lang || '').replace('_', '-').toLowerCase().startsWith(two));
  if (has(voices)) return 'yes';
  // Chrome can add its online voices (Google हिन्दी) a moment after the built-in ones: look once more.
  await new Promise((r) => {
    const t = setTimeout(r, 1200);
    synth.addEventListener?.('voiceschanged', () => { clearTimeout(t); r(); }, { once: true });
  });
  return has(synth.getVoices()) ? 'yes' : 'no';
}

const words = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFC')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);

/** True when what was heard is just the app's own last sentence coming back through the mic. */
export function isEcho(heard, said = lastSaid) {
  const h = words(heard);
  const s = new Set(words(said));
  if (h.length < 3 || !s.size) return false;
  const inSaid = h.filter((w) => s.has(w)).length;
  // An echo through the speakers repeats most of the sentence. A person repeating a phrase the
  // app suggested ("…say draft it with AI") says only part of it: that is an answer, not an echo.
  return inSaid / h.length >= 0.8 && h.length >= Math.max(3, Math.ceil(s.size * 0.5));
}

/**
 * Listens for one reply. Resolves with the text, or '' on silence or error.
 * The app's own echo is ignored and listening carries on until the timeout.
 */
export async function listen({ lang = 'en-IN', timeoutMs = 9000 } = {}) {
  const Rec = SR();
  if (!Rec) return '';
  const until = Date.now() + timeoutMs;
  for (let round = 0; round < 3 && Date.now() < until; round++) {
    const t = await listenOnce(Rec, lang, until - Date.now());
    if (!t) return '';
    if (!isEcho(t)) return t;
  }
  return '';
}

function listenOnce(Rec, lang, timeoutMs) {
  try {
    current?.abort();
  } catch {
    /* ignore */
  }
  return new Promise((resolve) => {
    const r = new Rec();
    current = r;
    r.lang = lang;
    r.interimResults = true;
    r.continuous = false;
    r.maxAlternatives = 3;
    let finalText = '';
    let interim = '';
    const finish = () => {
      clearTimeout(timer);
      if (current === r) current = null;
      resolve((finalText || interim).trim());
    };
    const timer = setTimeout(() => {
      try {
        r.stop();
      } catch {
        finish();
      }
    }, Math.max(1500, timeoutMs));
    r.onresult = (e) => {
      let f = '';
      let i = '';
      for (const res of e.results) {
        if (res.isFinal) f += ` ${res[0].transcript}`;
        else i += ` ${res[0].transcript}`;
      }
      if (f.trim()) finalText = f.trim();
      if (i.trim()) interim = i.trim();
    };
    r.onerror = finish;
    r.onend = finish;
    try {
      r.start();
    } catch {
      finish();
    }
  });
}

/** Digits read in two groups: "4 2 7, 9 1 3". */
export const sayDigits = (code) => `${code.slice(0, 3).split('').join(' ')}, ${code.slice(3).split('').join(' ')}`;

// ── the wake word: "Awaaz" starts the voice guide without a click ──
// Runs only while the guide is idle, and only once the microphone is already allowed (so the
// page never asks for the microphone by itself). Chrome ends a continuous session now and then;
// it is restarted while the wake word is wanted.
import { findWake } from '../lib/commandParser.js';

export async function micAllowed() {
  try {
    const p = await navigator.permissions?.query({ name: 'microphone' });
    return p?.state === 'granted';
  } catch {
    return false;
  }
}

/** startWake({ lang, onWake(rest) }) → stop(). onWake gets the words said after "Awaaz" (may be ''). */
export function startWake({ lang = 'en-IN', onWake }) {
  const Rec = SR();
  if (!Rec) return () => {};
  let alive = true;
  let rec = null;
  let fired = false;
  const run = () => {
    if (!alive) return;
    rec = new Rec();
    rec.lang = lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (e) => {
      if (fired) return;
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const text = e.results[i][0].transcript;
        const w = findWake(text);
        if (w.found && e.results[i].isFinal) {
          fired = true;
          alive = false;
          try {
            rec.abort();
          } catch {
            /* ignore */
          }
          onWake(w.rest);
          return;
        }
      }
    };
    rec.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') alive = false;
    };
    rec.onend = () => {
      if (alive) setTimeout(run, 400);
    };
    try {
      rec.start();
    } catch {
      if (alive) setTimeout(run, 1000);
    }
  };
  run();
  return () => {
    alive = false;
    try {
      rec?.abort();
    } catch {
      /* ignore */
    }
  };
}
