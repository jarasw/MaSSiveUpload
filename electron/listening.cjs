// Escucha social (como Brand24, pero gratis): busca menciones públicas de tus temas en fuentes abiertas.
// - Sin API de pago ni claves: Google Noticias (RSS), YouTube (página de búsqueda), Bluesky y Hacker News (API pública),
//   Mastodon (solo hashtags). Las webs que bloquean lecturas automáticas (Reddit, Steam…) no se usan.
// - X (opcional) usa la sesión del proyecto: lee la búsqueda como si la abrieras tú.
// Solo se ejecuta cuando lo pides o cada pocas horas si lo activas en Ajustes.
const crypto = require('node:crypto');
// Electron solo hace falta para las fuentes con navegador (así el resto se puede probar con Node).
const electron = () => require('electron');
const scope = () => require('./scope.cjs');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hash = (s) => crypto.createHash('sha1').update(String(s)).digest('hex').slice(0, 14);
const decode = (s) => String(s ?? '')
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
const strip = (html) => decode(String(html ?? '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' ')).replace(/[ \t]+/g, ' ').trim();
const clip = (s, n = 600) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

async function getText(url, headers = {}) {
  const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8', Cookie: 'SOCS=CAI; CONSENT=YES+1', ...headers } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.text();
}

/** «hace 3 días», «2 hours ago»… → fecha aproximada. */
function relativeTime(s, now = Date.now()) {
  const m = /(\d+)\s*(segundo|second|minuto|minute|hora|hour|día|dia|day|semana|week|mes|month|año|ano|year)/i.exec(String(s || ''));
  if (!m) return null;
  const n = Number(m[1]);
  const u = m[2].toLowerCase();
  const unit = /^seg|^sec/.test(u) ? 1e3 : /^min/.test(u) ? 6e4 : /^hora|^hour/.test(u) ? 36e5 : /^d/.test(u) ? 864e5 : /^sem|^week/.test(u) ? 6048e5 : /^mes|^month/.test(u) ? 2592e6 : 31536e6;
  return now - n * unit;
}
const num = (s) => {
  if (s == null) return undefined;
  if (typeof s === 'number') return s;
  const t = String(s).toLowerCase().replace(/ /g, ' ');
  const m = /([\d.,]+)\s*(mil|k|m|mill)?/.exec(t);
  if (!m) return undefined;
  let v = m[2] ? parseFloat(m[1].replace(/\.(?=\d{3}\b)/g, '').replace(',', '.')) : parseFloat(m[1].replace(/[.,](?=\d{3}\b)/g, ''));
  if (m[2] === 'mil' || m[2] === 'k') v *= 1e3;
  if (m[2] === 'm' || m[2] === 'mill') v *= 1e6;
  return Number.isFinite(v) ? Math.round(v) : undefined;
};

// ---------- Fuentes abiertas ----------
async function news(q, lang = 'es') {
  const loc = lang === 'en' ? 'hl=en-US&gl=US&ceid=US:en' : 'hl=es&gl=ES&ceid=ES:es';
  const xml = await getText(`https://news.google.com/rss/search?q=${encodeURIComponent(q)}+when:30d&${loc}`);
  return xml.split('<item>').slice(1, 41).map((it) => {
    const link = decode(/<link>([\s\S]*?)<\/link>/.exec(it)?.[1]);
    const title = decode(/<title>([\s\S]*?)<\/title>/.exec(it)?.[1]);
    const src = decode(/<source[^>]*>([\s\S]*?)<\/source>/.exec(it)?.[1]);
    return {
      id: 'news:' + hash(link), source: 'news', url: link, author: src || 'Noticias', title,
      text: clip(title.replace(new RegExp(`\\s+-\\s+${(src || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`), '')), at: Date.parse(/<pubDate>([\s\S]*?)<\/pubDate>/.exec(it)?.[1] || '') || Date.now(),
    };
  });
}

function findAll(obj, key, out = []) {
  if (!obj || typeof obj !== 'object') return out;
  if (Array.isArray(obj)) { for (const x of obj) findAll(x, key, out); return out; }
  for (const [k, v] of Object.entries(obj)) { if (k === key) out.push(v); else if (v && typeof v === 'object') findAll(v, key, out); }
  return out;
}
const runs = (x) => (x?.runs ? x.runs.map((r) => r.text).join('') : x?.simpleText ?? '');

async function youtube(q) {
  // sp=CAI%3D: ordenado por fecha de subida.
  const html = await getText(`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}&sp=CAI%253D&hl=es&gl=ES`);
  const json = /var ytInitialData = (\{[\s\S]*?\});<\/script>/.exec(html)?.[1];
  if (!json) throw new Error('YouTube no ha devuelto resultados');
  const vids = findAll(JSON.parse(json), 'videoRenderer').slice(0, 30);
  return vids.filter((v) => v.videoId).map((v) => ({
    id: 'youtube:' + v.videoId, source: 'youtube', url: `https://www.youtube.com/watch?v=${v.videoId}`,
    author: runs(v.ownerText) || runs(v.longBylineText), title: runs(v.title),
    text: clip([runs(v.title), findAll(v, 'snippetText').map(runs).join(' ') || runs(v.descriptionSnippet)].filter(Boolean).join(' — ')),
    at: relativeTime(runs(v.publishedTimeText)) ?? Date.now(), views: num(runs(v.viewCountText)),
  }));
}

async function hackernews(q) {
  const r = JSON.parse(await getText(`https://hn.algolia.com/api/v1/search_by_date?query=${encodeURIComponent(q)}&tags=(story,comment)&hitsPerPage=40`));
  return (r.hits ?? []).map((h) => ({
    id: 'hn:' + h.objectID, source: 'hn', url: `https://news.ycombinator.com/item?id=${h.objectID}`, author: h.author,
    title: h.title || h.story_title || '', text: clip(strip(h.comment_text || h.story_text || h.title || '')), at: (h.created_at_i ?? 0) * 1000 || Date.now(),
    likes: h.points ?? undefined, comments: h.num_comments ?? undefined,
  }));
}

async function bluesky(q) {
  const r = JSON.parse(await getText(`https://api.bsky.app/xrpc/app.bsky.feed.searchPosts?q=${encodeURIComponent(q)}&limit=50&sort=latest`, { Accept: 'application/json' }));
  return (r.posts ?? []).map((p) => {
    const rkey = String(p.uri).split('/').pop();
    return {
      id: 'bluesky:' + hash(p.uri), source: 'bluesky', url: `https://bsky.app/profile/${p.author?.handle}/post/${rkey}`,
      author: p.author?.displayName || p.author?.handle, handle: p.author?.handle, text: clip(String(p.record?.text ?? '')),
      at: Date.parse(p.record?.createdAt || p.indexedAt) || Date.now(),
      likes: p.likeCount, comments: p.replyCount, shares: (p.repostCount ?? 0) + (p.quoteCount ?? 0),
    };
  });
}

async function mastodon(tag) {
  const t = String(tag).replace(/^#/, '').replace(/\s+/g, '');
  if (!t) return [];
  const list = JSON.parse(await getText(`https://mastodon.social/api/v1/timelines/tag/${encodeURIComponent(t)}?limit=40`, { Accept: 'application/json' }));
  return list.map((s) => ({
    id: 'mastodon:' + s.id, source: 'mastodon', url: s.url || s.uri, author: s.account?.display_name || s.account?.acct, handle: s.account?.acct,
    followers: s.account?.followers_count, text: clip(strip(s.content)), at: Date.parse(s.created_at) || Date.now(),
    likes: s.favourites_count, comments: s.replies_count, shares: s.reblogs_count,
  }));
}

// ---------- X: con la sesión del proyecto ----------
const X_EXTRACT = `(() => {
  const out = { login: location.pathname.includes('/login') || location.pathname.includes('/i/flow'), items: [] };
  for (const a of document.querySelectorAll('article[data-testid="tweet"]')) {
    const time = a.querySelector('time');
    const link = time?.closest('a')?.href || '';
    const label = (sel) => a.querySelector(sel)?.getAttribute('aria-label') || '';
    const n = (s) => (/([\\d.,]+\\s*(?:mil|k|m)?)/i.exec(s) || [])[1] || '';
    out.items.push({
      link, at: time?.getAttribute('datetime') || '', text: a.querySelector('[data-testid="tweetText"]')?.innerText || '',
      author: a.querySelector('[data-testid="User-Name"]')?.innerText?.split('\\n')[0] || '',
      handle: (a.querySelector('[data-testid="User-Name"] a[href^="/"]')?.getAttribute('href') || '').slice(1),
      replies: n(label('[data-testid="reply"]')), shares: n(label('[data-testid="retweet"]')), likes: n(label('[data-testid="like"]')),
      views: n(a.querySelector('a[href$="/analytics"]')?.getAttribute('aria-label') || ''),
    });
  }
  return out;
})()`;

async function x(q, projectId) {
  const { BrowserWindow, session } = electron();
  const part = scope().partition(projectId, 'x');
  const ses = session.fromPartition(part);
  ses.setUserAgent(UA);
  const win = new BrowserWindow({ show: false, width: 1280, height: 1800, webPreferences: { partition: part, sandbox: true, contextIsolation: true, nodeIntegration: false } });
  win.webContents.setAudioMuted(true);
  try {
    await win.loadURL(`https://x.com/search?q=${encodeURIComponent(q)}&src=typed_query&f=live`).catch(() => {});
    let data = null;
    for (let i = 0; i < 7; i++) {
      await sleep(1500);
      data = await win.webContents.executeJavaScript(X_EXTRACT).catch(() => null);
      if (data?.login) throw new Error('Inicia sesión en X en este proyecto (Proyecto → Redes y cuentas) para buscar menciones en X.');
      if (data?.items?.length >= 15) break;
      if (i >= 2) await win.webContents.executeJavaScript('window.scrollBy(0, 1600)').catch(() => {});
    }
    return (data?.items ?? []).filter((t) => t.link).map((t) => ({
      id: 'x:' + (/status\/(\d+)/.exec(t.link)?.[1] ?? hash(t.link)), source: 'x', url: t.link, author: t.author || t.handle, handle: t.handle,
      text: clip(t.text), at: Date.parse(t.at) || Date.now(), likes: num(t.likes), comments: num(t.replies), shares: num(t.shares), views: num(t.views),
    }));
  } finally {
    if (!win.isDestroyed()) win.destroy();
  }
}

const SOURCES = { news, youtube, hn: hackernews, bluesky, mastodon, x };

/** Busca menciones de `query` en una fuente. opts: { projectId, lang } */
async function search(source, query, opts = {}) {
  const fn = SOURCES[source];
  if (!fn) throw new Error('Fuente no disponible');
  const q = String(query || '').trim();
  if (!q) return [];
  if (source === 'x') return fn(q, opts.projectId);
  if (source === 'news') return fn(q, opts.lang);
  return fn(q);
}

module.exports = { search, relativeTime, SOURCES: Object.keys(SOURCES) };
