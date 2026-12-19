// Prueba la vista de agencia (src/lib/agency.ts): estado de cada proyecto, búsqueda y mover entre proyectos.
// Uso: node tests/agency.test.cjs
const assert = require('node:assert');
const path = require('node:path');

globalThis.window = globalThis.window || {};

(async () => {
  const { createServer } = await import('vite');
  const server = await createServer({ configFile: path.join(__dirname, '..', 'vite.config.ts'), server: { middlewareMode: true }, logLevel: 'silent' });
  try {
    const A = await server.ssrLoadModule('/src/lib/agency.ts');
    const DAY = 864e5;
    const now = new Date(2026, 11, 16, 12).getTime(); // miércoles
    const project = (id, extra = {}) => ({ id, name: id, color: '#000', pillars: [], frequency: {}, ...extra });
    let n = 0;
    const post = (projectId, extra = {}) => ({ id: 'p' + ++n, projectId, title: '', text: '', tags: [], platforms: ['instagram'], publishedOn: {}, status: 'draft', scheduledAt: null, createdAt: 0, updatedAt: 0, media: [], ...extra });

    const dm = project('dm', { frequency: { instagram: 3 } });
    const cafe = project('cafe');
    const posts = [
      post('dm', { status: 'scheduled', scheduledAt: now - 3600_000 }), // atrasada
      post('dm', { status: 'scheduled', scheduledAt: now + DAY }),
      post('dm', { status: 'published', scheduledAt: now - 5 * DAY, publishedOn: { instagram: now - 5 * DAY }, metrics: { instagram: { updatedAt: 1, views: 1000, reach: 500, likes: 50 } } }),
      post('dm', { status: 'published', publishedOn: { instagram: now - 40 * DAY }, metrics: { instagram: { updatedAt: 1, views: 400 } } }),
      post('dm'),
      post('cafe', { status: 'published', publishedOn: { instagram: now - 3 * DAY } }), // sin resultados
      post(undefined, { status: 'draft' }), // antigua, sin proyecto → 'default'
    ];
    const ideas = [{ id: 'i1', projectId: 'cafe', title: 'Latte', status: 'aprobada', notes: '', platforms: [] }];

    const s = A.projectStatus(dm, posts, ideas, now);
    assert.strictEqual(s.overdue.length, 1);
    assert.strictEqual(s.upcoming.length, 1);
    assert.deepStrictEqual(s.week, { planned: 2, goal: 3 }); // la atrasada y la de mañana caen en esta semana
    assert.strictEqual(s.drafts, 1);
    assert.strictEqual(s.published30, 1);
    assert.strictEqual(s.views30, 1000);
    assert.strictEqual(s.viewsPrev30, 400);
    assert.strictEqual(s.er30, 10);
    assert.strictEqual(s.alerts[0].level, 'danger');
    assert.match(s.alerts[0].text, /1 publicación atrasada/);
    assert.ok(s.alerts.some((a) => /Faltan 1/.test(a.text)));

    const c = A.projectStatus(cafe, posts, ideas, now);
    assert.strictEqual(c.overdue.length, 0);
    assert.strictEqual(c.pendingMetrics, 1);
    assert.strictEqual(c.ideasReady, 1);
    assert.ok(c.alerts.some((a) => a.text === 'Nada programado'));
    assert.strictEqual(A.projectIdOf(posts[6]), 'default');
    console.log('✔ Estado de cada proyecto (atrasadas, objetivo semanal, resultados, avisos)');

    const order = A.byUrgency([c, s, A.projectStatus(project('zz'), [], [], now)]).map((x) => x.project.id);
    assert.deepStrictEqual(order, ['dm', 'cafe', 'zz']);
    console.log('✔ Los proyectos que necesitan atención salen primero');

    assert.ok(A.matchScore('Café Sol', 'cafe') > 0);
    assert.ok(A.matchScore('Nuevo café de temporada', 'temporada cafe') > 0);
    assert.strictEqual(A.matchScore('Dark Money', 'cafe'), 0);
    assert.ok(A.matchScore('Dark Money', 'dark') > A.matchScore('Ideas dark', 'dark'), 'al principio puntúa más');
    console.log('✔ Búsqueda sin tildes ni mayúsculas, con varias palabras');

    const from = project('dm', { pillars: [{ id: 'a', name: 'Educación' }, { id: 'b', name: 'Humor' }] });
    const to = project('cafe', { pillars: [{ id: 'x', name: 'educacion' }] });
    const moved = A.movePostTo(post('dm', { pillarId: 'a' }), from, to);
    assert.strictEqual(moved.projectId, 'cafe');
    assert.strictEqual(moved.pillarId, 'x', 'el pilar con el mismo nombre se conserva');
    assert.strictEqual(A.movePostTo(post('dm', { pillarId: 'b' }), from, to).pillarId, undefined, 'si no existe allí, se quita');
    assert.strictEqual(A.moveIdeaTo({ id: 'i', projectId: 'dm', pillarId: 'a' }, from, to).pillarId, 'x');
    console.log('✔ Mover publicaciones e ideas entre proyectos (con su pilar si existe)');
  } finally {
    await server.close();
  }
})().catch((e) => { console.error('✘', e); process.exit(1); });
