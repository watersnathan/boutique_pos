import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// `netlify dev` proxies /api/* to the functions; plain `vite` does not.
export default defineConfig({
  plugins: [react()],
  server: { port: 5173 },
});
