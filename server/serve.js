// Production server for Docker: serves the built app and /api/intent. No dependencies.
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleIntent } from './intent.js';
import { handlePaper } from './paper.js';
import { handleContact } from './contact.js';
import { handleMark } from './mark.js';
import { handleCommand } from './command.js';
import { handleTranslate } from './translate.js';

const API = { '/api/intent': { handle: handleIntent, limit: 10000 }, '/api/paper': { handle: handlePaper, limit: 40000 }, '/api/mark': { handle: handleMark, limit: 120000 }, '/api/command': { handle: handleCommand, limit: 20000 }, '/api/translate': { handle: handleTranslate, limit: 120000 }, '/api/contact': { handle: handleContact, limit: 8000 } };

const ROOT = fileURLToPath(new URL('../dist/', import.meta.url));
const PORT = Number(process.env.PORT) || 80;
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.pdf': 'application/pdf',
};

async function readBody(req, limit = 10000) {
  let s = '';
  for await (const chunk of req) {
    s += chunk;
    if (s.length > limit) break;
  }
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    const api = API[url.pathname];
    if (api) {
      const out = await api.handle(req.method, req.method === 'POST' ? await readBody(req, api.limit) : null);
      res.writeHead(out.status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify(out.body));
    }
    let file = normalize(join(ROOT, decodeURIComponent(url.pathname)));
    if (!file.startsWith(ROOT)) file = join(ROOT, 'index.html');
    try {
      if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
    } catch {
      file = join(ROOT, 'index.html');
    }
    try {
      const data = await readFile(file);
      const immutable = url.pathname.startsWith('/assets/');
      res.writeHead(200, {
        'Content-Type': TYPES[extname(file)] || 'application/octet-stream',
        'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
        'Permissions-Policy': 'microphone=(self)',
      });
      res.end(data);
    } catch {
      res.writeHead(404);
      res.end('Not found');
    }
  })
  .listen(PORT, () => console.log(`Awaaz Pariksha on port ${PORT}. AI helper: ${process.env.GROQ_API_KEY || process.env.XAI_API_KEY ? 'on' : 'key not set'}`));
