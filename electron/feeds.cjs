// Estado real de las cuentas para las vistas previas: últimas publicaciones, miniaturas y datos del perfil.
// - YouTube: página pública del canal + su feed RSS público (sin API ni claves).
// - Instagram, TikTok y X: se abre tu perfil en una ventana oculta con la sesión de la subida guiada
//   y se leen las miniaturas que ya ves tú. Solo lectura y solo de tu cuenta.
// Las imágenes se descargan a la carpeta de datos de la app para verlas sin conexión.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { app, BrowserWindow, session } = require('electron');
const scope = require('./scope.cjs');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const HEADERS = { 'User-Agent': UA, 'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8', Cookie: 'SOCS=CAI; CONSENT=YES+1' };

function dirFor(kind) {
  const d = path.join(app.getPath('userData'), 'feeds', kind);
  fs.mkdirSync(d, { recursive: true });
  return d;
}

/** Descarga una imagen (con la sesión dada si hace falta) y devuelve su ruta local. */
async function download(url, kind, fetcher = fetch) {
  if (!url || !/^https:\/\//.test(url)) return null;
  const name = crypto.createHash('sha1').update(url.replace(/[?&](oh|oe|_nc_\w+|x-expires|x-signature)=[^&]*/g, '')).digest('hex').slice(0, 16);
  const file = path.join(dirFor(kind), name + '.jpg');
  if (fs.existsSync(file) && fs.statSync(file).size > 0) return file;
  try {
    const r = await fetcher(url, { headers: { 'User-Agent': UA } });
    if (!r.ok) return null;
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length < 200) return null;
    fs.writeFileSync(file, buf);
    return file;
  } catch {
    return null;
  }
}

const decode = (s) => String(s ?? '')
  .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/\\u0026/g, '&').replace(/\\"/g, '"');

function cleanHandle(input) {
  const s = String(input || '').trim();
  const m = /youtube\.com\/(?:channel\/(UC[\w-]{22})|(@[\w.-]+)|c\/([\w.-]+)|user\/([\w.-]+))/i.exec(s);
  if (m) return m[1] || m[2] || m[3] || m[4];
  if (/^UC[\w-]{22}$/.test(s)) return s;
  return s.startsWith('@') ? s : '@' + s.replace(/^\/+/, '');
}

/** Canal de YouTube: nombre, avatar, suscriptores y últimos vídeos (con miniaturas descargadas). */
async function youtubeChannel(input, max = 15) {
  const h = cleanHandle(input);
  if (!h || h === '@') throw new Error('Escribe el @ del canal');
  let channelId = /^UC[\w-]{22}$/.test(h) ? h : null;
  const pageUrl = channelId ? `https://www.youtube.com/channel/${channelId}` : `https://www.youtube.com/${h}`;
  const res = await fetch(pageUrl, { headers: HEADERS });
  if (!res.ok) throw new Error(`No encuentro el canal ${h} en YouTube`);
  const html = await res.text();
  channelId = channelId
    || /<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{22})"/.exec(html)?.[1]
    || /"externalId":"(UC[\w-]{22})"/.exec(html)?.[1]
    || /<meta itemprop="identifier" content="(UC[\w-]{22})"/.exec(html)?.[1];
  if (!channelId) throw new Error(`No encuentro el canal ${h} en YouTube`);
  const name = decode(/<meta property="og:title" content="([^"]*)"/.exec(html)?.[1]) || h;
  const avatarUrl = decode(/<meta property="og:image" content="([^"]*)"/.exec(html)?.[1]);
  const subs = decode(/"accessibilityLabel":"([^"]*?suscriptor[^"]*?)(?: y [^"]*)?"/.exec(html)?.[1]
    || /"subscriberCountText":\{"simpleText":"([^"]+)"/.exec(html)?.[1] || '');
  const handle = /"canonicalBaseUrl":"\/(@[^"]+)"/.exec(html)?.[1] || (h.startsWith('@') ? h : '');

  const rss = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`, { headers: HEADERS });
  const xml = rss.ok ? await rss.text() : '';
  const entries = xml.split('<entry>').slice(1, max + 1);
  const kind = 'yt-' + channelId;
  const videos = [];
  for (const e of entries) {
    const id = /<yt:videoId>([^<]+)</.exec(e)?.[1];
    if (!id) continue;
    const link = /<link rel="alternate" href="([^"]+)"/.exec(e)?.[1] || '';
    const thumb = await download(`https://i.ytimg.com/vi/${id}/mqdefault.jpg`, kind);
    videos.push({
      id,
      title: decode(/<title>([^<]*)<\/title>/.exec(e)?.[1]),
      date: Date.parse(/<published>([^<]+)</.exec(e)?.[1] || '') || null,
      views: Number(/<media:statistics views="(\d+)"/.exec(e)?.[1] || 0),
      short: /\/shorts\//.test(link),
      url: link || `https://www.youtube.com/watch?v=${id}`,
      image: thumb,
    });
  }
  return { platform: 'youtube', handle, channelId, name, subscribers: subs, avatar: await download(avatarUrl, kind), items: videos, fetchedAt: Date.now() };
}

