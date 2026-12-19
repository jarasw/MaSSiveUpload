// Prueba los objetivos del proyecto (src/lib/goals.ts): progreso, previsión por ritmo y estado.
// Uso: node tests/goals.test.cjs
const assert = require('node:assert');
const path = require('node:path');
globalThis.window = globalThis.window || {};

(async () => {
  const { createServer } = await import('vite');
  const server = await createServer({ configFile: path.join(__dirname, '..', 'vite.config.ts'), server: { middlewareMode: true }, logLevel: 'silent' });
  try {
    const G = await server.ssrLoadModule('/src/lib/goals.ts');
    const D = 864e5, now = Date.UTC(2026, 11, 19, 12);
    const created = now - 10 * D, deadline = now + 20 * D;

    // Seguidores: de 1.000 a 1.300 en 10 días (30/día) → a 30 días prevé 1.900: objetivo de 1.800 va bien.
    const project = { followers: [
      { at: created - D, platform: 'instagram', count: 1000 }, { at: now - D, platform: 'instagram', count: 1300 },
      { at: now - D, platform: 'tiktok', count: 500 },
    ], listening: { topics: [{ id: 'b', kind: 'brand' }, { id: 'c', kind: 'competitor' }], mentions: [
      { at: now - 2 * D, topicIds: ['b'] }, { at: now - 3 * D, topicIds: ['b', 'c'] }, { at: now - 2 * D, topicIds: ['c'] }, { at: created - D, topicIds: ['b'] },
    ] } };
    let p = G.goalProgress({ id: 'g', kind: 'followers', platform: 'instagram', target: 1800, deadline, createdAt: created }, project, [], now);
    assert.strictEqual(p.current, 1300);
    assert.strictEqual(p.start, 1000);
    assert.strictEqual(Math.round(p.forecast), 1900);
    assert.strictEqual(p.status, 'on-track');
    assert.strictEqual(Math.round(p.pct * 100), 38);
    assert.strictEqual(Math.round(p.perWeek), 175); // 500 que faltan en 20 días
    p = G.goalProgress({ id: 'g', kind: 'followers', platform: 'instagram', target: 3000, deadline, createdAt: created }, project, [], now);
    assert.strictEqual(p.status, 'behind');
    assert.strictEqual(G.followersNow(project, 'all'), 1800, 'suma de las redes');
    console.log('✔ Seguidores: progreso, previsión por ritmo y lo que falta por semana');

    // Publicaciones y visualizaciones desde la creación; interacción como media.
    const post = (id, at, m) => ({ id, platforms: ['instagram'], publishedOn: { instagram: at }, metrics: m ? { instagram: m } : undefined, media: [], overrides: {}, title: id, text: '' });
    const posts = [post('a', now - 2 * D, { updatedAt: 1, views: 1000, reach: 1000, likes: 50 }), post('b', now - 5 * D, { updatedAt: 1, views: 500, reach: 500, likes: 10 }), post('old', created - 5 * D, { updatedAt: 1, views: 9999, reach: 9999, likes: 1 }), post('c', now - D)];
    p = G.goalProgress({ id: 'p', kind: 'posts', platform: 'all', target: 9, deadline, createdAt: created }, project, posts, now);
    assert.strictEqual(p.current, 3);
    assert.strictEqual(p.status, 'on-track'); // 3 en 10 días → 9 en 30
    p = G.goalProgress({ id: 'v', kind: 'views', platform: 'instagram', target: 3000, deadline, createdAt: created }, project, posts, now);
    assert.strictEqual(p.current, 1500);
    p = G.goalProgress({ id: 'e', kind: 'er', platform: 'all', target: 5, deadline, createdAt: created }, project, posts, now);
    assert.strictEqual(Math.round(p.current * 10) / 10, 4); // 60 / 1500
    assert.strictEqual(p.status, 'no-data', 'con 2 publicaciones aún no se juzga');
    p = G.goalProgress({ id: 'm', kind: 'mentions', platform: 'all', target: 10, deadline, createdAt: created }, project, posts, now);
    assert.strictEqual(p.current, 2, 'solo menciones de la marca desde la creación');
    console.log('✔ Publicaciones, visualizaciones, interacción y menciones desde que creaste el objetivo');

    // Recién creado: sin previsión (no se extrapola con 1 día); vencido sin llegar.
    p = G.goalProgress({ id: 'g', kind: 'posts', platform: 'all', target: 30, deadline, createdAt: now - D }, project, posts, now);
    assert.strictEqual(p.forecast, null);
    assert.strictEqual(p.status, 'no-data');
    p = G.goalProgress({ id: 'g', kind: 'posts', platform: 'all', target: 30, deadline: now - D, createdAt: created }, project, posts, now);
    assert.strictEqual(p.status, 'missed');
    console.log('✔ Sin previsiones precipitadas y objetivos vencidos');
  } finally {
    await server.close();
  }
})().catch((e) => { console.error('✘', e); process.exit(1); });
