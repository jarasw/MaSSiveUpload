// Proceso principal de MaSSive Upload (Electron).
// Mantiene la ventana, guarda datos en JSON local, sirve archivos multimedia
// y hace de puente con el CLI de Claude Code (usa tu plan, no la API de pago).
const { app, BrowserWindow, ipcMain, protocol, net, shell, dialog, clipboard, screen, Tray, Menu, nativeImage } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const store = require('./store.cjs');
const updater = require('./updater.cjs');
const claude = require('./claude.cjs');
const secrets = require('./secrets.cjs');
const ai = require('./ai.cjs');
const publish = require('./publish.cjs');
const guided = require('./guided.cjs');
const feeds = require('./feeds.cjs');
const listening = require('./listening.cjs');
const scope = require('./scope.cjs');
const backup = require('./backup.cjs');

/** Si al arrancar los datos estaban dañados: qué se apartó y qué copia se recuperó. */
let recovery = null;

const isDev = !!process.env.VITE_DEV_SERVER_URL;

// Esquema propio para mostrar vídeos/imágenes locales guardados (soporta streaming y seek).
protocol.registerSchemesAsPrivileged([
  { scheme: 'media', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, bypassCSP: true, corsEnabled: true } },
]);

// Una sola instancia de la app.
// La autoprueba usa su propia carpeta de datos: no toca tus datos y puede correr con la app abierta.
if (process.env.MSU_SELFTEST || process.env.MSU_USERDATA) app.setPath('userData', process.env.MSU_USERDATA || path.join(require('node:os').tmpdir(), 'msu-selftest-data'));

if (!app.requestSingleInstanceLock()) {
  app.quit();
}
// Instalada: mismo identificador que el acceso directo, para que los avisos de Windows salgan con su nombre e icono.
if (app.isPackaged && process.platform === 'win32') app.setAppUserModelId('com.massiveupload.app');

let win = null;
let tray = null;
let quitting = false;
const startHidden = process.argv.includes('--hidden');
const ICON = path.join(__dirname, '..', 'build', 'icon.png');

// Si está activado, al cerrar la ventana la app sigue en la bandeja del sistema
// para poder publicar a la hora programada.
const runInBackground = () => (store.get('settings') || {}).runInBackground !== false;

