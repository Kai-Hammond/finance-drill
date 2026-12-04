import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Serve /api/grade from the Vite dev server so `npm run dev` works without the Vercel CLI.
 * Reads server-only vars (GEMINI_API_KEY, ALLOWED_EMAILS, ...) from .env.local; they never reach the bundle.
 */
function devApi(): Plugin {
  return {
    name: 'dev-api',
    apply: 'serve',
    configureServer(server) {
      const env = loadEnv(server.config.mode, process.cwd(), '');
      server.middlewares.use('/api/grade', async (req, res) => {
        try {
          const chunks: Buffer[] = [];
          for await (const c of req) chunks.push(c as Buffer);
          const headers = new Headers();
          for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
          const request = new Request(`http://localhost/api/grade`, {
            method: req.method,
            headers,
            body: req.method === 'POST' ? Buffer.concat(chunks) : undefined,
          });
          const { handleGrade } = (await server.ssrLoadModule('/server/grade.ts')) as typeof import('./server/grade');
          const out = await handleGrade(request, env);
          res.statusCode = out.status;
          out.headers.forEach((v, k) => res.setHeader(k, v));
          res.end(await out.text());
        } catch (e) {
          console.error(e);
          res.statusCode = 500;
          res.end('{"error":"dev api crashed"}');
        }
      });
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), devApi()],
  server: { port: 5173, strictPort: true },
  build: {
    // HyperFormula is ~800 kB minified (~200 kB gzipped); it gets its own cached chunk.
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks: { react: ['react', 'react-dom'], katex: ['katex'], hyperformula: ['hyperformula'] },
      },
    },
  },
});
