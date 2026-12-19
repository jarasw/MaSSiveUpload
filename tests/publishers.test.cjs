// Prueba los publicadores contra API simuladas (sin cuentas reales).
// Uso: node tests/publishers.test.cjs
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

// --- secretos en memoria en vez de cifrados en disco ---
const mem = {};
require.cache[require.resolve('../electron/secrets.cjs')] = { exports: {
  get: (ns) => ({ ...(mem[ns] || {}) }),
  set: (ns, p) => { mem[ns] = { ...(mem[ns] || {}), ...p }; return mem[ns]; },
  clear: (ns, keys) => { if (keys) keys.forEach((k) => delete mem[ns]?.[k]); else delete mem[ns]; },
}};
// Los publicadores usan las variantes por proyecto; aquí todo es del mismo proyecto.
Object.assign(require.cache[require.resolve('../electron/secrets.cjs')].exports, {
  getScoped: (ns) => require.cache[require.resolve('../electron/secrets.cjs')].exports.get(ns),
  setScoped: (ns, p) => require.cache[require.resolve('../electron/secrets.cjs')].exports.set(ns, p),
  clearScoped: (ns, k) => require.cache[require.resolve('../electron/secrets.cjs')].exports.clear(ns, k),
});
require.cache[require.resolve('../electron/pdf.cjs')] = { exports: { imagesToPdf: async () => Buffer.from('%PDF-fake') } };

const youtube = require('../electron/publishers/youtube.cjs');
const linkedin = require('../electron/publishers/linkedin.cjs');
const oauth = require('../electron/oauth.cjs');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'msu-test-'));
const videoPath = path.join(tmp, 'clip.mp4');
fs.writeFileSync(videoPath, Buffer.alloc(20 * 1024 * 1024 + 123, 7)); // 20 MB: 3 trozos de 8 MB
const imgPath = path.join(tmp, 'a.png');
fs.writeFileSync(imgPath, Buffer.from('fakepng'));

const calls = [];
function mockFetch(handler) {
  global.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), method: init.method || 'GET', headers: init.headers || {}, body: init.body });
    const r = await handler(String(url), init);
    return new Response(r.body ?? null, { status: r.status ?? 200, headers: r.headers ?? {} });
  };
}