function createWindow() {
  const { width, height } = screen.getPrimaryDisplay().workAreaSize;
  win = new BrowserWindow({
    width: Math.min(1480, Math.round(width * 0.92)),
    height: Math.min(940, Math.round(height * 0.92)),
    minWidth: 720,
    minHeight: 520,
    backgroundColor: '#0e0f13',
    title: 'MaSSive Upload',
    show: false,
    autoHideMenuBar: true,
    icon: ICON,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
      backgroundThrottling: true,
    },
  });

  win.once('ready-to-show', () => { if (!startHidden) win.show(); });

  win.on('close', (e) => {
    if (quitting || !runInBackground()) return;
    e.preventDefault();
    win.hide();
    if (!store.get('trayHintShown')) {
      store.set('trayHintShown', true);
      tray?.displayBalloon({ iconType: 'info', title: 'MaSSive Upload sigue activo', content: 'Publicará a la hora programada. Ábrelo o ciérralo desde el icono de la bandeja.' });
    }
  });

  // Enlaces externos siempre en el navegador del sistema.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  // Autodiagnóstico: MSU_SELFTEST=1 arranca, comprueba la interfaz y cierra.
  if (process.env.MSU_SELFTEST) {
    win.webContents.on('console-message', (e) => console.log('[renderer]', e.level, e.message));
    win.webContents.on('render-process-gone', (_e, d) => console.log('[gone]', JSON.stringify(d)));
    win.webContents.on('did-finish-load', () => {
      setTimeout(async () => {
        const probe = 'media://local/' + encodeURIComponent(path.join(__dirname, '..', 'build', 'icon.png'));
        const out = await win.webContents.executeJavaScript(`(async () => {
          const r = await fetch(${JSON.stringify(probe)}).then((r) => r.status + ' ' + r.headers.get('access-control-allow-origin')).catch((e) => 'ERR ' + e.message);
          return JSON.stringify({ desktop: !!window.msu, media: r, text: document.body.innerText.slice(0, 80) });
        })()`);
        const st = await claude.status();
        const acc = await win.webContents.executeJavaScript('window.msu.accounts.list().then(JSON.stringify)');
        const svg = (n) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350"><rect width="100%" height="100%" fill="hsl(${n * 90},70%,50%)"/></svg>`);
        const pdf = await require('./pdf.cjs').imagesToPdf([1, 2, 3].map((n) => ({ url: svg(n), width: 1080, height: 1350 })));
        const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
        console.log('[selftest]', out, JSON.stringify(st));
        console.log('[selftest] accounts', acc);
        console.log('[selftest] pdf', pdf.subarray(0, 5).toString(), 'pages', pages, 'tray', !!tray);
        // App instalada: no lleva las páginas de prueba (tests/), así que se comprueba lo esencial y se cierra.
        if (app.isPackaged) {
          const welcome = await win.webContents.executeJavaScript(`(async () => {
            const w = document.querySelector('.welcome h1')?.textContent?.trim() || null;
            [...document.querySelectorAll('.welcome button')].find((b) => b.textContent.trim() === 'Saltar')?.click();
            await new Promise((r) => setTimeout(r, 500));
            return { shown: w, closed: !document.querySelector('.welcome') };
          })()`);
          const aiCfg = await win.webContents.executeJavaScript('window.msu.ai.config()');
          const views = await win.webContents.executeJavaScript(`(async () => {
            const seen = [];
            for (const n of ['1', '3', '9']) {
              document.dispatchEvent(new KeyboardEvent('keydown', { key: n, ctrlKey: true, bubbles: true }));
              await new Promise((r) => setTimeout(r, 900));
              seen.push(document.querySelector('h1')?.textContent?.trim());
            }
            return seen;
          })()`);
          const listen = await win.webContents.executeJavaScript(`window.msu.listen.search('news', 'Electron').then((r) => ({ ok: r.ok, n: r.ok ? r.value.length : 0, error: r.ok ? undefined : r.error }))`).catch((e) => ({ ok: false, error: String(e) }));
          const version = await win.webContents.executeJavaScript('window.msu.sys.version()');
          console.log('[selftest] packaged', JSON.stringify({ welcome, ai: aiCfg.provider, views, listen, version, userData: app.getPath('userData'), en: fs.existsSync(path.join(__dirname, '..', 'dist')) }));
          app.quit();
          return;
        }
        // Subida guiada contra una página local que imita el selector de archivos de una red.
        const testFile = path.join(__dirname, '..', 'build', 'icon.png');
        const gwin = () => BrowserWindow.getAllWindows().find((w) => w.getTitle().includes('Subida guiada'));
        const testUrl = pathToFileURL(path.join(__dirname, '..', 'tests', 'guided-test.html')).href;
        await guided.open({ platform: 'x', postId: 't', projectId: 'selftestA', projectName: 'Proyecto A', projectColor: '#ff5c8a', text: 'hola', fields: [{ label: 'Texto', value: 'hola' }], files: [testFile, testFile], kinds: 'image', testUrl });
        // La misma red en otro proyecto: otra ventana y otra sesión, sin cerrar la primera.
        await guided.open({ platform: 'x', postId: 't', projectId: 'selftestB', projectName: 'Proyecto B', text: 'hola', fields: [{ label: 'Texto', value: 'hola' }], files: [], kinds: 'image', testUrl });
        await new Promise((r) => setTimeout(r, 4000));
        const gs = BrowserWindow.getAllWindows().filter((w) => w.getTitle().includes('Subida guiada'));
        const g = gs.find((w) => w.getTitle().includes('Proyecto A'));
        const gB = gs.find((w) => w.getTitle().includes('Proyecto B'));
        const direct = await g.webContents.executeJavaScript('document.getElementById("out1").textContent');
        const banner = await g.webContents.executeJavaScript('!!document.getElementById("msu-bar")');
        const pj = await g.webContents.executeJavaScript('document.getElementById("msu-bar").shadowRoot.getElementById("pj")?.textContent');
        console.log('[selftest] projects: windows', gs.length, '| separate sessions:', !!gB && g.webContents.session !== gB.webContents.session, '| banner:', pj,
          '| partitions:', guided.partitionFor('selftestA', 'x'), guided.partitionFor('selftestB', 'x'));
        gs.forEach((w) => w.destroy());
        await guided.open({ platform: 'instagram', postId: 't', text: 'hola', fields: [{ label: 'Texto', value: 'hola' }], files: [testFile], kinds: 'image', testUrl: pathToFileURL(path.join(__dirname, '..', 'tests', 'guided-test.html')).href });
        const g2 = gwin();
        await new Promise((r) => setTimeout(r, 1500));
        // El campo directo se rellena solo; probamos además el caso del botón que abre el selector.
        await g2.webContents.executeJavaScript('document.getElementById("btn").click()', true);
        await new Promise((r) => setTimeout(r, 1500));
        const viaChooser = await g2.webContents.executeJavaScript('document.getElementById("out2").textContent');
        g2.destroy();
        console.log('[selftest] guided direct:', direct, '| chooser:', viaChooser, '| banner:', banner);
        // Cola de subida: al marcar una como publicada se cierra su ventana.
        await guided.open({ platform: 'x', postId: 'q1', projectId: 'selftestA', text: 'cola', fields: [{ label: 'Texto', value: 'cola' }], files: [], kinds: 'image', testUrl });
        const before = BrowserWindow.getAllWindows().filter((w) => w.getTitle().includes('Subida guiada')).length;
        const closed = guided.close('selftestA', 'q1', 'x');
        await new Promise((r) => setTimeout(r, 400));
        const after = BrowserWindow.getAllWindows().filter((w) => !w.isDestroyed() && w.getTitle().includes('Subida guiada')).length;
        console.log('[selftest] queue close:', closed, '| windows', before, '->', after);
        const rep = await htmlToPdf('<!DOCTYPE html><html><head><meta charset="utf-8"></head><body><div class="report-doc"><h1>Informe de resultados · Prueba</h1><table><tr><td>Instagram</td><td>12,3 %</td></tr></table>' + '<p>Párrafo de prueba con acentos: ñ á é.</p>'.repeat(120) + '</div></body></html>');
        if (process.env.MSU_SELFTEST_CLAUDE) {
          // Captura falsa de estadísticas → Claude la lee por el mismo camino que la app (solo si se pide: gasta del plan).
          const shot = new BrowserWindow({ show: false, width: 420, height: 520, webPreferences: { sandbox: true, javascript: false } });
          await shot.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent('<body style="font:18px Segoe UI;background:#000;color:#fff;padding:24px"><h3>Estadísticas de la publicación</h3><p>Visualizaciones<br><b>12,3 mil</b></p><p>Cuentas alcanzadas<br><b>8.450</b></p><p>Me gusta 532 · Comentarios 41</p><p>Compartidos 17 · Guardados 88</p><p>Seguidores 23</p></body>'));
          await new Promise((r) => setTimeout(r, 500));
          const png = path.join(app.getPath('temp'), 'msu-selftest-stats.png');
          fs.writeFileSync(png, (await shot.webContents.capturePage()).toPNG());
          shot.destroy();
          const read = await new Promise((resolve) => claude.ask({ id: 'selftest-shot', model: 'sonnet', web: false, files: [png],
            prompt: `Mira la imagen ${png} con la herramienta Read: es una captura de las estadísticas de una publicación de Instagram. Extrae las cifras con claves views, reach, likes, comments, shares, saves, follows. Convierte abreviaturas a número entero. Devuelve SOLO JSON.` },
            (e) => { if (e.type === 'done') resolve(e.error || e.text); }));
          console.log('[selftest] claude screenshot', String(read).replace(/\s+/g, ' ').slice(0, 300));
        }
        // Copias: estado, crear y listar desde la interfaz; y captura del panel en Ajustes.
        const bk = await win.webContents.executeJavaScript(`(async () => {
          const s = await window.msu.backups.status();
          const c = await window.msu.backups.create('manual');
          const l = await window.msu.backups.list();
          return JSON.stringify({ dir: !!s.dir, recovery: s.recovery, created: c.ok && !!c.value, count: l.ok ? l.value.length : -1, first: l.ok && l.value[0] && l.value[0].label });
        })()`);
        console.log('[selftest] backups', bk);
        await win.webContents.executeJavaScript(`[...document.querySelectorAll('.nav-item')].find((b) => b.textContent.includes('Ajustes')).click()`);
        await new Promise((r) => setTimeout(r, 1500));
        await win.webContents.executeJavaScript(`[...document.querySelectorAll('.view-tabs button')].find((b) => b.textContent.includes('Copias'))?.click()`);
        await new Promise((r) => setTimeout(r, 500));
        const navOk = await win.webContents.executeJavaScript(`(() => ({ groups: document.querySelectorAll('.nav-group, .nav-group-icon').length, tabs: document.querySelectorAll('.view-tabs button').length }))()`);
        console.log('[selftest] nav', JSON.stringify(navOk));
        // Escucha social (fuente abierta, a través del puente de la app) y bandeja de entrada.
        const listen = await win.webContents.executeJavaScript(`window.msu.listen.search('hn', 'electron').then((r) => ({ ok: r.ok, n: r.ok ? r.value.length : 0, error: r.ok ? undefined : r.error }))`).catch((e) => ({ ok: false, error: String(e) }));
        const inbox = await win.webContents.executeJavaScript(`typeof window.msu.guided.page === 'function'`);
        console.log('[selftest] listen', JSON.stringify(listen), '| inbox', inbox);
        await win.webContents.executeJavaScript(`(() => { const h = [...document.querySelectorAll('.card-title')].find((x) => x.textContent.includes('Copias de seguridad')); h && h.scrollIntoView(); return !!h; })()`);
        await new Promise((r) => setTimeout(r, 500));
        const shotFile = path.join(app.getPath('temp'), 'msu-selftest-copias.png');
        fs.writeFileSync(shotFile, (await win.webContents.capturePage()).toPNG());
        console.log('[selftest] backups screenshot', shotFile);
        // Propuesta con muchas miniaturas: más de lo que cabe en una data: URL.
        const icon = 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, '..', 'build', 'icon.png')).toString('base64');
        const big = await htmlToPdf('<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>' + Array.from({ length: 120 }, (_, i) => `<div style="page-break-inside:avoid"><b>A${i + 1}</b> Publicación de prueba<br><img src="${icon}" width="120"></div>`).join('') + '</body></html>');
        console.log('[selftest] proposal pdf', big.slice(0, 5).toString(), 'bytes', big.length, 'html', Math.round(icon.length * 120 / 1024) + ' KB');
        // Recorte en la app de escritorio: leer un archivo local (media://), recortarlo y guardarlo.
        const crop = await win.webContents.executeJavaScript(`(async () => {
          const src = ${JSON.stringify(path.join(__dirname, '..', 'build', 'icon.png'))};
          const url = 'media://local/' + encodeURIComponent(src);
          const bmp = await createImageBitmap(await (await fetch(url)).blob());
          const c = document.createElement('canvas'); c.width = Math.round(bmp.width * 0.8); c.height = bmp.height;
          c.getContext('2d').drawImage(bmp, Math.round(bmp.width * 0.1), 0, c.width, c.height, 0, 0, c.width, c.height);
          const saved = await window.msu.sys.saveImage(c.toDataURL('image/jpeg', 0.9), 'icon-4x5.jpg');
          return JSON.stringify({ from: bmp.width + 'x' + bmp.height, to: c.width + 'x' + c.height, saved: !!saved && saved.size > 0 });
        })()`).catch((e) => 'ERROR ' + e.message);
        console.log('[selftest] crop', crop);
        console.log('[selftest] report pdf', rep.subarray(0, 5).toString(), 'pages', (rep.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length, 'bytes', rep.length);
        app.quit();
      }, 2500);
    });
  }

  if (isDev) win.loadURL(process.env.VITE_DEV_SERVER_URL);
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
}

