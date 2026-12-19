// Conector de inteligencia artificial: la app funciona con la IA que elijas.
// - claude:  Claude Code con la sesión de tu plan (claude.cjs). Sin API de pago.
// - chatgpt: Codex CLI de OpenAI con «Iniciar sesión con ChatGPT» (usa tu plan de ChatGPT, sin API).
// - gemini:  API de Gemini con una clave gratuita de Google AI Studio (nivel gratuito, con límites diarios).
// - local:   cualquier servidor compatible con OpenAI: Ollama o LM Studio en tu equipo (gratis y sin internet),
//            u otros servicios con nivel gratuito (OpenRouter, Groq…).
// Todas reciben el mismo prompt de sistema (idioma + contexto del proyecto) y emiten los mismos eventos que Claude:
// {id,type:'delta',text} {id,type:'tool',name,input} {id,type:'done',text,error?}
// Las claves se guardan cifradas con Windows (secrets.cjs) y nunca vuelven a la interfaz.
const { spawn, execFile } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const claude = require('./claude.cjs');

const PROVIDERS = ['claude', 'chatgpt', 'gemini', 'local'];
const LABEL = { claude: 'Claude', chatgpt: 'ChatGPT', gemini: 'Gemini', local: 'IA local' };
/** Modelo de Gemini según el nivel que pide la app (haiku = rápido, sonnet = equilibrado, opus = máximo). */
const GEMINI_TIER = { haiku: 'gemini-flash-lite-latest', sonnet: 'gemini-flash-latest', opus: 'gemini-pro-latest' };
const GEMINI_FALLBACK = { 'gemini-pro-latest': 'gemini-flash-latest', 'gemini-flash-latest': 'gemini-flash-lite-latest' };
const LOCAL_PRESETS = {
  ollama: 'http://127.0.0.1:11434/v1',
  lmstudio: 'http://127.0.0.1:1234/v1',
  openrouter: 'https://openrouter.ai/api/v1',
  groq: 'https://api.groq.com/openai/v1',
};
const NS = 'ai';
const geminiBase = () => process.env.MSU_GEMINI_BASE || 'https://generativelanguage.googleapis.com';

let store = null;
const running = new Map();

/** `secrets` (o un almacén en memoria en las pruebas) con get(ns) y set(ns, patch). */
function init(secretStore) {
  store = secretStore;
}

function cfg() {
  const c = { provider: 'claude', ...(store?.get(NS) ?? {}) };
  if (!PROVIDERS.includes(c.provider)) c.provider = 'claude';
  return c;
}

/** Lo que ve la interfaz: sin claves. */
function config() {
  const c = cfg();
  return {
    provider: c.provider,
    label: LABEL[c.provider],
    gemini: { hasKey: !!c.geminiKey, model: c.geminiModel || '' },
    chatgpt: { path: c.codexPath || '', model: c.codexModel || '' },
    local: { preset: c.localPreset || 'ollama', baseUrl: c.localBase || LOCAL_PRESETS.ollama, model: c.localModel || '', hasKey: !!c.localKey },
  };
}

const clean = (v, max = 300) => (typeof v === 'string' ? v.trim().slice(0, max) : undefined);

function setConfig(patch = {}) {
  const next = {};
  if (PROVIDERS.includes(patch.provider)) next.provider = patch.provider;
  if ('geminiKey' in patch) next.geminiKey = clean(patch.geminiKey) || null;
  if ('geminiModel' in patch) next.geminiModel = clean(patch.geminiModel, 80) || null;
  if ('codexPath' in patch) next.codexPath = clean(patch.codexPath, 500) || null;
  if ('codexModel' in patch) next.codexModel = clean(patch.codexModel, 80) || null;
  if ('localPreset' in patch) next.localPreset = LOCAL_PRESETS[patch.localPreset] || patch.localPreset === 'custom' ? patch.localPreset : 'ollama';
  if ('localBase' in patch) {
    const b = clean(patch.localBase, 300);
    next.localBase = b && /^https?:\/\/[^\s]+$/i.test(b) ? b.replace(/\/+$/, '') : null;
  }
  if ('localModel' in patch) next.localModel = clean(patch.localModel, 120) || null;
  if ('localKey' in patch) next.localKey = clean(patch.localKey) || null;
  store.set(NS, next);
  return config();
}

