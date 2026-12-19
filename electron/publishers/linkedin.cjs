// Publicador de LinkedIn (API oficial gratuita: "Share on LinkedIn" + "Sign In with LinkedIn").
// Publica texto, 1 imagen, varias imágenes (2–20), vídeo o documento PDF (carrusel).
const fs = require('node:fs');
const secrets = require('../secrets.cjs');
const oauth = require('../oauth.cjs');
const { imagesToPdf } = require('../pdf.cjs');
const { readChunk, loadImage, requireFile, readError, sleep } = require('./util.cjs');

const NS = 'linkedin';
const PORT = 53682;
const REDIRECT = `http://localhost:${PORT}/callback`;
const SCOPES = ['openid', 'profile', 'email', 'w_member_social'];

function status() {
  const s = secrets.getScoped(NS);
  const expired = s.expiresAt && s.expiresAt < Date.now();
  return {
    id: NS,
    configured: !!(s.clientId && s.clientSecret),
    connected: !!s.accessToken && !expired,
    expiresAt: s.expiresAt || null,
    account: s.account || null,
    redirectUri: REDIRECT,
    clientId: s.clientId || '',
    error: expired ? 'La conexión caducó (LinkedIn la renueva cada 60 días). Vuelve a conectar.' : undefined,
  };
}

function setCredentials({ clientId, clientSecret }) {
  const prev = secrets.getScoped(NS);
  const changed = prev.clientId !== clientId;
  secrets.setScoped(NS, { clientId: clientId?.trim() || null, clientSecret: clientSecret?.trim() || prev.clientSecret || null });
  if (changed) secrets.clearScoped(NS, ['accessToken', 'expiresAt', 'account', 'version']);
  return status();
}

async function connect() {
  const s = secrets.getScoped(NS);
  if (!s.clientId || !s.clientSecret) throw new Error('Primero guarda el Client ID y el Client Secret de LinkedIn.');
  const lb = await oauth.loopback(PORT, '/callback').catch((e) => {
    throw new Error(`No se pudo abrir el puerto ${PORT} (${e.code || e.message}). Cierra otras apps que lo usen y reintenta.`);
  });
  const state = oauth.randomState();
  await oauth.openBrowser(`https://www.linkedin.com/oauth/v2/authorization?${new URLSearchParams({
    response_type: 'code',
    client_id: s.clientId,
    redirect_uri: REDIRECT,
    state,
    scope: SCOPES.join(' '),
  })}`);
  const params = await lb.wait(state);
  const tok = await oauth.tokenRequest('https://www.linkedin.com/oauth/v2/accessToken', {
    grant_type: 'authorization_code',
    code: params.get('code'),
    client_id: s.clientId,
    client_secret: s.clientSecret,
    redirect_uri: REDIRECT,
  });
  secrets.setScoped(NS, { accessToken: tok.access_token, expiresAt: Date.now() + (tok.expires_in || 5184000) * 1000 });

  const res = await fetch('https://api.linkedin.com/v2/userinfo', { headers: { Authorization: `Bearer ${tok.access_token}` } });
  if (!res.ok) throw await readError(res, 'LinkedIn (perfil)');
  const me = await res.json();
  secrets.setScoped(NS, { account: { id: me.sub, name: me.name || [me.given_name, me.family_name].filter(Boolean).join(' '), avatar: me.picture || null, urn: `urn:li:person:${me.sub}` } });
  return status();
}

function disconnect() {
  secrets.clearScoped(NS, ['accessToken', 'expiresAt', 'account']);
  return status();
}

function token() {
  const st = status();
  if (!st.connected) throw new Error(st.error || 'LinkedIn no está conectado.');
  return secrets.getScoped(NS).accessToken;
}

/** Versiones mensuales de la API (YYYYMM) a probar, de la más reciente a la más antigua. */
function versionCandidates() {
  const saved = secrets.getScoped(NS).version;
  const out = saved ? [saved] : [];
  const d = new Date();
  d.setDate(1);
  for (let i = 1; i <= 11; i++) {
    d.setMonth(d.getMonth() - 1);
    const v = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
    if (!out.includes(v)) out.push(v);
  }
  return out;
}

/** Llamada a la API REST versionada; si la versión no está activa prueba la anterior. */
async function rest(method, path, body) {
  let lastErr;
  for (const v of versionCandidates()) {
    const res = await fetch(`https://api.linkedin.com/rest${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token()}`,
        'LinkedIn-Version': v,
        'X-Restli-Protocol-Version': '2.0.0',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.ok) {
      if (secrets.getScoped(NS).version !== v) secrets.setScoped(NS, { version: v });
      return res;
    }
    const err = await readError(res, 'LinkedIn');
    if (res.status === 426 || /version/i.test(err.message)) { lastErr = err; continue; }
    if (res.status === 401) throw new Error('LinkedIn rechazó el acceso (token caducado o revocado). Vuelve a conectar la cuenta.');
    if (res.status === 403) throw new Error(`${err.message}. Revisa que tu app tenga el producto "Share on LinkedIn" (permiso w_member_social).`);
    throw err;
  }
  throw lastErr || new Error('LinkedIn: ninguna versión de la API respondió.');
}

const restJson = async (method, path, body) => (await rest(method, path, body)).json();

async function putBinary(url, buf, contentType = 'application/octet-stream') {
  const res = await fetch(url, { method: 'PUT', headers: { Authorization: `Bearer ${token()}`, 'Content-Type': contentType }, body: buf });
  if (!res.ok) throw await readError(res, 'LinkedIn (subida)');
  return res;
}

