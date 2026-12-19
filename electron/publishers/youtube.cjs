// Publicador de YouTube (YouTube Data API v3, gratuita).
// Sube el vídeo por partes (reanudable), pone la miniatura y permite programar con publishAt.
const fs = require('node:fs');
const secrets = require('../secrets.cjs');
const oauth = require('../oauth.cjs');
const { mimeFor, readChunk, loadImage, requireFile, readError, sleep } = require('./util.cjs');

const NS = 'youtube';
const SCOPES = ['https://www.googleapis.com/auth/youtube.upload', 'https://www.googleapis.com/auth/youtube.readonly'];
const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const CHUNK = 8 * 1024 * 1024; // múltiplo de 256 KB, como exige la API

function status() {
  const s = secrets.getScoped(NS);
  return {
    id: NS,
    configured: !!(s.clientId && s.clientSecret),
    connected: !!s.refreshToken,
    account: s.account || null,
    redirectUri: 'http://127.0.0.1 (automático)',
    clientId: s.clientId || '',
  };
}

function setCredentials({ clientId, clientSecret }) {
  const prev = secrets.getScoped(NS);
  const changed = prev.clientId !== clientId;
  secrets.setScoped(NS, { clientId: clientId?.trim() || null, clientSecret: clientSecret?.trim() || prev.clientSecret || null });
  if (changed) secrets.clearScoped(NS, ['refreshToken', 'accessToken', 'expiresAt', 'account']);
  return status();
}

async function connect() {
  const s = secrets.getScoped(NS);
  if (!s.clientId || !s.clientSecret) throw new Error('Primero guarda el ID y el secreto de cliente de Google.');
  const lb = await oauth.loopback(0, '/');
  const redirectUri = `http://127.0.0.1:${lb.port}`;
  const { verifier, challenge } = oauth.pkce();
  const state = oauth.randomState();
  const url = `${AUTH_URL}?${new URLSearchParams({
    client_id: s.clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: SCOPES.join(' '),
    code_challenge: challenge,
    code_challenge_method: 'S256',
    state,
    access_type: 'offline',
    prompt: 'consent',
  })}`;
  await oauth.openBrowser(url);
  const params = await lb.wait(state);
  const tok = await oauth.tokenRequest(TOKEN_URL, {
    code: params.get('code'),
    client_id: s.clientId,
    client_secret: s.clientSecret,
    redirect_uri: redirectUri,
    grant_type: 'authorization_code',
    code_verifier: verifier,
  });
  if (!tok.refresh_token) throw new Error('Google no devolvió un token de actualización. Revoca el acceso en tu cuenta de Google y vuelve a conectar.');
  secrets.setScoped(NS, { refreshToken: tok.refresh_token, accessToken: tok.access_token, expiresAt: Date.now() + tok.expires_in * 1000 });

  const ch = await api('GET', 'https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true');
  const item = ch.items?.[0];
  if (!item) {
    disconnect();
    throw new Error('Esta cuenta de Google no tiene canal de YouTube. Crea uno en youtube.com y vuelve a conectar.');
  }
  const account = { id: item.id, name: item.snippet.title, avatar: item.snippet.thumbnails?.default?.url || null, handle: item.snippet.customUrl || '' };
  secrets.setScoped(NS, { account });
  return status();
}