// ---------- Utilidades ----------
const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };
const mimeOf = (f) => MIME[path.extname(f).slice(1).toLowerCase()] || 'image/png';

/** Quita los bloques <think>…</think> de los modelos que razonan en voz alta (DeepSeek R1, Qwen…), también a trozos. */
function thinkFilter() {
  let buf = '';
  let inThink = false;
  return {
    push(chunk) {
      buf += chunk;
      let out = '';
      for (;;) {
        if (inThink) {
          const end = buf.indexOf('</think>');
          if (end < 0) { buf = buf.slice(-8); return out; }
          buf = buf.slice(end + 8).replace(/^\s+/, '');
          inThink = false;
        } else {
          const start = buf.indexOf('<think>');
          if (start < 0) {
            // Guarda un posible «<thi…» cortado al final.
            const keep = Math.max(0, buf.length - 7);
            const cut = buf.lastIndexOf('<', buf.length - 1);
            const at = cut >= keep ? cut : buf.length;
            out += buf.slice(0, at);
            buf = buf.slice(at);
            return out;
          }
          out += buf.slice(0, start);
          buf = buf.slice(start + 7);
          inThink = true;
        }
      }
    },
    flush() { const r = inThink ? '' : buf; buf = ''; return r; },
  };
}

/** Lee un cuerpo SSE (data: …) y llama a onData con cada JSON. */
async function readSse(res, onData) {
  const decoder = new TextDecoder();
  let buffer = '';
  for await (const chunk of res.body) {
    buffer += decoder.decode(chunk, { stream: true });
    let nl;
    while ((nl = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, nl).trim();
      buffer = buffer.slice(nl + 1);
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (!data || data === '[DONE]') continue;
      let j;
      try { j = JSON.parse(data); } catch { continue; /* línea incompleta o no JSON */ }
      onData(j);
    }
  }
}

async function errorText(res) {
  const raw = await res.text().catch(() => '');
  try {
    const j = JSON.parse(raw);
    const e = Array.isArray(j) ? j[0]?.error : j.error;
    return (typeof e === 'string' ? e : e?.message) || raw.slice(0, 300);
  } catch { return raw.slice(0, 300); }
}

