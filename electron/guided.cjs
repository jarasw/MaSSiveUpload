// Subida guiada: abre la red social en una ventana propia (con tu sesión guardada),
// va directa a la página de subir y adjunta tus archivos automáticamente.
// Tú revisas y pulsas "Publicar" en la propia red. Sin APIs ni apps de desarrollador.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { BrowserWindow, session, screen, shell } = require('electron');
const { imagesToPdf } = require('./pdf.cjs');
const scope = require('./scope.cjs');

const enc = encodeURIComponent;

const NETS = {
  instagram: {
    name: 'Instagram',
    url: () => 'https://www.instagram.com/',
    hint: 'Pulsa "Crear" (+) y después "Seleccionar del ordenador": tus archivos se añadirán solos. Pega el texto con Ctrl+V.',
  },
  tiktok: {
    name: 'TikTok',
    url: () => 'https://www.tiktok.com/tiktokstudio/upload',
    hint: 'Tus archivos se añadirán solos. Pega la descripción con Ctrl+V.',
  },
  x: {
    name: 'X',
    url: (job) => `https://x.com/intent/post?text=${enc(job.text.slice(0, 4000))}`,
    hint: 'El texto ya está escrito y los archivos se añadirán solos.',
  },
  youtube: {
    name: 'YouTube',
    url: () => 'https://www.youtube.com/upload',
    hint: 'El vídeo se añadirá solo. Usa los botones para copiar título, descripción y etiquetas.',
  },
  linkedin: {
    name: 'LinkedIn',
    url: (job) => `https://www.linkedin.com/feed/?shareActive=true&text=${enc(job.text.slice(0, 3000))}`,
    hint: 'El texto ya está escrito. Pulsa el botón de foto/vídeo/documento: tus archivos se añadirán solos.',
  },
  bluesky: {
    name: 'Bluesky',
    url: (job) => `https://bsky.app/intent/compose?text=${enc(job.text.slice(0, 300))}`,
    hint: 'El texto ya está escrito. Pulsa el icono de imagen: tus archivos se añadirán solos.',
  },
  threads: {
    name: 'Threads',
    url: (job) => `https://www.threads.com/intent/post?text=${enc(job.text.slice(0, 500))}`,
    hint: 'El texto ya está escrito. Pulsa el icono de adjuntar: tus archivos se añadirán solos.',
  },
  facebook: {
    name: 'Facebook',
    url: () => 'https://www.facebook.com/',
    hint: 'Pulsa «¿Qué estás pensando?» y después «Foto/vídeo»: tus archivos se añadirán solos. Pega el texto con Ctrl+V.',
  },
  pinterest: {
    name: 'Pinterest',
    url: () => 'https://www.pinterest.com/pin-creation-tool/',
    hint: 'Tu imagen o vídeo se añadirá solo. Usa los botones para copiar título y descripción, y elige el tablero.',
  },
};

// Página de inicio de sesión y cookie que indica que la sesión está iniciada.
const LOGIN = {
  instagram: { url: 'https://www.instagram.com/accounts/login/', cookie: 'sessionid' },
  tiktok: { url: 'https://www.tiktok.com/login', cookie: 'sessionid' },
  x: { url: 'https://x.com/i/flow/login', cookie: 'auth_token' },
  youtube: { url: 'https://accounts.google.com/ServiceLogin?service=youtube&continue=https%3A%2F%2Fwww.youtube.com%2F', cookie: 'LOGIN_INFO' },
  linkedin: { url: 'https://www.linkedin.com/login', cookie: 'li_at' },
  threads: { url: 'https://www.threads.com/login', cookie: 'sessionid' },
  facebook: { url: 'https://www.facebook.com/login', cookie: 'c_user' },
  pinterest: { url: 'https://www.pinterest.com/login/', cookie: '_auth', value: '1' },
  // Bluesky guarda la sesión en el almacenamiento de la web, no en cookies.
  bluesky: { url: 'https://bsky.app/', storage: 'BSKY_STORAGE' },
};

const flagFile = () => path.join(require('electron').app.getPath('userData'), 'guided-logins.json');
function readFlags() { try { return JSON.parse(fs.readFileSync(flagFile(), 'utf8')); } catch { return {}; } }
const flagKey = (projectId, id) => `${scope.clean(projectId)}:${id}`;
function readFlag(projectId, id) {
  const f = readFlags();
  return f[flagKey(projectId, id)] ?? (scope.clean(projectId) === scope.legacyOwner() ? !!f[id] : false);
}
function setFlag(projectId, id, on) { const f = readFlags(); f[flagKey(projectId, id)] = on; try { fs.writeFileSync(flagFile(), JSON.stringify(f)); } catch {} }