function disconnect() {
  const s = secrets.getScoped(NS);
  if (s.refreshToken) fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(s.refreshToken)}`, { method: 'POST' }).catch(() => {});
  secrets.clearScoped(NS, ['refreshToken', 'accessToken', 'expiresAt', 'account']);
  return status();
}

async function accessToken() {
  const s = secrets.getScoped(NS);
  if (!s.refreshToken) throw new Error('YouTube no está conectado.');
  if (s.accessToken && s.expiresAt > Date.now() + 60_000) return s.accessToken;
  try {
    const tok = await oauth.tokenRequest(TOKEN_URL, {
      client_id: s.clientId,
      client_secret: s.clientSecret,
      refresh_token: s.refreshToken,
      grant_type: 'refresh_token',
    });
    secrets.setScoped(NS, { accessToken: tok.access_token, expiresAt: Date.now() + tok.expires_in * 1000 });
    return tok.access_token;
  } catch (e) {
    if (/invalid_grant|expired|revoked/i.test(e.message)) {
      secrets.clearScoped(NS, ['refreshToken', 'accessToken', 'expiresAt']);
      throw new Error('La conexión con YouTube ha caducado. Vuelve a conectar la cuenta en Ajustes (si tu app de Google está en modo "Prueba", caduca cada 7 días).');
    }
    throw e;
  }
}

async function api(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${await accessToken()}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw await readError(res, 'YouTube');
  return res.json();
}

const clean = (s) => String(s || '').replace(/[<>]/g, '');

function cutBytes(s, max) {
  let b = Buffer.from(s, 'utf8');
  if (b.length <= max) return s;
  return b.subarray(0, max).toString('utf8').replace(/�+$/, '');
}

function buildTags(tags) {
  const out = [];
  let len = 0;
  for (const t of tags || []) {
    const v = clean(t).trim();
    if (!v) continue;
    const add = v.length + (v.includes(' ') ? 2 : 0) + (out.length ? 1 : 0);
    if (len + add > 500) break;
    out.push(v);
    len += add;
  }
  return out;
}

/**
 * @param job {{title,text,description,tags,media,thumbnail,postType,scheduledAt,options}}
 */
async function publish(job, progress) {
  const video = job.media.find((m) => m.kind === 'video');
  if (!video) throw new Error('YouTube necesita un vídeo.');
  const file = requireFile(video);
  const size = fs.statSync(file).size;
  const title = clean(job.title).trim();
  if (!title) throw new Error('Falta el título del vídeo.');

  const opts = job.options || {};
  let privacyStatus = opts.privacy || 'public';
  let publishAt;
  if (privacyStatus === 'scheduled') {
    if (!job.scheduledAt || job.scheduledAt < Date.now() + 15 * 60_000) throw new Error('Para programar en YouTube elige una fecha al menos 15 minutos en el futuro.');
    privacyStatus = 'private';
    publishAt = new Date(job.scheduledAt).toISOString();
  }

  const metadata = {
    snippet: {
      title: cutBytes(title, 100 * 4).slice(0, 100),
      description: cutBytes(clean(job.description || job.text), 5000),
      tags: buildTags(job.tags),
      categoryId: String(opts.categoryId || '22'),
    },
    status: {
      privacyStatus,
      ...(publishAt ? { publishAt } : {}),
      selfDeclaredMadeForKids: !!opts.madeForKids,
      embeddable: true,
    },
  };

  progress({ phase: 'Preparando subida', pct: 0 });
  const init = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${await accessToken()}`,
      'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Length': String(size),
      'X-Upload-Content-Type': mimeFor(file),
    },
    body: JSON.stringify(metadata),
  });
  if (!init.ok) throw await readError(init, 'YouTube no aceptó el vídeo');
  const uploadUrl = init.headers.get('location');

  const fd = fs.openSync(file, 'r');
  let offset = 0;
  let result = null;
  let retries = 0;
  try {
    while (!result) {
      const len = Math.min(CHUNK, size - offset);
      const chunk = readChunk(fd, offset, len);
      let res;
      try {
        res = await fetch(uploadUrl, {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${await accessToken()}`,
            'Content-Length': String(chunk.length),
            'Content-Range': `bytes ${offset}-${offset + chunk.length - 1}/${size}`,
          },
          body: chunk,
        });
      } catch (netErr) {
        if (++retries > 6) throw new Error('Se perdió la conexión durante la subida: ' + netErr.message);
        await sleep(1000 * 2 ** retries);
        const q = await queryOffset(uploadUrl, size);
        if (typeof q === 'object') result = q; else offset = q;
        continue;
      }
      if (res.status === 308) {
        const range = res.headers.get('range');
        offset = range ? Number(range.split('-')[1]) + 1 : 0;
        retries = 0;
        progress({ phase: 'Subiendo vídeo', pct: Math.round((offset / size) * 95) });
      } else if (res.ok) {
        result = await res.json();
      } else if (res.status >= 500 && ++retries <= 6) {
        await sleep(1000 * 2 ** retries);
        const q = await queryOffset(uploadUrl, size);
        if (typeof q === 'object') result = q; else offset = q;
      } else {
        throw await readError(res, 'Error al subir el vídeo');
      }
    }
  } finally {
    fs.closeSync(fd);
  }

  const warnings = [];
  if (job.thumbnail) {
    progress({ phase: 'Poniendo miniatura', pct: 97 });
    try {
      const { buf, mime } = loadImage(job.thumbnail);
      if (buf.length > 2 * 1024 * 1024) throw new Error('la miniatura pesa más de 2 MB');
      const r = await fetch(`https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${result.id}&uploadType=media`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${await accessToken()}`, 'Content-Type': mime === 'image/png' ? 'image/png' : 'image/jpeg' },
        body: buf,
      });
      if (!r.ok) throw await readError(r, 'Miniatura');
    } catch (e) {
      warnings.push(`El vídeo se subió, pero no la miniatura (${e.message}). Para miniaturas personalizadas el canal debe estar verificado por teléfono.`);
    }
  }

  progress({ phase: 'Hecho', pct: 100 });
  const isShort = job.postType === 'short';
  return {
    id: result.id,
    url: isShort ? `https://youtube.com/shorts/${result.id}` : `https://youtu.be/${result.id}`,
    warnings,
    note: publishAt ? `Programado en YouTube para ${new Date(publishAt).toLocaleString('es-ES')}` : undefined,
  };
}

async function queryOffset(uploadUrl, size) {
  const res = await fetch(uploadUrl, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${await accessToken()}`, 'Content-Length': '0', 'Content-Range': `bytes */${size}` },
  });
  if (res.status === 308) {
    const range = res.headers.get('range');
    return range ? Number(range.split('-')[1]) + 1 : 0;
  }
  if (res.ok) return res.json(); // ya estaba completo: devuelve el vídeo
  throw await readError(res, 'No se pudo reanudar la subida');
}

module.exports = { id: NS, status, setCredentials, connect, disconnect, publish, _test: { buildTags, cutBytes } };