(async () => {
  // ---------- little text de LinkedIn ----------
  const lt = linkedin._test.littleText('Hola (mundo) #marketing y a@b.com #2026_tips fin*');
  assert.strictEqual(lt, 'Hola \\(mundo\\) {hashtag|\\#|marketing} y a\\@b.com {hashtag|\\#|2026_tips} fin\\*');
  assert.strictEqual(linkedin._test.versionCandidates().length >= 10, true);
  console.log('✔ LinkedIn: formato de texto y hashtags');

  // ---------- etiquetas YouTube (≤500) ----------
  const tags = youtube._test.buildTags(Array.from({ length: 80 }, (_, i) => 'etiqueta' + i));
  assert.ok(tags.join(',').length <= 500);
  console.log('✔ YouTube: recorte de etiquetas a 500 caracteres');

  // ---------- subida reanudable de YouTube ----------
  mem.youtube = { clientId: 'id', clientSecret: 's', refreshToken: 'r', accessToken: 'tok', expiresAt: Date.now() + 3600e3 };
  const size = fs.statSync(videoPath).size;
  let received = 0;
  let failedOnce = false;
  let thumb = false;
  let meta;
  mockFetch(async (url, init) => {
    if (url.includes('uploadType=resumable')) { meta = JSON.parse(init.body); return { status: 200, headers: { location: 'https://upload.test/session1' } }; }
    if (url === 'https://upload.test/session1') {
      const range = init.headers['Content-Range'];
      if (range.startsWith('bytes */')) return { status: 308, headers: { range: `bytes=0-${received - 1}` } };
      if (!failedOnce && received > 0) { failedOnce = true; return { status: 503 }; } // simula un fallo del servidor
      const [, a, b] = /bytes (\d+)-(\d+)\//.exec(range);
      assert.strictEqual(Number(a), received, 'el trozo empieza donde acabó el anterior');
      received = Number(b) + 1;
      if (received < size) return { status: 308, headers: { range: `bytes=0-${received - 1}` } };
      return { status: 200, body: JSON.stringify({ id: 'VID123' }) };
    }
    if (url.includes('thumbnails/set')) { thumb = true; return { status: 200, body: '{}' }; }
    return { status: 404 };
  });
  const prog = [];
  const sched = Date.now() + 3600e3;
  const yt = await youtube.publish({
    title: 'Mi <vídeo>', text: 'Desc', description: '', tags: ['a', 'b'],
    media: [{ kind: 'video', path: videoPath, name: 'clip.mp4' }],
    thumbnail: { path: imgPath, name: 'a.png' }, postType: 'video', scheduledAt: sched,
    options: { privacy: 'scheduled', categoryId: '27', madeForKids: false },
  }, (p) => prog.push(p.pct));
  assert.strictEqual(received, size);
  assert.strictEqual(yt.url, 'https://youtu.be/VID123');
  assert.strictEqual(meta.snippet.title, 'Mi vídeo');
  assert.strictEqual(meta.status.privacyStatus, 'private');
  assert.strictEqual(meta.status.publishAt, new Date(sched).toISOString());
  assert.strictEqual(meta.snippet.categoryId, '27');
  assert.ok(thumb && failedOnce && prog.at(-1) === 100);
  console.log('✔ YouTube: subida por partes, reintento tras fallo, miniatura y programación (publishAt)');

  // ---------- LinkedIn: varias imágenes ----------
  mem.linkedin = { clientId: 'id', clientSecret: 's', accessToken: 'tok', expiresAt: Date.now() + 864e5, account: { urn: 'urn:li:person:abc', name: 'Yo' } };
  let post;
  const versionsTried = [];
  mockFetch(async (url, init) => {
    const v = init.headers?.['LinkedIn-Version'];
    if (url.startsWith('https://api.linkedin.com/rest/')) {
      versionsTried.push(v);
      if (versionsTried.length === 1) return { status: 426, body: JSON.stringify({ message: 'Requested version is not active' }) };
    }
    if (url.includes('/images?action=initializeUpload')) {
      const n = calls.filter((c) => c.url.includes('initializeUpload')).length;
      return { status: 200, body: JSON.stringify({ value: { uploadUrl: 'https://up.test/img' + n, image: 'urn:li:image:' + n } }) };
    }
    if (url.startsWith('https://up.test/')) return { status: 201 };
    if (url.endsWith('/rest/posts')) { post = JSON.parse(init.body); return { status: 201, headers: { 'x-restli-id': 'urn:li:share:999' } }; }
    return { status: 404 };
  });
  const li = await linkedin.publish({ text: 'Hola #mundo', media: [{ kind: 'image', path: imgPath }, { kind: 'image', path: imgPath }, { kind: 'image', path: imgPath }], postType: 'images' }, () => {});
  assert.strictEqual(post.content.multiImage.images.length, 3);
  assert.strictEqual(post.author, 'urn:li:person:abc');
  assert.strictEqual(post.commentary, 'Hola {hashtag|\\#|mundo}');
  assert.strictEqual(li.url, 'https://www.linkedin.com/feed/update/urn:li:share:999/');
  assert.notStrictEqual(versionsTried[0], versionsTried[1]);
  assert.strictEqual(mem.linkedin.version, versionsTried[1]);
  console.log('✔ LinkedIn: 3 imágenes (multiImage), hashtags y cambio automático de versión de la API');

  // ---------- LinkedIn: vídeo por partes ----------
  const parts = [];
  mockFetch(async (url, init) => {
    if (url.includes('/videos?action=initializeUpload')) {
      const body = JSON.parse(init.body).initializeUploadRequest;
      const half = Math.floor(body.fileSizeBytes / 2);
      return { status: 200, body: JSON.stringify({ value: { video: 'urn:li:video:1', uploadToken: 't', uploadInstructions: [
        { uploadUrl: 'https://up.test/p1', firstByte: 0, lastByte: half - 1 },
        { uploadUrl: 'https://up.test/p2', firstByte: half, lastByte: body.fileSizeBytes - 1 },
      ] } }) };
    }
    if (url.startsWith('https://up.test/p')) { parts.push(init.body.length); return { status: 200, headers: { etag: 'e' + parts.length } }; }
    if (url.includes('finalizeUpload')) { assert.deepStrictEqual(JSON.parse(init.body).finalizeUploadRequest.uploadedPartIds, ['e1', 'e2']); return { status: 200 }; }
    if (url.includes('/rest/videos/')) return { status: 200, body: JSON.stringify({ status: 'AVAILABLE' }) };
    if (url.endsWith('/rest/posts')) { post = JSON.parse(init.body); return { status: 201, headers: { 'x-restli-id': 'urn:li:share:1000' } }; }
    return { status: 404 };
  });
  await linkedin.publish({ text: 'Vídeo', title: 'Demo', media: [{ kind: 'video', path: videoPath }], postType: 'video' }, () => {});
  assert.strictEqual(parts.reduce((a, b) => a + b, 0), size);
  assert.strictEqual(post.content.media.id, 'urn:li:video:1');
  console.log('✔ LinkedIn: vídeo subido por partes y finalizado');

  // ---------- servidor local de OAuth ----------
  const lb = await oauth.loopback(0, '/cb');
  const waiting = lb.wait('xyz');
  await new Promise((r) => http.get(`http://127.0.0.1:${lb.port}/cb?code=CODE1&state=xyz`, (res) => { res.resume(); res.on('end', r); }));
  const params = await waiting;
  assert.strictEqual(params.get('code'), 'CODE1');
  console.log('✔ OAuth: el servidor local recibe el código de autorización');

  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('\nTodas las pruebas han pasado.');
})().catch((e) => { console.error('✘', e); process.exit(1); });
