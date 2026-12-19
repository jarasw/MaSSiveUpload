// Utilidades comunes de los publicadores.
const fs = require('node:fs');
const path = require('node:path');

const MIME = {
  '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm', '.avi': 'video/x-msvideo', '.mkv': 'video/x-matroska',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.pdf': 'application/pdf',
};

function mimeFor(p) {
  return MIME[path.extname(p).toLowerCase()] || 'application/octet-stream';
}

function readChunk(fd, start, length) {
  const buf = Buffer.alloc(length);
  const read = fs.readSync(fd, buf, 0, length, start);
  return read === length ? buf : buf.subarray(0, read);
}

function dataUrlToBuffer(dataUrl) {
  const m = /^data:([^;,]+)(;base64)?,(.*)$/s.exec(dataUrl || '');
  if (!m) throw new Error('Imagen no válida');
  const buf = m[2] ? Buffer.from(m[3], 'base64') : Buffer.from(decodeURIComponent(m[3]), 'utf8');
  return { mime: m[1], buf };
}

/** Devuelve {buf, mime} de un elemento multimedia (ruta en disco o data URL). */
function loadImage(item) {
  if (item?.path && fs.existsSync(item.path)) return { buf: fs.readFileSync(item.path), mime: mimeFor(item.path) };
  if (item?.url?.startsWith('data:')) return dataUrlToBuffer(item.url);
  throw new Error(`No encuentro el archivo ${item?.name ?? ''}. ¿Lo has movido o borrado?`);
}

function requireFile(item) {
  if (!item?.path || !fs.existsSync(item.path)) throw new Error(`No encuentro el archivo ${item?.name ?? ''}. ¿Lo has movido o borrado?`);
  return item.path;
}

async function readError(res, fallback) {
  const txt = await res.text().catch(() => '');
  try {
    const j = JSON.parse(txt);
    const msg = j.error?.message || j.message || j.error_description || (typeof j.error === 'string' ? j.error : '');
    const reason = j.error?.errors?.[0]?.reason || j.serviceErrorCode || j.code || '';
    return Object.assign(new Error(`${fallback}: ${msg || res.status}${reason ? ` (${reason})` : ''}`), { status: res.status, reason: String(reason) });
  } catch {
    return Object.assign(new Error(`${fallback}: ${res.status} ${txt.slice(0, 200)}`), { status: res.status });
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

module.exports = { mimeFor, readChunk, dataUrlToBuffer, loadImage, requireFile, readError, sleep };
