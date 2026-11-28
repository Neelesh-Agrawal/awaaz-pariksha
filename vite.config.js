import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { handleIntent } from './server/intent.js';

// In development, answer /api/intent the same way the Vercel function and the Docker server do.
// Put GROQ_API_KEY in a .env file to try the AI helper locally.
function intentApi(env) {
  return {
    name: 'awaaz-intent-api',
    configureServer(server) {
      server.middlewares.use('/api/intent', async (req, res) => {
        let raw = '';
        for await (const chunk of req) raw += chunk;
        let body = null;
        try {
          body = raw ? JSON.parse(raw) : null;
        } catch {
          body = null;
        }
        const out = await handleIntent(req.method, body, env);
        res.statusCode = out.status;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(out.body));
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = { ...process.env, ...loadEnv(mode, process.cwd(), '') };
  return {
    plugins: [react(), intentApi(env)],
    server: { port: 5173 },
    test: { environment: 'node' },
  };
});
