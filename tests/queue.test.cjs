// Prueba la cola de subida (src/lib/queue.ts).
// Uso: node tests/queue.test.cjs
const assert = require('node:assert');
const path = require('node:path');

globalThis.window = globalThis.window || {};

(async () => {
  const { createServer } = await import('vite');
  const server = await createServer({ configFile: path.join(__dirname, '..', 'vite.config.ts'), server: { middlewareMode: true }, logLevel: 'silent' });
  try {
    const Q = await server.ssrLoadModule('/src/lib/queue.ts');
    const H = 3600e3;
    const now = new Date(2026, 11, 18, 12).getTime();
    const proj = (id, extra = {}) => ({ id, name: id, color: '#000', pillars: [], frequency: {}, ...extra });
    const projects = [proj('cafe', { client: { required: true, checklist: [] } }), proj('dm')];
    let n = 0;
    const post = (projectId, at, platforms, extra = {}) => ({ id: 'p' + ++n, projectId, status: 'scheduled', scheduledAt: at, title: '', text: 'Hola', description: '', tags: [], media: [], thumbnail: null, platforms, overrides: {}, publishedOn: {}, ...extra });
    const posts = [
      post('dm', now - 2 * H, ['tiktok', 'instagram'], { publishedOn: { tiktok: 1 } }),   // atrasada, TikTok ya hecho
      post('dm', now + 3 * H, ['x', 'linkedin']),                                         // hoy
      post('cafe', now + 1 * H, ['instagram']),                                           // hoy, sin aprobar
      post('dm', now + 30 * H, ['instagram']),                                            // mañana
      post('dm', now + 5 * 24 * H, ['youtube']),                                          // esta semana
      post('dm', now - H, ['x'], { status: 'draft' }),                                    // borrador: no entra
      post('gone', now - H, ['x']),                                                       // proyecto borrado: no entra
    ];

    assert.deepStrictEqual(Q.buildQueue(posts, projects, { range: 'atrasadas', now }).map((t) => t.key), ['p1:instagram']);
    const today = Q.buildQueue(posts, projects, { range: 'hoy', now, connected: (pr, pid) => pr === 'dm' && pid === 'linkedin' });
    assert.deepStrictEqual(today.map((t) => t.key), ['p1:instagram', 'p3:instagram', 'p2:x', 'p2:linkedin']);
    assert.strictEqual(today[1].blocked, 'Sin aprobar por el cliente');
    assert.strictEqual(today[3].auto, true);
    assert.strictEqual(Q.buildQueue(posts, projects, { range: 'manana', now }).length, 5);
    assert.strictEqual(Q.buildQueue(posts, projects, { range: 'semana', now }).length, 6);
    assert.deepStrictEqual(Q.buildQueue(posts, projects, { range: 'hoy', now, projectId: 'cafe' }).map((t) => t.key), ['p3:instagram']);
    console.log('✔ Qué entra en la cola (periodo, proyecto, redes ya hechas, borradores, aprobación)');

    const byNet = Q.buildQueue(posts, projects, { range: 'semana', now, byNetwork: true });
    assert.deepStrictEqual(byNet.map((t) => t.pid), ['instagram', 'instagram', 'instagram', 'x', 'youtube', 'linkedin']);
    assert.deepStrictEqual(byNet.slice(0, 3).map((t) => t.project.id), ['cafe', 'dm', 'dm']);
    console.log('✔ Orden por hora o agrupado por red');

    const p = posts[0];
    assert.deepStrictEqual(Q.markDone(p, 'instagram', 5), { publishedOn: { tiktok: 1, instagram: 5 }, status: 'published' });
    assert.strictEqual(Q.markDone(posts[1], 'x', 5).status, 'scheduled');
    console.log('✔ Marcar como publicada (y pasar a "Publicada" al completar todas sus redes)');
  } finally {
    await server.close();
  }
})().catch((e) => { console.error('✘', e); process.exit(1); });
