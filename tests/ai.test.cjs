// Prueba el conector de IA (electron/ai.cjs) sin internet: servidores falsos de Gemini y compatible con OpenAI,
// y un Codex falso que imprime eventos JSONL. No toca la configuración real (almacén en memoria).
// Uso: node tests/ai.test.cjs
const assert = require('node:assert');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'msu-ai-test-'));
const claude = require('../electron/claude.cjs');
claude.init(dir);
const ai = require('../electron/ai.cjs');
const mem = {};
ai.init({ get: (ns) => ({ ...(mem[ns] || {}) }), set: (ns, patch) => { mem[ns] = { ...(mem[ns] || {}), ...patch }; for (const k of Object.keys(mem[ns])) if (mem[ns][k] == null) delete mem[ns][k]; } });

function serve(handler) {
  return new Promise((resolve) => {
    const s = http.createServer(handler);
    s.listen(0, '127.0.0.1', () => resolve({ server: s, url: `http://127.0.0.1:${s.address().port}` }));
  });
}
const body = (req) => new Promise((r) => { let b = ''; req.on('data', (d) => (b += d)); req.on('end', () => r(b ? JSON.parse(b) : null)); });
function run(req) {
  return new Promise((resolve) => {
    const deltas = [], tools = [];
    ai.ask({ id: 'x' + Math.random(), ...req }, (e) => {
      if (e.type === 'delta') deltas.push(e.text);
      if (e.type === 'tool') tools.push(e.input?.query);
      if (e.type === 'done') resolve({ text: deltas.join(''), final: e.text, error: e.error, tools });
    });
  });
}

