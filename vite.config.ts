import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// `vercel dev` serves the /api functions; plain `vite` does not.
export default defineConfig({
  plugins: [react()],
  server: { port: 5173 },
});
