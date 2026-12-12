// Small speak-and-listen helper for the student home and join screens (before the exam engine
// takes over). Speaking stops listening, so the app never hears itself.

const SR = () => (typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null);
export const canListen = () => !!SR();

let current = null;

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

/** Speaks the text; resolves when finished (or after a safety timeout). */
export function speak(text, lang = 'en-IN') {
  stopVoice();
  return new Promise((resolve) => {
    const synth = window.speechSynthesis;
    if (!synth || !text) return resolve();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    const voice = synth.getVoices().find((v) => v.lang === lang) || synth.getVoices().find((v) => v.lang?.startsWith(lang.slice(0, 2)));
    if (voice) u.voice = voice;
    const done = () => {
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(done, Math.max(4000, text.length * 120));
    u.onend = done;
    u.onerror = done;
    synth.speak(u);
  });
}

/** Listens for one utterance. Resolves with the text, or '' on silence or error. */
export function listen({ lang = 'en-IN', timeoutMs = 9000 } = {}) {
  const Rec = SR();
  if (!Rec) return Promise.resolve('');
  stopVoice();
  return new Promise((resolve) => {
    const r = new Rec();
    current = r;
    r.lang = lang;
    r.interimResults = false;
    r.continuous = false;
    r.maxAlternatives = 1;
    let heard = '';
    const finish = () => {
      clearTimeout(timer);
      if (current === r) current = null;
      resolve(heard.trim());
    };
    const timer = setTimeout(() => {
      try {
        r.stop();
      } catch {
        finish();
      }
    }, timeoutMs);
    r.onresult = (e) => {
      heard = [...e.results].map((x) => x[0].transcript).join(' ');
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

/** Digits read one by one, in two groups: "4 2 7, 9 1 3". */
export const sayDigits = (code) => `${code.slice(0, 3).split('').join(' ')}, ${code.slice(3).split('').join(' ')}`;