app.on('second-instance', () => showWindow());

app.whenReady().then(() => {
  protocol.handle('media', async (request) => {
    // media://local/<ruta codificada>
    const encoded = request.url.slice('media://local/'.length);
    const filePath = decodeURIComponent(encoded);
    if (!fs.existsSync(filePath)) return new Response('Not found', { status: 404 });
    const res = await net.fetch(pathToFileURL(filePath).toString(), { headers: request.headers });
    const headers = new Headers(res.headers);
    // Permite dibujar fotogramas en canvas (miniaturas) sin "contaminar" el lienzo.
    headers.set('Access-Control-Allow-Origin', '*');
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
  });

  const loaded = store.init(app.getPath('userData'));
  backup.init(app.getPath('userData'));
  if (loaded.status === 'damaged') recovery = { damagedFile: loaded.damagedFile, restored: backup.recoverLatest() };
  // Copia diaria al arrancar y, si la app sigue abierta, cada 3 horas se comprueba si toca.
  try { backup.daily(); } catch (e) { console.error('[copias]', e); }
  setInterval(() => { try { backup.daily(); } catch { /* reintento en la próxima */ } }, 3 * 3600_000);
  secrets.init(app.getPath('userData'));
  claude.init(app.getPath('userData'));
  ai.init(secrets);
  registerIpc();
  publish.register();
  createWindow();
  createTray();
  startScheduler();
  // Actualizaciones: busca al abrir y cada 6 h; antes de instalar hace una copia de tus datos.
  updater.init({
    enabled: (store.get('settings') || {}).autoUpdate !== false,
    send: (st) => { if (win && !win.isDestroyed()) win.webContents.send('update:status', st); },
    beforeInstall: () => backup.create('antes-de-actualizar'),
  });
});

