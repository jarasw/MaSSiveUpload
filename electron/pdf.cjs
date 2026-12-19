// Convierte una lista de imágenes en un PDF (una imagen por página) con el motor de
// impresión de Chromium. Se usa para los carruseles de documento de LinkedIn.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { BrowserWindow } = require('electron');

async function imagesToPdf(images) {
  const first = images[0];
  const ratio = first?.width && first?.height ? first.width / first.height : 0.8;
  const W = 1080;
  const H = Math.round(W / ratio);
  const src = (m) => (m.path && fs.existsSync(m.path) ? pathToFileURL(m.path).href : m.url);
  const html = `<!doctype html><meta charset="utf-8"><style>
    @page { size: ${W}px ${H}px; margin: 0 }
    html, body { margin: 0; padding: 0; background: #fff }
    .p { width: ${W}px; height: ${H}px; page-break-after: always; display: flex; align-items: center; justify-content: center; overflow: hidden; background: #fff }
    .p:last-child { page-break-after: auto }
    img { width: 100%; height: 100%; object-fit: cover }
  </style>${images.map((m) => `<div class="p"><img src="${src(m)}"></div>`).join('')}`;

  const tmp = path.join(os.tmpdir(), `msu-doc-${Date.now()}.html`);
  fs.writeFileSync(tmp, html, 'utf8');
  const win = new BrowserWindow({ show: false, webPreferences: { sandbox: true, offscreen: true } });
  try {
    await win.loadFile(tmp);
    await win.webContents.executeJavaScript(`Promise.all([...document.images].map(i => i.complete ? 1 : new Promise(r => { i.onload = i.onerror = r; })))`);
    return await win.webContents.printToPDF({ preferCSSPageSize: true, printBackground: true, margins: { top: 0, bottom: 0, left: 0, right: 0 } });
  } finally {
    win.destroy();
    fs.rm(tmp, () => {});
  }
}

module.exports = { imagesToPdf };