// Lector del perfil en la página, por red (se ejecuta dentro de la ventana oculta).
const READERS = {
  instagram: (handle) => `https://www.instagram.com/${handle}/`,
  tiktok: (handle) => `https://www.tiktok.com/@${handle}`,
  x: (handle) => `https://x.com/${handle}/media`,
  threads: (handle) => `https://www.threads.com/@${handle}`,
  facebook: (handle) => `https://www.facebook.com/${handle}/photos`,
  linkedin: (handle) => (handle.startsWith('company/') ? `https://www.linkedin.com/${handle}/posts/` : `https://www.linkedin.com/in/${handle.replace(/^in\//, '')}/recent-activity/images/`),
};
const NAMES = { instagram: 'Instagram', tiktok: 'TikTok', x: 'X', threads: 'Threads', facebook: 'Facebook', linkedin: 'LinkedIn', bluesky: 'Bluesky', pinterest: 'Pinterest' };

/** Deja solo el usuario: acepta @usuario, usuario o la URL del perfil (en LinkedIn, in/usuario o company/empresa). */
function cleanUser(platform, input) {
  let s = String(input || '').trim();
  if (platform === 'linkedin') {
    const m = /linkedin\.com\/(in|company)\/([^/?#]+)/i.exec(s) || /^(in|company)\/([^/?#]+)/i.exec(s);
    return m ? (m[1].toLowerCase() === 'company' ? 'company/' : '') + m[2] : s.replace(/^@/, '').replace(/[/?#].*$/, '');
  }
  s = s.replace(/^https?:\/\/[^/]+\//, '').replace(/^@/, '').replace(/[/?#].*$/, '');
  return s.replace(/^@/, '');
}

const EXTRACT = `(() => {
  const host = location.hostname;
  const meta = (p) => document.querySelector('meta[property="' + p + '"]')?.content || '';
  const txt = (s) => document.querySelector(s)?.textContent?.trim() || '';
  const out = { items: [], stats: {}, name: '', bio: '', avatar: '', login: false };
  if (host.includes('instagram')) {
    out.login = !!document.querySelector('input[name="password"]') && !document.querySelector('header');
    const desc = meta('og:description');
    const m = /([\\d.,]+\\s*(?:mil|M|K)?)\\s*(?:seguidores|Followers).*?([\\d.,]+\\s*(?:mil|M|K)?)\\s*(?:seguidos|Following).*?([\\d.,]+\\s*(?:mil|M|K)?)\\s*(?:publicaciones|Posts)/i.exec(desc);
    if (m) out.stats = { followers: m[1], following: m[2], posts: m[3] };
    out.name = (meta('og:title').split('(')[0] || '').trim();
    out.avatar = document.querySelector('header img')?.src || meta('og:image');
    const skip = new Set([location.pathname.split('/')[1], out.name].map((x) => (x || '').toLowerCase()));
    out.bio = [...document.querySelectorAll('header section span[dir="auto"], header section div[dir="auto"]')]
      .map((e) => e.textContent.trim())
      .filter((t) => t.length > 3 && !skip.has(t.toLowerCase()) && !/seguidores|followers|publicaciones|posts|seguidos|following/i.test(t))
      .sort((a, b) => b.length - a.length)[0] || '';
    for (const a of document.querySelectorAll('a[href*="/p/"], a[href*="/reel/"]')) {
      const img = a.querySelector('img');
      if (!img?.src) continue;
      const icon = a.querySelector('svg[aria-label]')?.getAttribute('aria-label') || '';
      out.items.push({ src: img.currentSrc || img.src, alt: img.alt || '', url: a.href,
        kind: a.href.includes('/reel/') || /clip|reel|v[ií]deo/i.test(icon) ? 'reel' : /carrusel|carousel|secuencia/i.test(icon) ? 'carousel' : 'image' });
    }
  } else if (host.includes('tiktok')) {
    out.stats = { following: txt('[data-e2e="following-count"]'), followers: txt('[data-e2e="followers-count"]'), likes: txt('[data-e2e="likes-count"]') };
    out.name = txt('[data-e2e="user-subtitle"]') || txt('[data-e2e="user-title"]');
    out.bio = txt('[data-e2e="user-bio"]');
    out.avatar = document.querySelector('[data-e2e="user-avatar"] img')?.src || '';
    for (const it of document.querySelectorAll('[data-e2e="user-post-item"]')) {
      const img = it.querySelector('img');
      if (!img?.src) continue;
      out.items.push({ src: img.currentSrc || img.src, alt: img.alt || '', url: it.querySelector('a')?.href || '', views: it.querySelector('[data-e2e="video-views"]')?.textContent || '', kind: 'video' });
    }
  } else if (!host.includes('x.com') && !host.includes('twitter')) {
    // Threads, Facebook y LinkedIn: datos del perfil por sus etiquetas y las imágenes grandes de las publicaciones.
    out.login = !!document.querySelector('input[type="password"]') || /\\/login|\\/checkpoint|\\/authwall|\\/uas\\//.test(location.pathname);
    out.name = (meta('og:title') || document.title).split(/[|(•·]/)[0].trim();
    out.bio = meta('og:description') || meta('description');
    out.avatar = meta('og:image');
    const m = /([\\d.,]+\\s*(?:mil|M|K)?)\\s*(?:seguidores|followers)/i.exec(document.body.innerText || '');
    if (m) out.stats = { followers: m[1] };
    const post = host.includes('threads') ? /\\/post\\// : host.includes('facebook') ? /\\/photo|\\/posts\\/|fbid=/ : /\\/feed\\/update\\/|\\/posts\\/|activity/;
    for (const img of document.images) {
      const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
      if (w < 150 || h < 150 || !/^https:/.test(img.currentSrc || img.src)) continue;
      if (/profile|perfil|avatar/i.test(img.alt || '') || /profile-displayphoto|profile-framedphoto/.test(img.src)) continue;
      const a = img.closest('a');
      const url = a && post.test(a.href) ? a.href : (a?.href || '');
      out.items.push({ src: img.currentSrc || img.src, alt: img.alt || '', url: url || img.src, kind: 'image' });
    }
  } else {
    out.login = location.pathname.includes('/login') || location.pathname.includes('/i/flow');
    for (const a of document.querySelectorAll('a[href*="/photo/"], a[href*="/video/"]')) {
      const img = a.querySelector('img');
      if (img?.src) out.items.push({ src: img.src, alt: img.alt || '', url: a.href, kind: a.href.includes('/video/') ? 'video' : 'image' });
    }
    out.avatar = document.querySelector('a[href$="/photo"] img')?.src || '';
  }
  const seen = new Set();
  out.items = out.items.filter((i) => !seen.has(i.url || i.src) && seen.add(i.url || i.src));
  return out;
})()`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Bluesky: perfil y últimas publicaciones con imagen por su API pública (no hace falta sesión ni claves). */
async function bluesky(handle, max = 18) {
  const h = handle.includes('.') ? handle : `${handle}.bsky.social`;
  const api = (m, q) => fetch(`https://public.api.bsky.app/xrpc/${m}?${new URLSearchParams(q)}`, { headers: { 'User-Agent': UA } })
    .then((r) => (r.ok ? r.json() : r.status === 400 ? null : Promise.reject(new Error(`Bluesky respondió ${r.status}`))));
  const p = await api('app.bsky.actor.getProfile', { actor: h });
  if (!p) throw new Error(`No existe la cuenta @${h} en Bluesky.`);
  const feed = await api('app.bsky.feed.getAuthorFeed', { actor: p.did, filter: 'posts_with_media', limit: '40' });
  const kind = `bluesky-${p.handle}`;
  const items = [];
  for (const { post } of feed?.feed ?? []) {
    if (post.author?.did !== p.did) continue;
    const e = post.embed?.media ?? post.embed;
    const thumb = e?.images?.[0]?.thumb || e?.thumbnail;
    if (!thumb) continue;
    const image = await download(thumb, kind);
    if (image) items.push({ id: post.uri, title: String(post.record?.text || '').slice(0, 200), url: `https://bsky.app/profile/${p.handle}/post/${post.uri.split('/').pop()}`, kind: e.thumbnail ? 'video' : 'image', views: '', image });
    if (items.length >= max) break;
  }
  const n = (x) => (x == null ? '' : String(x));
  return { platform: 'bluesky', handle: p.handle, name: p.displayName || p.handle, bio: p.description || '', stats: { followers: n(p.followersCount), following: n(p.followsCount), posts: n(p.postsCount) }, avatar: await download(p.avatar, kind), items, fetchedAt: Date.now() };
}

/** Pinterest: el RSS público del perfil (últimos pines con su imagen). */
async function pinterest(handle, max = 18) {
  const r = await fetch(`https://www.pinterest.com/${encodeURIComponent(handle)}/feed.rss`, { headers: HEADERS });
  if (r.status === 404) throw new Error(`No he encontrado @${handle} en Pinterest. ¿Es correcto el usuario?`);
  if (!r.ok) throw new Error(`Pinterest respondió ${r.status}`);
  const xml = await r.text();
  const tag = (src, t) => decode((new RegExp(`<${t}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${t}>`).exec(src) || [])[1] || '').trim();
  const kind = `pinterest-${handle}`;
  const items = [];
  for (const [, it] of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const src = (/<img[^>]+src="([^"]+)"/.exec(decode(tag(it, 'description'))) || [])[1];
    const image = await download(src, kind);
    if (image) items.push({ id: tag(it, 'guid') || tag(it, 'link'), title: tag(it, 'title').slice(0, 200), url: tag(it, 'link'), kind: 'image', views: '', image });
    if (items.length >= max) break;
  }
  if (!items.length) throw new Error(`No he encontrado pines públicos en @${handle}.`);
  const head = xml.split('<item>')[0];
  return { platform: 'pinterest', handle, name: tag(head, 'title').replace(/^Pinterest\s*[-–]\s*/i, ''), bio: tag(head, 'description'), stats: {}, avatar: null, items, fetchedAt: Date.now() };
}

/** Lee tu perfil con la sesión guardada del proyecto (o la fuente pública de la red, si la tiene). */
async function profile(projectId, platform, handle, max = 18) {
  const h = cleanUser(platform, handle);
  if (!h) throw new Error('Escribe tu @ en esta red');
  if (platform === 'bluesky') return bluesky(h, max);
  if (platform === 'pinterest') return pinterest(h, max);
  const urlFor = READERS[platform];
  if (!urlFor) throw new Error('Esta red no tiene cuadrícula de perfil');
  const part = scope.partition(projectId, platform);
  const ses = session.fromPartition(part);
  ses.setUserAgent(UA);
  const win = new BrowserWindow({ show: false, width: 1280, height: 1600, webPreferences: { partition: part, sandbox: true, contextIsolation: true, nodeIntegration: false } });
  win.webContents.setAudioMuted(true);
  try {
    await win.loadURL(urlFor(h)).catch(() => {});
    let data = null;
    for (let i = 0; i < 8; i++) {
      await sleep(1500);
      data = await win.webContents.executeJavaScript(EXTRACT).catch(() => null);
      if (data?.items?.length >= Math.min(max, 9)) break;
      if (i >= 2) await win.webContents.executeJavaScript('window.scrollBy(0, 1400)').catch(() => {});
    }
    if (!data || (!data.items.length && data.login)) {
      throw new Error(`Inicia sesión en ${NAMES[platform]} en este proyecto (Proyecto → Redes y cuentas → Sesiones) y vuelve a intentarlo.`);
    }
    if (!data.items.length) throw new Error(`No he encontrado publicaciones en @${h}. ¿Es correcto el usuario?`);
    const kind = `${platform}-${h.replace(/[\\/]/g, '-')}`;
    const get = (u) => download(u, kind, (url, o) => ses.fetch(url, o));
    const items = [];
    for (const it of data.items.slice(0, max)) {
      const image = await get(it.src);
      if (image) items.push({ id: it.url || it.src, title: it.alt.slice(0, 200), url: it.url, kind: it.kind, views: it.views || '', image });
    }
    return { platform, handle: h, name: data.name, bio: data.bio, stats: data.stats, avatar: await get(data.avatar), items, fetchedAt: Date.now() };
  } finally {
    if (!win.isDestroyed()) win.destroy();
  }
}

module.exports = { youtubeChannel, profile, cleanUser };
