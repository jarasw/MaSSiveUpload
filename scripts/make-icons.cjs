// Genera los iconos PNG de la app a partir de un SVG (se ejecuta una vez: npx electron scripts/make-icons.cjs)
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const svg = (s) => `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 64 64">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7c5cff"/><stop offset="1" stop-color="#ff5c8a"/></linearGradient></defs>
<rect x="2" y="2" width="60" height="60" rx="15" fill="url(#g)"/>
<path d="M15 46V19l9 0 8 13 8-13h9v27h-8V31l-9 13-9-13v15z" fill="#fff"/></svg>`;

app.whenReady().then(async () => {
  const out = path.join(__dirname, '..', 'build');
  fs.mkdirSync(out, { recursive: true });
  for (const [name, size] of [['icon.png', 256]]) {
    const win = new BrowserWindow({ width: size, height: size, show: false, frame: false, transparent: true, webPreferences: { offscreen: true } });
    await win.loadURL('data:text/html,' + encodeURIComponent(`<html><body style="margin:0;background:transparent">${svg(size)}</body></html>`));
    await new Promise((r) => setTimeout(r, 300));
    const img = await win.webContents.capturePage({ x: 0, y: 0, width: size, height: size });
    fs.writeFileSync(path.join(out, name), img.resize({ width: size, height: size }).toPNG());
    win.destroy();
  }
  console.log('iconos creados');
  app.quit();
});