app.on('before-quit', () => { quitting = true; updater.onQuit(); });
// Guarda ya lo que estuviera pendiente (los cambios se agrupan 250 ms antes de escribirse).
app.on('will-quit', () => { try { store.flush(); } catch { /* sin datos cargados */ } });

function showWindow() {
  if (!win || win.isDestroyed()) createWindow();
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

function createTray() {
  const img = nativeImage.createFromPath(ICON).resize({ width: 16, height: 16, quality: 'best' });
  tray = new Tray(img);
  tray.setToolTip('MaSSive Upload');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Abrir MaSSive Upload', click: showWindow },
    { type: 'separator' },
    { label: 'Salir', click: () => { quitting = true; app.quit(); } },
  ]));
  tray.on('click', showWindow);
}

app.on('window-all-closed', () => {
  ai.cancelAll();
  app.quit();
});

function registerIpc() {
  // --- Datos locales ---
  ipcMain.handle('store:get', (_e, key) => store.get(key));
  ipcMain.handle('store:set', (_e, key, value) => store.set(key, value));

  // --- Utilidades del sistema ---
  ipcMain.handle('sys:openExternal', (_e, url) => {
    if (typeof url === 'string' && /^https?:\/\//.test(url)) return shell.openExternal(url);
  });
  ipcMain.handle('sys:copy', (_e, text) => clipboard.writeText(String(text ?? '')));
  ipcMain.handle('sys:showInFolder', (_e, p) => shell.showItemInFolder(p));
  ipcMain.handle('sys:pickFiles', async (_e, opts) => {
    const res = await dialog.showOpenDialog(win, {
      properties: ['openFile', ...(opts?.multi ? ['multiSelections'] : [])],
      filters: opts?.filters ?? [
        { name: 'Multimedia', extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'mp4', 'mov', 'webm', 'm4v'] },
      ],
    });
    if (res.canceled) return [];
    return res.filePaths.map((p) => ({ path: p, name: path.basename(p), size: fs.statSync(p).size }));
  });
  ipcMain.handle('sys:fileExists', (_e, p) => typeof p === 'string' && fs.existsSync(p));
  ipcMain.handle('sys:version', () => ({ version: app.getVersion(), packaged: app.isPackaged }));
  ipcMain.handle('update:status', () => updater.status());
  ipcMain.handle('update:check', () => updater.check());
  ipcMain.handle('update:install', () => updater.install());
  ipcMain.handle('update:setEnabled', (_e, on) => updater.setEnabled(!!on));
  ipcMain.handle('sys:getAutoStart', () => app.getLoginItemSettings().openAtLogin);
  ipcMain.handle('sys:setAutoStart', (_e, on) => {
    app.setLoginItemSettings({ openAtLogin: !!on, args: ['--hidden'] });
    return app.getLoginItemSettings().openAtLogin;
  });
  ipcMain.handle('sys:focus', () => showWindow());

  // --- Subida guiada ---
  guided.setStatusListener((s) => { if (win && !win.isDestroyed()) win.webContents.send('guided:status', s); });
  const safe = (fn) => async (...a) => { try { return { ok: true, value: await fn(...a) }; } catch (e) { return { ok: false, error: String(e?.message || e) }; } };
  ipcMain.handle('guided:open', safe((_e, job) => guided.open(job)));
  ipcMain.handle('guided:close', safe((_e, projectId, postId, platform) => guided.close(projectId, postId, platform)));
  ipcMain.handle('guided:page', safe((_e, projectId, platform, url, label, projectName) => guided.page(projectId, platform, url, label, projectName)));
  ipcMain.handle('listen:search', safe((_e, source, query, opts) => listening.search(source, query, opts)));
  ipcMain.handle('guided:openInBrowser', safe((_e, platform, job) => guided.openInBrowser(platform, job)));
  // Las sesiones van por proyecto: cada proyecto tiene sus propias cuentas iniciadas.
  ipcMain.handle('guided:clearSession', safe((_e, projectId, platform) => guided.clearSession(projectId, platform)));
  ipcMain.handle('guided:sessions', safe((_e, projectId) => guided.sessions(projectId)));
  ipcMain.handle('guided:login', safe((_e, projectId, platform, projectName) => guided.login(projectId, platform, projectName)));
  ipcMain.handle('guided:legacyOwner', safe(() => scope.legacyOwner()));
  ipcMain.handle('guided:moveLegacy', safe((_e, projectId) => guided.moveLegacy(projectId)));
  ipcMain.handle('guided:forgetProject', safe(async (_e, projectId) => {
    await guided.forgetProject(projectId);
    secrets.clearProject(scope.clean(projectId));
    return true;
  }));
  ipcMain.handle('feeds:youtube', safe((_e, handle) => feeds.youtubeChannel(handle)));
  ipcMain.handle('feeds:profile', safe((_e, projectId, platform, handle) => feeds.profile(projectId, platform, handle)));
  ipcMain.handle('sys:exportPackage', async (_e, payload) => exportPackage(payload));
  // Guarda una imagen generada (portadas, láminas) en la carpeta de datos de la app.
  ipcMain.handle('sys:saveImage', (_e, dataUrl, name) => {
    const m = /^data:image\/(png|jpeg|webp);base64,(.+)$/.exec(String(dataUrl));
    if (!m) throw new Error('Imagen no válida');
    const dir = path.join(app.getPath('userData'), 'generadas');
    fs.mkdirSync(dir, { recursive: true });
    const safe = String(name || 'imagen').replace(/[^\w.-]+/g, '-').slice(0, 60);
    const file = path.join(dir, `${Date.now().toString(36)}-${safe}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`);
    const buf = Buffer.from(m[2], 'base64');
    fs.writeFileSync(file, buf);
    return { path: file, size: buf.length };
  });

  // Informes: HTML → PDF con el propio Chromium (sin servicios externos).
  ipcMain.handle('sys:exportPdf', async (_e, html, name) => {
    const safeName = String(name || 'informe').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 120);
    const res = await dialog.showSaveDialog(win, { title: 'Guardar informe en PDF', defaultPath: path.join(app.getPath('documents'), `${safeName}.pdf`), filters: [{ name: 'PDF', extensions: ['pdf'] }] });
    if (res.canceled || !res.filePath) return null;
    fs.writeFileSync(res.filePath, await htmlToPdf(html));
    shell.openPath(res.filePath);
    return res.filePath;
  });

  // --- Copias de seguridad ---
  ipcMain.handle('backups:status', () => ({ recovery, dir: backup.dir(), extraDir: store.get('backupExtraDir') || null, extraOk: !!backup.extraDir() }));
  ipcMain.handle('backups:list', safe(() => backup.list()));
  ipcMain.handle('backups:create', safe((_e, reason) => backup.create(reason || 'manual')));
  ipcMain.handle('backups:openFolder', () => shell.openPath(backup.dir()));
  ipcMain.handle('backups:chooseExtra', safe(async () => {
    const res = await dialog.showOpenDialog(win, { title: 'Carpeta para duplicar tus copias (por ejemplo, OneDrive o Google Drive)', properties: ['openDirectory', 'createDirectory'] });
    if (res.canceled || !res.filePaths[0]) return null;
    store.set('backupExtraDir', res.filePaths[0]);
    backup.create('manual');
    return res.filePaths[0];
  }));
  ipcMain.handle('backups:clearExtra', safe(() => { store.set('backupExtraDir', null); return true; }));
  ipcMain.handle('backups:export', safe(async () => {
    const d = new Date();
    const res = await dialog.showSaveDialog(win, { title: 'Guardar copia completa', defaultPath: path.join(app.getPath('documents'), `MaSSive Upload copia ${d.toISOString().slice(0, 10)}.json`), filters: [{ name: 'Copia de MaSSive Upload', extensions: ['json'] }] });
    if (res.canceled || !res.filePath) return null;
    return backup.exportTo(res.filePath);
  }));
  ipcMain.handle('backups:pickFile', safe(async () => {
    const res = await dialog.showOpenDialog(win, { title: 'Elige una copia de MaSSive Upload', properties: ['openFile'], filters: [{ name: 'Copia de MaSSive Upload', extensions: ['json'] }] });
    if (res.canceled || !res.filePaths[0]) return null;
    return { file: res.filePaths[0], ...backup.summary(backup.load(res.filePaths[0])) };
  }));
  // Restaurar: se bloquean las escrituras de la interfaz (tiene datos viejos) y se recarga con los restaurados.
  ipcMain.handle('backups:restore', safe((_e, nameOrFile) => {
    store.lock(true);
    try {
      const sum = backup.restore(String(nameOrFile));
      win.webContents.once('did-finish-load', () => store.lock(false));
      setTimeout(() => { if (!win.isDestroyed()) win.webContents.reload(); }, 400);
      return sum;
    } catch (e) {
      store.lock(false);
      throw e;
    }
  }));

  // --- Inteligencia artificial: Claude (tu plan), ChatGPT (Codex), Gemini (clave gratuita) o IA local (ai.cjs) ---
  ipcMain.handle('claude:status', () => ai.status());
  ipcMain.handle('claude:ask', (e, req) => ai.ask(req, (evt) => {
    if (!e.sender.isDestroyed()) e.sender.send('claude:event', evt);
  }));
  ipcMain.handle('claude:cancel', (_e, id) => ai.cancel(id));
  ipcMain.handle('claude:setPath', (_e, p) => claude.setPath(p));
  ipcMain.handle('ai:config', () => ai.config());
  ipcMain.handle('ai:setConfig', (_e, patch) => ai.setConfig(patch && typeof patch === 'object' ? patch : {}));
  ipcMain.handle('ai:statusOf', (_e, p) => ai.statusOf(String(p)));
  ipcMain.handle('ai:detect', () => ai.detect());
  ipcMain.handle('ai:models', (_e, p) => ai.models(String(p)));
  ipcMain.handle('ai:test', (_e, p) => ai.test(String(p)));
  ipcMain.handle('ai:login', (_e, p) => ai.login(String(p)));
}

