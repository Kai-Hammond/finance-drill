import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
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
