import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// La política de seguridad (CSP) solo se inyecta en la versión compilada;
// en desarrollo Vite necesita scripts en línea para la recarga en caliente.
const csp: Plugin = {
  name: 'msu-csp',
  apply: 'build',
  transformIndexHtml: (html) =>
    html.replace(
      '<meta charset="UTF-8" />',
      `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="default-src 'self'; img-src 'self' data: blob: media:; media-src 'self' blob: media:; style-src 'self' 'unsafe-inline'; script-src 'self'; font-src 'self' data:" />`,
    ),
};

export default defineConfig({
  base: './',
  plugins: [react(), csp],
  server: { port: 5183, strictPort: false },
  build: { target: 'chrome130', outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 900 },
});