(async () => {
  // Filtro de razonamiento: quita <think>…</think> aunque llegue cortado en trozos.
  const f = ai.thinkFilter();
  const out = ['<thi', 'nk>pienso', ' mucho</th', 'ink>\n\nHola', ' <b>mundo</b>'].map((c) => f.push(c)).join('') + f.flush();
  assert.strictEqual(out, 'Hola <b>mundo</b>');
  console.log('✔ Quita el razonamiento <think> de los modelos locales');

  // Configuración: las claves se guardan pero nunca vuelven a la interfaz.
  let c = ai.setConfig({ provider: 'gemini', geminiKey: '  clave-falsa  ', localBase: 'javascript:alert(1)' });
  assert.strictEqual(c.provider, 'gemini');
  assert.strictEqual(c.gemini.hasKey, true);
  assert.ok(!JSON.stringify(c).includes('clave-falsa'), 'la clave no sale');
  assert.strictEqual(mem.ai.geminiKey, 'clave-falsa');
  assert.strictEqual(c.local.baseUrl, 'http://127.0.0.1:11434/v1', 'dirección no válida ignorada');
  assert.strictEqual(ai.setConfig({ provider: 'otra' }).provider, 'gemini', 'proveedor desconocido ignorado');
  console.log('✔ Configuración: claves ocultas a la interfaz y direcciones validadas');

  // Gemini: streaming SSE, búsqueda de Google, prompt de sistema con idioma y contexto, y modelo de reserva si falla.
  const seen = [];
  const g = await serve(async (req, res) => {
    const b = req.method === 'POST' ? await body(req) : null;
    seen.push({ url: req.url, key: req.headers['x-goog-api-key'], b });
    if (req.url.startsWith('/v1beta/models?')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ models: [{ name: 'models/gemini-flash-latest', supportedGenerationMethods: ['generateContent'] }, { name: 'models/text-embedding-004', supportedGenerationMethods: ['embedContent'] }] })); }
    if (req.url.includes('gemini-pro-latest')) { res.writeHead(429, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ error: { message: 'quota' } })); }
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.write('data: ' + JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Hola ' }] }, groundingMetadata: { webSearchQueries: ['tendencias tiktok'] } }] }) + '\n\n');
    res.write('data: ' + JSON.stringify({ candidates: [{ content: { parts: [{ text: 'piensa', thought: true }, { text: 'mundo' }] } }] }) + '\n\n');
    res.end();
  });
  process.env.MSU_GEMINI_BASE = g.url;
  let r = await run({ prompt: 'Di hola', model: 'opus', web: true, context: 'Marca: Dark Money', lang: 'English' });
  assert.strictEqual(r.error, undefined, r.error);
  assert.strictEqual(r.text, 'Hola mundo', 'sin el pensamiento interno');
  assert.deepStrictEqual(r.tools, ['tendencias tiktok']);
  const posts = seen.filter((x) => x.b);
  assert.ok(posts[0].url.includes('gemini-pro-latest') && posts[1].url.includes('gemini-flash-latest'), 'Pro sin cuota → Flash');
  assert.strictEqual(posts[1].key, 'clave-falsa');
  assert.ok(posts[1].b.system_instruction.parts[0].text.includes('Responde SIEMPRE en English'));
  assert.ok(posts[1].b.system_instruction.parts[0].text.includes('Marca: Dark Money'));
  assert.deepStrictEqual(posts[1].b.tools, [{ google_search: {} }]);
  assert.deepStrictEqual(await ai.models('gemini'), ['gemini-flash-latest']);
  assert.strictEqual((await ai.status()).ok, true);
  console.log('✔ Gemini: respuesta en directo, búsqueda de Google, idioma, contexto y modelo de reserva');
  g.server.close();

  // Compatible con OpenAI (Ollama/LM Studio): elige el primer modelo, manda imágenes y quita <think>.
  const img = path.join(dir, 'captura.png');
  fs.writeFileSync(img, Buffer.from('89504e470d0a1a0a', 'hex'));
  let last = null;
  const o = await serve(async (req, res) => {
    if (req.url === '/v1/models') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ data: [{ id: 'llama3.2' }, { id: 'qwen3' }] })); }
    last = { b: await body(req), auth: req.headers.authorization };
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    for (const t of ['<think>uh', 'm</think>', 'Tres ', 'ideas']) res.write('data: ' + JSON.stringify({ choices: [{ delta: { content: t } }] }) + '\n\n');
    res.end('data: [DONE]\n\n');
  });
  ai.setConfig({ provider: 'local', localPreset: 'custom', localBase: o.url + '/v1/', localKey: 'k1' });
  r = await run({ prompt: 'Ideas', files: [img, 'relativa.png', path.join(dir, 'no-existe.png')] });
  assert.strictEqual(r.error, undefined, r.error);
  assert.strictEqual(r.text, 'Tres ideas');
  assert.strictEqual(last.b.model, 'llama3.2');
  assert.strictEqual(last.auth, 'Bearer k1');
  assert.strictEqual(last.b.messages[0].role, 'system');
  assert.strictEqual(last.b.messages[1].content.filter((p) => p.type === 'image_url').length, 1, 'solo imágenes válidas');
  assert.deepStrictEqual(await ai.models('local'), ['llama3.2', 'qwen3']);
  assert.strictEqual((await ai.status()).version, 'llama3.2');
  o.server.close();
  ai.setConfig({ localBase: 'http://127.0.0.1:9' });
  r = await run({ prompt: 'x' });
  assert.ok(/No hay ninguna IA local abierta/.test(r.error), r.error);
  console.log('✔ IA local: modelo automático, clave, imágenes, sin <think> y aviso si no está abierta');

  // ChatGPT (Codex): eventos JSONL, búsqueda web, varios mensajes y error de sesión.
  const fake = path.join(dir, 'codex-falso.cjs');
  fs.writeFileSync(fake, `
    const args = process.argv.slice(2);
    if (args[0] === '--version') { console.log('codex-cli 9.9.9'); process.exit(0); }
    if (args[0] === 'login') { console.log('Logged in using ChatGPT'); process.exit(0); }
    let input = ''; process.stdin.on('data', (d) => input += d); process.stdin.on('end', () => {
      const out = (o) => console.log(JSON.stringify(o));
      if (input.includes('FALLA')) { out({ type: 'turn.failed', error: { message: 'You are not logged in' } }); process.exit(1); }
      out({ type: 'thread.started', thread_id: 't' });
      out({ type: 'item.started', item: { id: 'w', type: 'web_search', query: 'ideas reels' } });
      out({ type: 'item.completed', item: { id: 'w', type: 'web_search', query: 'ideas reels' } });
      out({ type: 'item.completed', item: { id: 'a', type: 'agent_message', text: 'Primero' } });
      out({ type: 'item.completed', item: { id: 'b', type: 'agent_message', text: args.includes('--model') ? 'Modelo ' + args[args.indexOf('--model') + 1] : 'Segundo' } });
      out({ type: 'turn.completed', usage: { input_tokens: 1, output_tokens: 1 } });
    });`);
  ai.setConfig({ provider: 'chatgpt', codexPath: fake });
  r = await run({ prompt: 'Ideas para reels' });
  assert.strictEqual(r.error, undefined, r.error);
  assert.strictEqual(r.text, 'Primero\n\nSegundo');
  assert.deepStrictEqual(r.tools, ['ideas reels']);
  ai.setConfig({ codexModel: 'gpt-5' });
  assert.strictEqual((await run({ prompt: 'x' })).text, 'Primero\n\nModelo gpt-5');
  r = await run({ prompt: 'FALLA' });
  assert.ok(/no tiene sesión iniciada/.test(r.error), r.error);
  const st = await ai.status();
  assert.ok(st.ok && /codex-cli 9\.9\.9/.test(st.version), JSON.stringify(st));
  console.log('✔ ChatGPT (Codex): mensajes, búsqueda, modelo elegido, estado y aviso de sesión');

  // Cancelar corta la consulta.
  const slow = await serve((req, res) => { res.writeHead(200, { 'content-type': 'text/event-stream' }); res.write('data: ' + JSON.stringify({ choices: [{ delta: { content: 'a' } }] }) + '\n\n'); });
  ai.setConfig({ provider: 'local', localBase: slow.url, localModel: 'm' });
  const done = new Promise((resolve) => ai.ask({ id: 'lento', prompt: 'x' }, (e) => { if (e.type === 'delta') ai.cancel('lento'); if (e.type === 'done') resolve(e); }));
  const d = await done;
  assert.strictEqual(d.error, undefined, 'cancelar no es un error');
  slow.server.closeAllConnections(); slow.server.close();
  console.log('✔ Cancelar una consulta en curso');
  fs.rmSync(dir, { recursive: true, force: true });
})().catch((e) => { console.error('✘', e); process.exit(1); });
