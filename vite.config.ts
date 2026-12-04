import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Serve /api/grade and /api/bank from the Vite dev server so `npm run dev` works without the Vercel CLI.
 * Reads server-only vars (GEMINI_API_KEY, GOOGLE_SERVICE_ACCOUNT_JSON, ...) from .env.local; they never reach the bundle.
 */
function devApi(): Plugin {
  return {
    name: 'dev-api',
    apply: 'serve',
    configureServer(server) {
      const env = loadEnv(server.config.mode, process.cwd(), '');
      const routes: Record<string, [string, string]> = { '/api/grade': ['/server/grade.ts', 'handleGrade'], '/api/bank': ['/server/bank.ts', 'handleBank'] };
      server.middlewares.use(async (req, res, nextMw) => {
        const route = routes[(req.url ?? '').split('?')[0]];
        if (!route) return nextMw();
        try {
          const chunks: Buffer[] = [];
          for await (const c of req) chunks.push(c as Buffer);
          const headers = new Headers();
          for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
          const request = new Request(`http://localhost${req.url}`, {
            method: req.method,
            headers,
            body: req.method === 'POST' ? Buffer.concat(chunks) : undefined,
          });
          const mod = (await server.ssrLoadModule(route[0])) as Record<string, (r: Request, e: Record<string, string>) => Promise<Response>>;
          const out = await mod[route[1]](request, env);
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