/** Convierte texto normal al formato "little text" de LinkedIn (escapa símbolos y marca hashtags). */
function littleText(text) {
  const esc = (s) => s.replace(/[\\|{}@[\]()<>#*_~]/g, '\\$&');
  let out = '';
  let last = 0;
  for (const m of text.matchAll(/#([\p{L}\p{N}_]+)/gu)) {
    const before = text.slice(last, m.index);
    const prev = m.index > 0 ? text[m.index - 1] : ' ';
    if (/\s/.test(prev)) out += esc(before) + `{hashtag|\\#|${m[1]}}`;
    else out += esc(before + m[0]);
    last = m.index + m[0].length;
  }
  return out + esc(text.slice(last));
}

async function uploadImage(owner, item) {
  const { buf } = loadImage(item);
  const init = await restJson('POST', '/images?action=initializeUpload', { initializeUploadRequest: { owner } });
  await putBinary(init.value.uploadUrl, buf);
  return init.value.image;
}

async function waitAvailable(kind, urn, progress, label) {
  const until = Date.now() + 6 * 60_000;
  while (Date.now() < until) {
    const r = await restJson('GET', `/${kind}/${encodeURIComponent(urn)}`);
    if (r.status === 'AVAILABLE') return;
    if (r.status === 'PROCESSING_FAILED') throw new Error(`LinkedIn no pudo procesar el ${label}.`);
    progress({ phase: `LinkedIn está procesando el ${label}…`, pct: 92 });
    await sleep(4000);
  }
}

async function uploadVideo(owner, item, thumb, progress) {
  const file = requireFile(item);
  const size = fs.statSync(file).size;
  const init = await restJson('POST', '/videos?action=initializeUpload', {
    initializeUploadRequest: { owner, fileSizeBytes: size, uploadCaptions: false, uploadThumbnail: !!thumb },
  });
  const { uploadInstructions, video, uploadToken, thumbnailUploadUrl } = init.value;
  const fd = fs.openSync(file, 'r');
  const etags = [];
  try {
    let done = 0;
    for (const ins of uploadInstructions) {
      const len = ins.lastByte - ins.firstByte + 1;
      const res = await putBinary(ins.uploadUrl, readChunk(fd, ins.firstByte, len));
      etags.push(res.headers.get('etag'));
      done += len;
      progress({ phase: 'Subiendo vídeo', pct: Math.round((done / size) * 85) });
    }
  } finally {
    fs.closeSync(fd);
  }
  await rest('POST', '/videos?action=finalizeUpload', { finalizeUploadRequest: { video, uploadToken: uploadToken || '', uploadedPartIds: etags } });
  if (thumb && thumbnailUploadUrl) {
    try { await putBinary(thumbnailUploadUrl, loadImage(thumb).buf); } catch { /* la miniatura es opcional */ }
  }
  await waitAvailable('videos', video, progress, 'vídeo');
  return video;
}

async function uploadDocument(owner, images, progress) {
  progress({ phase: 'Creando PDF del carrusel', pct: 10 });
  const pdf = await imagesToPdf(images);
  if (pdf.length > 100 * 1024 * 1024) throw new Error('El PDF supera 100 MB. Usa imágenes más ligeras.');
  const init = await restJson('POST', '/documents?action=initializeUpload', { initializeUploadRequest: { owner } });
  progress({ phase: 'Subiendo documento', pct: 50 });
  await putBinary(init.value.uploadUrl, pdf);
  await waitAvailable('documents', init.value.document, progress, 'documento');
  return init.value.document;
}

/**
 * @param job {{title,text,media,thumbnail,postType}}
 */
async function publish(job, progress) {
  const account = secrets.getScoped(NS).account;
  if (!account?.urn) throw new Error('LinkedIn no está conectado.');
  const owner = account.urn;
  const images = job.media.filter((m) => m.kind === 'image');
  const video = job.media.find((m) => m.kind === 'video');
  let content;

  progress({ phase: 'Preparando', pct: 2 });
  if (job.postType === 'video') {
    if (!video) throw new Error('Falta el vídeo.');
    const id = await uploadVideo(owner, video, job.thumbnail, progress);
    content = { media: { id, title: (job.title || '').slice(0, 200) || undefined } };
  } else if (job.postType === 'document') {
    if (images.length < 2) throw new Error('El documento necesita al menos 2 imágenes.');
    const id = await uploadDocument(owner, images.slice(0, 300), progress);
    content = { media: { id, title: (job.title || 'Documento').slice(0, 200) } };
  } else if (job.postType === 'images' && images.length) {
    const ids = [];
    for (const [i, img] of images.slice(0, 20).entries()) {
      progress({ phase: `Subiendo imagen ${i + 1} de ${Math.min(20, images.length)}`, pct: Math.round(((i + 1) / images.length) * 85) });
      ids.push(await uploadImage(owner, img));
    }
    content = ids.length === 1 ? { media: { id: ids[0] } } : { multiImage: { images: ids.map((id) => ({ id })) } };
  }

  progress({ phase: 'Publicando', pct: 96 });
  const res = await rest('POST', '/posts', {
    author: owner,
    commentary: littleText(job.text || ''),
    visibility: 'PUBLIC',
    distribution: { feedDistribution: 'MAIN_FEED', targetEntities: [], thirdPartyDistributionChannels: [] },
    ...(content ? { content } : {}),
    lifecycleState: 'PUBLISHED',
    isReshareDisabledByAuthor: false,
  });
  const urn = res.headers.get('x-restli-id') || '';
  progress({ phase: 'Hecho', pct: 100 });
  return { id: urn, url: urn ? `https://www.linkedin.com/feed/update/${urn}/` : 'https://www.linkedin.com/in/me/recent-activity/all/', warnings: [] };
}

module.exports = { id: NS, status, setCredentials, connect, disconnect, publish, _test: { littleText, versionCandidates } };