// ---------- Gemini (API con clave gratuita de Google AI Studio) ----------
async function askGemini(req, emit, signal) {
  const c = cfg();
  if (!c.geminiKey) throw new Error('Falta tu clave gratuita de Gemini. Créala en aistudio.google.com/apikey y pégala en Ajustes → Inteligencia artificial.');
  const parts = claude.imageFiles(req).map((f) => ({ inline_data: { mime_type: mimeOf(f), data: fs.readFileSync(f).toString('base64') } }));
  parts.push({ text: String(req.prompt ?? '') });
  let model = c.geminiModel || GEMINI_TIER[req.model] || GEMINI_TIER.sonnet;
  let web = req.web !== false;
  const sent = new Set();
  for (let attempt = 0; attempt < 4; attempt++) {
    const body = {
      system_instruction: { parts: [{ text: claude.systemFor(req) }] },
      contents: [{ role: 'user', parts }],
      ...(web ? { tools: [{ google_search: {} }] } : {}),
    };
    const res = await fetch(`${geminiBase()}/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`, {
      method: 'POST', signal,
      headers: { 'content-type': 'application/json', 'x-goog-api-key': c.geminiKey },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const msg = await errorText(res);
      // Sin búsqueda de Google si este modelo o la cuota no la permiten; con un modelo menor si el elegido no está disponible.
      if (web && res.status === 400 && /search|tool|grounding/i.test(msg)) { web = false; continue; }
      if (!c.geminiModel && [403, 404, 429].includes(res.status) && GEMINI_FALLBACK[model]) { model = GEMINI_FALLBACK[model]; continue; }
      if (res.status === 400 && /api key|API_KEY/i.test(msg) || res.status === 401 || res.status === 403) throw new Error('La clave de Gemini no es válida o no tiene permiso. Revísala en Ajustes → Inteligencia artificial.');
      if (res.status === 429) throw new Error('Has llegado al límite gratuito de Gemini por ahora (se renueva cada día). Prueba más tarde o elige otra IA en Ajustes.');
      throw new Error(`Gemini: ${msg || res.status}`);
    }
    let text = '';
    await readSse(res, (j) => {
      const cand = j.candidates?.[0];
      for (const q of cand?.groundingMetadata?.webSearchQueries ?? []) {
        if (sent.has(q)) continue;
        sent.add(q);
        emit({ id: req.id, type: 'tool', name: 'WebSearch', input: { query: q } });
      }
      for (const p of cand?.content?.parts ?? []) {
        if (typeof p.text === 'string' && p.text && !p.thought) { text += p.text; emit({ id: req.id, type: 'delta', text: p.text }); }
      }
      if (j.error) throw new Error(j.error.message || 'Error de Gemini');
    });
    return text;
  }
  throw new Error('Gemini no respondió. Prueba otra vez en un momento.');
}

// ---------- Compatible con OpenAI (Ollama, LM Studio, OpenRouter, Groq…) ----------
async function localModels(c = cfg()) {
  const base = c.localBase || LOCAL_PRESETS.ollama;
  const res = await fetch(`${base}/models`, { headers: c.localKey ? { authorization: `Bearer ${c.localKey}` } : {}, signal: AbortSignal.timeout(6000) });
  if (!res.ok) throw new Error(await errorText(res));
  const j = await res.json();
  return (j.data ?? j.models ?? []).map((m) => m.id ?? m.name).filter(Boolean);
}

function localError(e, base) {
  const s = String(e?.cause?.code || e?.message || e);
  if (/ECONNREFUSED|fetch failed|ENOTFOUND|EHOSTUNREACH/i.test(s)) {
    return /127\.0\.0\.1|localhost/.test(base)
      ? `No hay ninguna IA local abierta en ${base}. Abre Ollama o LM Studio (con el servidor activado) y vuelve a probar.`
      : `No se pudo conectar con ${base}. Revisa la dirección y tu conexión.`;
  }
  return s;
}

async function askLocal(req, emit, signal) {
  const c = cfg();
  const base = c.localBase || LOCAL_PRESETS.ollama;
  let model = c.localModel;
  try {
    if (!model) model = (await localModels(c))[0];
  } catch (e) { throw new Error(localError(e, base)); }
  if (!model) throw new Error('No hay ningún modelo descargado en tu IA local. En Ollama, por ejemplo: «ollama pull llama3.2».');
  const files = claude.imageFiles(req);
  const user = files.length
    ? [{ type: 'text', text: String(req.prompt ?? '') }, ...files.map((f) => ({ type: 'image_url', image_url: { url: `data:${mimeOf(f)};base64,${fs.readFileSync(f).toString('base64')}` } }))]
    : String(req.prompt ?? '');
  let res;
  try {
    res = await fetch(`${base}/chat/completions`, {
      method: 'POST', signal,
      headers: { 'content-type': 'application/json', ...(c.localKey ? { authorization: `Bearer ${c.localKey}` } : {}) },
      body: JSON.stringify({ model, stream: true, messages: [{ role: 'system', content: claude.systemFor(req) }, { role: 'user', content: user }] }),
    });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new Error(localError(e, base));
  }
  if (!res.ok) {
    const msg = await errorText(res);
    if (res.status === 401 || res.status === 403) throw new Error('La clave de tu IA compatible no es válida. Revísala en Ajustes → Inteligencia artificial.');
    if (res.status === 429) throw new Error('Has llegado al límite de uso de ese servicio por ahora. Prueba más tarde o elige otra IA.');
    throw new Error(`${model}: ${msg || res.status}`);
  }
  const filter = thinkFilter();
  let text = '';
  const out = (t) => { if (t) { text += t; emit({ id: req.id, type: 'delta', text: t }); } };
  await readSse(res, (j) => {
    if (j.error) throw new Error(j.error.message || String(j.error));
    out(filter.push(j.choices?.[0]?.delta?.content ?? ''));
  });
  out(filter.flush());
  return text.trim();
}

// ---------- ChatGPT (Codex CLI con tu cuenta de ChatGPT) ----------
function whereCmd(name) {
  return new Promise((resolve) => {
    execFile('where.exe', [name], { timeout: 5000, windowsHide: true }, (err, stdout) => {
      const first = err ? '' : String(stdout).split(/\r?\n/).map((l) => l.trim()).find((l) => /\.(exe|cmd)$/i.test(l));
      resolve(first || null);
    });
  });
}

async function findCodex() {
  const c = cfg();
  const home = os.homedir();
  const appData = process.env.APPDATA || path.join(home, 'AppData', 'Roaming');
  for (const p of [c.codexPath, process.env.CODEX_PATH, path.join(appData, 'npm', 'codex.cmd'), path.join(home, '.local', 'bin', 'codex.exe')]) {
    if (p && fs.existsSync(p)) return p;
  }
  return process.platform === 'win32' ? whereCmd('codex') : null;
}

/** Cómo lanzar Codex: el instalador de npm deja un .cmd; se ejecuta su codex.js con el Node de Electron (sin consola). */
function launch(bin) {
  const node = { cmd: process.execPath, env: { ELECTRON_RUN_AS_NODE: '1' } };
  if (/\.(c|m)?js$/i.test(bin)) return { ...node, pre: [bin] };
  if (/\.cmd$/i.test(bin)) {
    const js = path.join(path.dirname(bin), 'node_modules', '@openai', 'codex', 'bin', 'codex.js');
    if (fs.existsSync(js)) return { ...node, pre: [js] };
    return { cmd: bin, pre: [], shell: true };
  }
  return { cmd: bin, pre: [] };
}

function codexError(s) {
  const t = String(s || '').trim();
  if (!t) return '';
  if (/not logged in|log ?in|login|unauthori[sz]ed|401|auth/i.test(t)) return 'ChatGPT (Codex) no tiene sesión iniciada. En Ajustes → Inteligencia artificial pulsa «Iniciar sesión» y entra con tu cuenta de ChatGPT.';
  if (/usage limit|rate limit|429|quota/i.test(t)) return 'Has llegado al límite de uso de tu plan de ChatGPT por ahora. Prueba más tarde.';
  return t.split('\n').slice(-3).join('\n');
}

async function askCodex(req, emit) {
  const bin = await findCodex();
  if (!bin) throw new Error('No se encontró Codex (ChatGPT) en este equipo. En Ajustes → Inteligencia artificial tienes cómo instalarlo.');
  const c = cfg();
  const l = launch(bin);
  const files = claude.imageFiles(req);
  const args = [...l.pre, 'exec', '--json', '--skip-git-repo-check'];
  if (c.codexModel) args.push('--model', c.codexModel);
  for (const f of files) args.push('--image', f);
  args.push('-');
  const input = `${claude.systemFor(req)}\n\n--- PETICIÓN ---\n${String(req.prompt ?? '')}\n\n(No ejecutes comandos ni cambies archivos: responde solo con texto.)`;
  return new Promise((resolve, reject) => {
    const child = spawn(l.cmd, args, { cwd: claude.workspace() || os.tmpdir(), env: { ...process.env, ...l.env }, windowsHide: true, shell: !!l.shell });
    running.set(req.id, child);
    let buffer = '', text = '', stderr = '', failure = '';
    const searched = new Set();
    const add = (t) => {
      if (!t) return;
      const chunk = text ? `\n\n${t}` : t;
      text += chunk;
      emit({ id: req.id, type: 'delta', text: chunk });
    };
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (d) => {
      buffer += d;
      let nl;
      while ((nl = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, nl).trim();
        buffer = buffer.slice(nl + 1);
        let ev;
        try { ev = JSON.parse(line); } catch { continue; }
        const item = ev.item ?? {};
        if (ev.type === 'item.completed' && (item.type === 'agent_message' || item.item_type === 'assistant_message')) add(item.text);
        else if ((ev.type === 'item.started' || ev.type === 'item.completed') && item.type === 'web_search' && item.query && !searched.has(item.id ?? item.query)) {
          searched.add(item.id ?? item.query);
          emit({ id: req.id, type: 'tool', name: 'WebSearch', input: { query: item.query } });
        } else if (ev.type === 'turn.failed') failure = ev.error?.message || 'Error de ChatGPT';
        else if (ev.type === 'error') failure = ev.message || ev.error?.message || 'Error de ChatGPT';
      }
    });
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (d) => { stderr += d; });
    child.on('error', (e) => { running.delete(req.id); reject(new Error(codexError(e.message) || e.message)); });
    child.on('close', (code) => {
      running.delete(req.id);
      if (child.killed) return reject(Object.assign(new Error('cancelado'), { name: 'AbortError' }));
      if (failure || (code !== 0 && !text)) reject(new Error(codexError(failure || stderr) || `Codex terminó con código ${code}`));
      else resolve(text);
    });
    child.stdin.on('error', () => {});
    child.stdin.end(input);
  });
}

