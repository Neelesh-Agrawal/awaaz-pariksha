// Browser side of the AI helper. Only the instruction words are sent, never the answer.
import { validateAiCommand } from '../../shared/aiCommands.js';

const TIMEOUT_MS = 2500;

export function createAiHelper(endpoint = '/api/intent') {
  const helper = {
    enabled: false,
    status: 'checking', // 'checking' | 'on' | 'key not set' | 'unavailable'
    lastMs: null,
    async check() {
      try {
        const r = await fetch(endpoint, { method: 'GET', cache: 'no-store' });
        const j = r.ok ? await r.json() : null;
        helper.enabled = !!j?.enabled;
        helper.status = j ? (j.enabled ? 'on' : 'key not set') : 'unavailable';
      } catch {
        helper.enabled = false;
        helper.status = 'unavailable';
      }
      return helper.status;
    },
    /** Resolves to a checked command, or null (not understood, slow, offline, no key). Never throws. */
    async ask(text, ctx) {
      if (!helper.enabled) return null;
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), TIMEOUT_MS);
      const t0 = Date.now();
      try {
        const r = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, ctx }),
          signal: ac.signal,
        });
        const j = r.ok ? await r.json() : null;
        return validateAiCommand(j?.cmd, ctx);
      } catch {
        return null;
      } finally {
        clearTimeout(timer);
        helper.lastMs = Date.now() - t0;
      }
    },
  };
  return helper;
}