/** Para redes que guardan la sesión en la web (Bluesky): mira dentro de la página abierta. */
async function storageLoggedIn(wc, key) {
  const js = `(() => { try { const s = JSON.parse(localStorage.getItem(${JSON.stringify(key)}) || 'null'); return !!(s && s.session && s.session.currentAccount); } catch { return false; } })()`;
  return wc.executeJavaScript(js).catch(() => false);
}

async function isLoggedIn(projectId, id, wc) {
  const L = LOGIN[id];
  if (!L) return false;
  if (L.storage) {
    if (wc && !wc.isDestroyed()) { const on = await storageLoggedIn(wc, L.storage); setFlag(projectId, id, on); return on; }
    return readFlag(projectId, id);
  }
  const cookies = await session.fromPartition(partitionFor(projectId, id)).cookies.get({ name: L.cookie }).catch(() => []);
  return cookies.some((c) => c.value && c.value !== '""' && (!L.value || c.value === L.value));
}

const windows = new Map();
let onStatus = () => {};

function cleanUserAgent(ua) {
  // Sin la marca "Electron" las redes muestran su web normal.
  return ua.replace(/\s?Electron\/\S+/i, '').replace(/\s?massive-upload\/\S+/i, '');
}

/** Cada proyecto guarda sus propias sesiones: las cuentas de un proyecto no se mezclan con las de otro. */
function partitionFor(projectId, id) {
  return scope.partition(projectId, id);
}

function prepareSession(projectId, id) {
  const ses = session.fromPartition(partitionFor(projectId, id));
  if (!ses.__msuReady) {
    ses.__msuReady = true;
    ses.setUserAgent(cleanUserAgent(ses.getUserAgent()));
    // Solo los permisos necesarios para subir contenido.
    ses.setPermissionRequestHandler((_wc, perm, cb) => cb(['clipboard-sanitized-write', 'clipboard-read', 'fullscreen'].includes(perm)));
  }
  return ses;
}

/** Elimina la sesión guardada de una red en un proyecto (cerrar sesión en MaSSive Upload). */
async function clearSession(projectId, id) {
  for (const [k, w] of windows) if (k.startsWith(`${scope.clean(projectId)}:`) && k.endsWith(`:${id}`) && !w.isDestroyed()) w.destroy();
  const ses = session.fromPartition(partitionFor(projectId, id));
  await ses.clearStorageData();
  await ses.clearCache();
  setFlag(projectId, id, false);
  return true;
}

/** Al borrar un proyecto se borran también sus sesiones. */
async function forgetProject(projectId) {
  for (const id of Object.keys(NETS)) await clearSession(projectId, id).catch(() => {});
  return true;
}

/**
 * Pasa las sesiones de antes de la separación (las que no tienen proyecto en su nombre) a otro proyecto.
 * Solo si ese proyecto aún no tiene ninguna sesión propia, para no ocultar nada.
 */
async function moveLegacy(targetId) {
  const target = scope.clean(targetId);
  if (target === scope.legacyOwner()) return true;
  const own = await sessions(target);
  if (Object.values(own).some(Boolean)) throw new Error('Ese proyecto ya tiene sesiones propias. Cierra sus sesiones antes de pasarle estas.');
  for (const w of windows.values()) if (!w.isDestroyed()) w.destroy();
  const old = scope.legacyOwner();
  const flags = readFlags();
  for (const id of Object.keys(NETS)) {
    const k = flagKey(old, id);
    if (k in flags) { flags[id] = flags[k]; delete flags[k]; }
  }
  try { fs.writeFileSync(flagFile(), JSON.stringify(flags)); } catch {}
  scope.setLegacyOwner(target);
  return true;
}