function runCodex(args, timeout = 20000) {
  return findCodex().then((bin) => new Promise((resolve) => {
    if (!bin) return resolve({ ok: false, bin: null, out: '' });
    const l = launch(bin);
    execFile(l.cmd, [...l.pre, ...args], { env: { ...process.env, ...l.env }, timeout, windowsHide: true, shell: !!l.shell }, (err, stdout, stderr) => {
      resolve({ ok: !err, bin, out: `${stdout || ''}${stderr || ''}`.trim() });
    });
  }));
}

// ---------- Estado, consulta y cancelación ----------
async function statusOf(provider) {
  const c = cfg();
  if (provider === 'claude') return { ...(await claude.status()), provider };
  if (provider === 'chatgpt') {
    const v = await runCodex(['--version']);
    if (!v.bin) return { ok: false, provider, path: null, error: 'Codex (ChatGPT) no está instalado en este equipo.' };
    const login = await runCodex(['login', 'status']);
    return login.ok
      ? { ok: true, provider, path: v.bin, version: (v.out.split('\n')[0] || 'Codex') + ' · ' + (login.out.split('\n').find((l) => l.trim()) || 'sesión iniciada') }
      : { ok: false, provider, path: v.bin, version: v.out.split('\n')[0], needsLogin: true, error: 'Codex está instalado pero falta iniciar sesión con tu cuenta de ChatGPT.' };
  }
  if (provider === 'gemini') {
    if (!c.geminiKey) return { ok: false, provider, path: null, error: 'Falta tu clave gratuita de Gemini.' };
    try {
      const res = await fetch(`${geminiBase()}/v1beta/models?pageSize=100`, { headers: { 'x-goog-api-key': c.geminiKey }, signal: AbortSignal.timeout(10000) });
      if (!res.ok) return { ok: false, provider, path: null, error: res.status === 400 || res.status === 403 ? 'La clave de Gemini no es válida.' : await errorText(res) };
      return { ok: true, provider, path: null, version: c.geminiModel || 'Automático (Flash / Pro según la tarea)' };
    } catch (e) { return { ok: false, provider, path: null, error: 'Sin conexión con Gemini: ' + (e.cause?.code || e.message) }; }
  }
  const base = c.localBase || LOCAL_PRESETS.ollama;
  try {
    const models = await localModels(c);
    if (!models.length) return { ok: false, provider, path: base, error: 'Conectado, pero no hay modelos descargados.' };
    const model = c.localModel && models.includes(c.localModel) ? c.localModel : c.localModel || models[0];
    return { ok: true, provider, path: base, version: model };
  } catch (e) { return { ok: false, provider, path: base, error: localError(e, base) }; }
}

