import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { handleIntent } from './server/intent.js';
import { handlePaper } from './server/paper.js';
import { handleContact } from './server/contact.js';
import { handleMark } from './server/mark.js';
import { handleCommand } from './server/command.js';
import { handleTranslate } from './server/translate.js';

// In development, answer /api/* the same way the Vercel functions and the Docker server do.
// Put GROQ_API_KEY in a .env file to try the AI features locally.
function localApi(env) {
  const routes = { '/api/intent': handleIntent, '/api/paper': handlePaper, '/api/mark': handleMark, '/api/command': handleCommand, '/api/translate': handleTranslate, '/api/contact': handleContact };
  return {
    name: 'awaaz-local-api',
    configureServer(server) {
      for (const [path, handle] of Object.entries(routes)) {
        server.middlewares.use(path, async (req, res) => {
          let raw = '';
          for await (const chunk of req) raw += chunk;
          let body = null;
          try {
            body = raw ? JSON.parse(raw) : null;
          } catch {
            body = null;
          }
          const out = await handle(req.method, body, env);
          res.statusCode = out.status;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(out.body));
        });
      }
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = { ...process.env, ...loadEnv(mode, process.cwd(), '') };
  return {
    plugins: [react(), localApi(env)],
    server: { port: 5173 },
    test: { environment: 'node' },
  };
});
