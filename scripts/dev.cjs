// Arranca Vite y luego Electron apuntando al servidor de desarrollo.
// Si cambia un archivo del proceso principal (electron/*.cjs), reinicia Electron solo.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');

(async () => {
  const { createServer } = await import('vite');
  const server = await createServer({ configFile: path.join(root, 'vite.config.ts') });
  await server.listen();
  const url = server.resolvedUrls.local[0];
  console.log('Vite listo en', url);
  const electron = require('electron');

  let child = null;
  let restarting = false;
  const start = () => {
    child = spawn(electron, ['.'], { cwd: root, stdio: 'inherit', env: { ...process.env, VITE_DEV_SERVER_URL: url } });
    child.on('close', async () => {
      if (restarting) { restarting = false; start(); return; }
      await server.close();
      process.exit(0);
    });
  };
  start();

  let timer = null;
  fs.watch(path.join(root, 'electron'), { recursive: true }, (_ev, file) => {
    if (!file || !/\.cjs$/.test(file)) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      console.log(`[dev] Cambió ${file}: reiniciando Electron…`);
      restarting = true;
      child.kill();
    }, 300);
  });
})();