const status = () => statusOf(cfg().provider);

function ask(req, emit) {
  const provider = PROVIDERS.includes(req.provider) ? req.provider : cfg().provider;
  if (provider === 'claude') return claude.ask(req, emit);
  const ctrl = new AbortController();
  running.set(req.id, ctrl);
  const run = provider === 'gemini' ? askGemini(req, emit, ctrl.signal) : provider === 'local' ? askLocal(req, emit, ctrl.signal) : askCodex(req, emit);
  run.then(
    (text) => emit({ id: req.id, type: 'done', text }),
    (e) => emit({ id: req.id, type: 'done', text: '', error: e?.name === 'AbortError' ? undefined : String(e?.message || e) }),
  ).finally(() => { if (running.get(req.id) === ctrl) running.delete(req.id); });
  return Promise.resolve({ started: true });
}

function cancel(id) {
  const r = running.get(id);
  if (r) {
    running.delete(id);
    if (typeof r.abort === 'function') r.abort(); else r.kill();
    return true;
  }
  return claude.cancel(id);
}

function cancelAll() {
  for (const id of [...running.keys()]) cancel(id);
  claude.cancelAll();
}

/** Prueba real y corta con una IA (sin contexto ni web). */
function test(provider) {
  const id = `test-${provider}-${Date.now()}`;
  const started = Date.now();
  return new Promise((resolve) => {
    let text = '';
    const timer = setTimeout(() => { cancel(id); resolve({ ok: false, error: 'No respondió en 90 segundos.' }); }, 90_000);
    ask({ id, provider, prompt: 'Responde únicamente con la palabra OK.', model: 'haiku', web: false }, (e) => {
      if (e.type === 'delta') text += e.text;
      if (e.type === 'done') {
        clearTimeout(timer);
        resolve(e.error ? { ok: false, error: e.error } : { ok: true, text: (text || e.text || '').trim().slice(0, 80), ms: Date.now() - started });
      }
    });
  });
}

