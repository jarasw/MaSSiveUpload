// Flujo OAuth 2.0 para apps de escritorio: abre el navegador del sistema y recoge
// el código en un servidor local temporal (solo escucha en este equipo).
const http = require('node:http');
const crypto = require('node:crypto');
const { shell } = require('electron');

const PAGE = (ok, msg) => `<!doctype html><meta charset="utf-8"><title>MaSSive Upload</title>
<body style="font-family:Segoe UI,system-ui;background:#0e0f13;color:#e9eaee;display:grid;place-items:center;height:100vh;margin:0">
<div style="text-align:center"><div style="font-size:48px">${ok ? '✅' : '⚠️'}</div><h2>${msg}</h2>
<p style="color:#9097a6">Ya puedes cerrar esta pestaña y volver a MaSSive Upload.</p></div></body>`;

const b64url = (buf) => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

function pkce() {
  const verifier = b64url(crypto.randomBytes(48));
  const challenge = b64url(crypto.createHash('sha256').update(verifier).digest());
  return { verifier, challenge };
}

/**
 * Escucha en 127.0.0.1 y ::1 (sin abrir el cortafuegos) en el puerto indicado (0 = aleatorio).
 * @returns {Promise<{port:number, wait:(state:string)=>Promise<URLSearchParams>, close:()=>void}>}
 */
async function loopback(port = 0, callbackPath = '/') {
  let resolveFn;
  let rejectFn;
  const result = new Promise((res, rej) => { resolveFn = res; rejectFn = rej; });

  const handler = (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (url.pathname !== callbackPath) {
      res.writeHead(404).end();
      return;
    }
    const err = url.searchParams.get('error');
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(PAGE(!err, err ? 'No se pudo conectar la cuenta' : 'Cuenta conectada'));
    if (err) rejectFn(new Error(url.searchParams.get('error_description') || err));
    else resolveFn(url.searchParams);
  };

  const servers = [];
  const listen = (host, p) => new Promise((res, rej) => {
    const s = http.createServer(handler);
    s.once('error', rej);
    s.listen(p, host, () => { servers.push(s); res(s.address().port); });
  });

  const actual = await listen('127.0.0.1', port);
  // localhost puede resolver a IPv6 en Windows: escuchamos también ahí (si está disponible).
  await listen('::1', actual).catch(() => {});

  const close = () => servers.forEach((s) => s.close());
  const timer = setTimeout(() => rejectFn(new Error('Tiempo de espera agotado (5 min). Vuelve a intentarlo.')), 5 * 60_000);

  return {
    port: actual,
    async wait(state) {
      try {
        const params = await result;
        if (params.get('state') !== state) throw new Error('Respuesta OAuth no válida (state).');
        return params;
      } finally {
        clearTimeout(timer);
        close();
      }
    },
    close,
  };
}

async function openBrowser(url) {
  await shell.openExternal(url);
}

/** Petición x-www-form-urlencoded a un endpoint de tokens. */
async function tokenRequest(url, params) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: new URLSearchParams(params).toString(),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error_description || json.error || `Error ${res.status} al obtener el token`);
  return json;
}

module.exports = { loopback, openBrowser, tokenRequest, pkce, randomState: () => b64url(crypto.randomBytes(16)) };