/** Carga inyectada en la página: barra flotante con botones de copiar y estado. */
function bannerScript(job, hint) {
  const data = JSON.stringify({ fields: job.fields, hint, name: NETS[job.platform].name, project: job.projectName || '', color: /^#[0-9a-f]{3,8}$/i.test(job.projectColor || '') ? job.projectColor : '#7c5cff' });
  return `(() => {
    const D = ${data};
    if (document.getElementById('msu-bar')) return;
    const bar = document.createElement('div');
    bar.id = 'msu-bar';
    bar.attachShadow({ mode: 'open' }).innerHTML = \`
      <style>
        :host { all: initial }
        .b { position: fixed; z-index: 2147483647; left: 50%; bottom: 18px; transform: translateX(-50%); max-width: min(760px, 94vw);
             background: #16171d; color: #eee; border: 2px solid var(--pc); border-radius: 14px; box-shadow: 0 10px 34px rgba(0,0,0,.45);
             font: 13px/1.4 'Segoe UI', system-ui, sans-serif; padding: 10px 12px; display: flex; flex-direction: column; gap: 8px }
        .t { display: flex; align-items: center; gap: 8px }
        .m { width: 20px; height: 20px; border-radius: 6px; background: linear-gradient(135deg,#7c5cff,#ff5c8a); color: #fff; font-weight: 800; display: grid; place-items: center; font-size: 12px }
        .s { color: #3ccf8e; font-weight: 600 }
        .h { color: #aab }
        .r { display: flex; flex-wrap: wrap; gap: 6px }
        button { all: unset; cursor: pointer; background: #262833; border: 1px solid #3a3d4a; border-radius: 8px; padding: 5px 10px; font-weight: 600 }
        button:hover { border-color: #7c5cff }
        .x { margin-left: auto; padding: 2px 8px; background: none; border: 0; color: #888 }
        .p { background: var(--pc); color: #fff; border-radius: 6px; padding: 1px 8px; font-weight: 700; font-size: 12px; white-space: nowrap }
        .min .h, .min .r { display: none }
      </style>
      <div class="b"><div class="t"><span class="m">M</span><b>Subida guiada · \${D.name}</b>\${D.project ? '<span class="p" id="pj"></span>' : ''}<span class="s" id="st"></span><button class="x" id="mn" title="Minimizar">–</button></div>
      <div class="h">\${D.hint}</div><div class="r" id="r"></div></div>\`;
    const root = bar.shadowRoot;
    root.querySelector('.b').style.setProperty('--pc', D.color);
    if (D.project) root.getElementById('pj').textContent = 'Proyecto: ' + D.project;
    const r = root.getElementById('r');
    for (const f of D.fields) {
      const b = document.createElement('button');
      b.textContent = 'Copiar ' + f.label.toLowerCase();
      b.onclick = () => {
        const ta = document.createElement('textarea');
        ta.value = f.value; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
        b.textContent = '✓ ' + f.label + ' copiado';
        setTimeout(() => (b.textContent = 'Copiar ' + f.label.toLowerCase()), 1500);
      };
      r.appendChild(b);
    }
    root.getElementById('mn').onclick = () => root.querySelector('.b').classList.toggle('min');
    window.__msuStatus = (t) => { root.getElementById('st').textContent = t; };
    document.documentElement.appendChild(bar);
  })()`;
}

const ISOLATED_WORLD = 1717;

/**
 * @param job {{ platform, postId, text, fields:{label,value}[], files:string[], pdfImages?:object[], kinds:'image'|'video'|'mixed' }}
 */
async function open(job) {
  const net = NETS[job.platform];
  if (!net) throw new Error('Red no compatible');
  // Una ventana por proyecto y red: dos proyectos pueden tener Instagram abierto a la vez, cada uno con su cuenta.
  const key = `${scope.clean(job.projectId)}:${job.postId}:${job.platform}`;
  windows.get(key)?.destroy();

  // Documento de LinkedIn: convertimos las imágenes en un PDF y lo adjuntamos.
  let files = (job.files || []).filter((f) => f && fs.existsSync(f));
  if (job.pdfImages?.length) {
    const pdf = await imagesToPdf(job.pdfImages);
    const p = path.join(os.tmpdir(), `massive-upload-carrusel-${Date.now()}.pdf`);
    fs.writeFileSync(p, pdf);
    files = [p];
  }

  prepareSession(job.projectId, job.platform);
  const area = screen.getPrimaryDisplay().workArea;
  const w = Math.min(1280, Math.round(area.width * 0.62));
  const win = new BrowserWindow({
    x: area.x + area.width - w,
    y: area.y,
    width: w,
    height: area.height,
    title: `${net.name} · ${job.projectName ? job.projectName + ' · ' : ''}Subida guiada — MaSSive Upload`,
    autoHideMenuBar: true,
    backgroundColor: '#ffffff',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: { partition: partitionFor(job.projectId, job.platform), sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  windows.set(key, win);
  win.on('page-title-updated', (e) => e.preventDefault());
  const wc = win.webContents;

  // Ventanas emergentes de inicio de sesión (Google, Apple…) en la misma sesión.
  wc.setWindowOpenHandler(({ url }) => {
    if (!/^https:\/\//.test(url)) return { action: 'deny' };
    return { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true, webPreferences: { partition: partitionFor(job.projectId, job.platform), sandbox: true } } };
  });

  const state = { attached: false, manual: false };
  const status = (text) => {
    onStatus({ platform: job.platform, postId: job.postId, text, attached: state.attached });
    wc.executeJavaScriptInIsolatedWorld(ISOLATED_WORLD, [{ code: `window.__msuStatus && window.__msuStatus(${JSON.stringify(text)})` }]).catch(() => {});
  };

  const inject = () => wc.executeJavaScriptInIsolatedWorld(ISOLATED_WORLD, [{ code: bannerScript(job, net.hint) }]).then(() => {
    status(state.attached ? '✓ Archivos añadidos' : files.length ? 'Esperando el selector de archivos…' : '');
  }).catch(() => {});
  wc.on('did-finish-load', inject);
  wc.on('did-navigate-in-page', inject);

  // Depurador de Chromium: permite rellenar los selectores de archivo de la página.
  // Se (re)activa tras cada carga, porque al cambiar de página se reinicia.
  const dbg = wc.debugger;
  const enableDebugger = async () => {
    if (win.isDestroyed()) return;
    try { if (!dbg.isAttached()) dbg.attach('1.3'); } catch { return; }
    await dbg.sendCommand('Page.enable').catch(() => {});
    await dbg.sendCommand('DOM.enable').catch(() => {});
    if (files.length && !state.manual) await dbg.sendCommand('Page.setInterceptFileChooserDialog', { enabled: true }).catch(() => {});
  };
  wc.on('did-finish-load', enableDebugger);
  wc.on('did-navigate', enableDebugger);

  const pick = (multiple) => (multiple ? files : files.slice(0, 1));

  dbg.on('message', async (_e, method, params) => {
    if (method !== 'Page.fileChooserOpened') return;
    try {
      await dbg.sendCommand('DOM.setFileInputFiles', { files: pick(params.mode === 'selectMultiple'), backendNodeId: params.backendNodeId });
      state.attached = true;
      status('✓ Archivos añadidos');
    } catch (e) {
      status('No se pudieron añadir: elígelos a mano');
    }
  });

  // Además, si la página ya tiene un campo de archivo, lo rellenamos sin esperar al clic.
  let tries = 0;
  const poll = setInterval(async () => {
    if (win.isDestroyed() || state.attached || ++tries > 120 || !files.length) return clearInterval(poll);
    if (!dbg.isAttached()) return;
    try {
      const { result } = await dbg.sendCommand('Runtime.evaluate', {
        expression: `(() => {
          const ok = (i) => !i.dataset.msu && !i.disabled && (!i.accept || /${job.kinds === 'video' ? 'video|mp4|mov|\\*' : job.kinds === 'document' ? 'pdf|\\*' : 'image|jpe?g|png|\\*'}/i.test(i.accept));
          const i = [...document.querySelectorAll('input[type=file]')].find(ok);
          if (!i) return null;
          i.dataset.msu = '1';
          return i;
        })()`,
      });
      if (!result?.objectId) return;
      const { result: multi } = await dbg.sendCommand('Runtime.callFunctionOn', { objectId: result.objectId, functionDeclaration: 'function(){return this.multiple}', returnByValue: true });
      await dbg.sendCommand('DOM.setFileInputFiles', { files: pick(!!multi?.value), objectId: result.objectId });
      state.attached = true;
      status('✓ Archivos añadidos');
    } catch { /* la página aún no está lista */ }
  }, 1500);

  win.on('closed', () => {
    clearInterval(poll);
    windows.delete(key);
    onStatus({ platform: job.platform, postId: job.postId, text: 'Ventana cerrada', attached: state.attached, closed: true });
  });

  const target = process.env.MSU_SELFTEST && job.testUrl ? job.testUrl : net.url(job);
  await win.loadURL(target).catch(() => {});
  await enableDebugger();
  return { opened: true, files: files.length };
}

/** Por si el inicio de sesión no funciona dentro de la app (p. ej. Google). */
function openInBrowser(platform, job) {
  const net = NETS[platform];
  return shell.openExternal(net.url(job || { text: '' }));
}

/** Qué redes tienen la sesión iniciada en un proyecto (su cookie de sesión está en su partición). */
async function sessions(projectId) {
  const out = {};
  for (const id of Object.keys(NETS)) out[id] = await isLoggedIn(projectId, id);
  return out;
}

/**
 * Abre la página oficial de inicio de sesión de una red en su sesión aislada.
 * Se cierra sola al detectar que has entrado; resuelve con true si la sesión quedó iniciada.
 */
function login(projectId, id, projectName) {
  const net = NETS[id];
  if (!net) throw new Error('Red no compatible');
  const key = `${scope.clean(projectId)}:login:${id}`;
  windows.get(key)?.destroy();
  prepareSession(projectId, id);
  const win = new BrowserWindow({
    width: 520, height: 760, title: `Iniciar sesión en ${net.name}${projectName ? ' · ' + projectName : ''} — MaSSive Upload`, autoHideMenuBar: true,
    backgroundColor: '#ffffff', icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: { partition: partitionFor(projectId, id), sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  windows.set(key, win);
  win.on('page-title-updated', (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (!/^https:\/\//.test(url)) return { action: 'deny' };
    return { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true, webPreferences: { partition: partitionFor(projectId, id), sandbox: true } } };
  });
  return new Promise((resolve) => {
    let done = false;
    const timer = setInterval(async () => {
      if (done || win.isDestroyed()) return;
      if (await isLoggedIn(projectId, id, win.webContents)) {
        done = true;
        clearInterval(timer);
        setTimeout(() => { if (!win.isDestroyed()) win.close(); }, 1500);
      }
    }, 1500);
    win.on('close', () => { if (LOGIN[id].storage) isLoggedIn(projectId, id, win.webContents); });
    win.on('closed', async () => {
      clearInterval(timer);
      windows.delete(key);
      resolve(await isLoggedIn(projectId, id));
    });
    win.loadURL(LOGIN[id].url).catch(() => {});
  });
}

/** Abre una página de la red (bandeja, notificaciones, comentarios…) con la cuenta del proyecto. */
function page(projectId, id, url, label, projectName) {
  const net = NETS[id];
  if (!net) throw new Error('Red no compatible');
  if (!/^https:\/\//.test(String(url))) throw new Error('Dirección no válida');
  const host = new URL(url).hostname.replace(/^www\./, '');
  const allowed = { instagram: 'instagram.com', tiktok: 'tiktok.com', x: 'x.com', youtube: 'youtube.com', linkedin: 'linkedin.com', bluesky: 'bsky.app', threads: 'threads.com', facebook: 'facebook.com', pinterest: 'pinterest.com' }[id];
  if (!host.endsWith(allowed)) throw new Error('Esa dirección no es de ' + net.name);
  const key = `${scope.clean(projectId)}:page:${id}:${label}`;
  const prev = windows.get(key);
  if (prev && !prev.isDestroyed()) { prev.show(); prev.focus(); return true; }
  prepareSession(projectId, id);
  const win = new BrowserWindow({
    width: 1100, height: 820, title: `${net.name} · ${label}${projectName ? ' · ' + projectName : ''} — MaSSive Upload`, autoHideMenuBar: true,
    backgroundColor: '#ffffff', icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: { partition: partitionFor(projectId, id), sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  windows.set(key, win);
  win.on('page-title-updated', (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(({ url: u }) => {
    if (!/^https:\/\//.test(u)) return { action: 'deny' };
    return { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true, webPreferences: { partition: partitionFor(projectId, id), sandbox: true } } };
  });
  win.on('closed', () => windows.delete(key));
  win.loadURL(url).catch(() => {});
  return true;
}

/** Cierra la ventana de subida guiada de una publicación en una red (la cola pasa a la siguiente). */
function close(projectId, postId, platform) {
  const key = `${scope.clean(projectId)}:${postId}:${platform}`;
  const win = windows.get(key);
  if (win && !win.isDestroyed()) win.close();
  return !!win;
}

module.exports = { open, close, page, openInBrowser, clearSession, forgetProject, moveLegacy, sessions, login, partitionFor, setStatusListener: (fn) => { onStatus = fn; }, NETS };