/** Modelos disponibles para elegir (Gemini con tu clave; IA local según el servidor). */
async function models(provider) {
  const c = cfg();
  try {
    if (provider === 'gemini') {
      if (!c.geminiKey) return [];
      const res = await fetch(`${geminiBase()}/v1beta/models?pageSize=200`, { headers: { 'x-goog-api-key': c.geminiKey }, signal: AbortSignal.timeout(10000) });
      if (!res.ok) return [];
      const j = await res.json();
      return (j.models ?? []).filter((m) => (m.supportedGenerationMethods ?? []).includes('generateContent') && /gemini/i.test(m.name) && !/embedding|tts|image|audio|live/i.test(m.name))
        .map((m) => m.name.replace(/^models\//, ''));
    }
    if (provider === 'local') return await localModels(c);
  } catch { /* sin lista */ }
  return [];
}

async function probe(url) {
  try { const r = await fetch(url, { signal: AbortSignal.timeout(1500) }); return r.ok; } catch { return false; }
}

/** Qué IA hay ya en este equipo (para la bienvenida y Ajustes). */
async function detect() {
  const c = cfg();
  const [cl, codex, ollama, lmstudio] = await Promise.all([
    claude.status().catch(() => ({ ok: false })),
    findCodex().catch(() => null),
    probe('http://127.0.0.1:11434/api/tags'),
    probe('http://127.0.0.1:1234/v1/models'),
  ]);
  return { claude: !!cl.ok, claudeInstalled: !!cl.path, chatgpt: !!codex, gemini: !!c.geminiKey, ollama, lmstudio };
}

/** Abre una ventana de PowerShell para que inicies sesión tú (Claude o ChatGPT). La app nunca ve tu contraseña. */
async function login(provider) {
  const bin = provider === 'chatgpt' ? await findCodex() : provider === 'claude' ? claude.findClaude() : null;
  if (!bin) return { ok: false, error: 'No está instalado en este equipo.' };
  const cmd = `& '${bin.replace(/'/g, "''")}'${provider === 'chatgpt' ? ' login' : ''}`;
  const child = spawn('cmd.exe', ['/c', 'start', 'MaSSive Upload', 'powershell.exe', '-NoExit', '-Command', cmd], { detached: true, stdio: 'ignore', windowsHide: false });
  child.unref();
  return { ok: true };
}

module.exports = { init, config, setConfig, status, statusOf, ask, cancel, cancelAll, test, models, detect, login, PROVIDERS, LOCAL_PRESETS, thinkFilter };