/** Convierte HTML en PDF en una ventana oculta, sin JavaScript (el contenido solo se dibuja). */
async function htmlToPdf(html) {
  const pdfWin = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false, contextIsolation: true, nodeIntegration: false } });
  // Archivo temporal en vez de data: URL (las propuestas llevan miniaturas y una URL tiene límite de tamaño).
  const tmp = path.join(app.getPath('temp'), `msu-pdf-${Date.now()}-${Math.random().toString(36).slice(2)}.html`);
  try {
    fs.writeFileSync(tmp, String(html), 'utf8');
    await pdfWin.loadFile(tmp);
    return await pdfWin.webContents.printToPDF({ printBackground: true, pageSize: 'A4', margins: { top: 0.6, bottom: 0.6, left: 0.6, right: 0.6 } });
  } finally {
    pdfWin.destroy();
    fs.rm(tmp, { force: true }, () => {});
  }
}

// Exporta un paquete por red: carpeta con textos listos y copia de los archivos.
async function exportPackage({ postId, items }) {
  const res = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'], title: 'Elige dónde exportar el paquete' });
  if (res.canceled || !res.filePaths[0]) return null;
  const root = path.join(res.filePaths[0], `massive-upload-${postId}`);
  fs.mkdirSync(root, { recursive: true });
  for (const item of items) {
    const dir = path.join(root, item.platform);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'texto.txt'), item.text ?? '', 'utf8');
    item.files.forEach((f, i) => {
      if (f && fs.existsSync(f)) {
        const ext = path.extname(f);
        fs.copyFileSync(f, path.join(dir, `${String(i + 1).padStart(2, '0')}${ext}`));
      }
    });
  }
  shell.openPath(root);
  return root;
}

// Comprueba cada minuto si hay publicaciones programadas que vencen y avisa a la interfaz.
function startScheduler() {
  setInterval(() => {
    if (win && !win.isDestroyed()) win.webContents.send('scheduler:tick', Date.now());
  }, 60_000);
}
