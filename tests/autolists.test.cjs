// Prueba las listas automáticas (src/lib/autolists.ts). Uso: node tests/autolists.test.cjs
const assert = require('node:assert');
const path = require('node:path');
globalThis.window = globalThis.window || {};

(async () => {
  const { createServer } = await import('vite');
  const server = await createServer({ configFile: path.join(__dirname, '..', 'vite.config.ts'), server: { middlewareMode: true }, logLevel: 'silent' });
  try {
    const A = await server.ssrLoadModule('/src/lib/autolists.ts');
    const now = new Date(2026, 11, 14, 12).getTime(); // lunes 14/12/2026, 12:00
    const slots = [{ day: 0, time: '10:00' }, { day: 0, time: '18:00' }, { day: 3, time: '09:30' }];
    const times = A.slotTimes(slots, now, now + 7 * 864e5).map((t) => new Date(t).toString().slice(0, 21));
    assert.deepStrictEqual(times, ['Mon Dec 14 2026 18:00', 'Thu Dec 17 2026 09:30', 'Mon Dec 21 2026 10:00'], 'solo huecos futuros, en orden');
    console.log('✔ Huecos semanales (lunes = 0) a partir de ahora');

    const post = (id, extra = {}) => ({ id, createdAt: 0, updatedAt: 0, status: 'published', scheduledAt: 1, title: id, text: id, description: '', tags: [], media: [], thumbnail: null,
      platforms: ['instagram', 'x'], overrides: {}, publishedOn: { instagram: 1 }, results: { instagram: { ok: true } }, metrics: { instagram: { updatedAt: 1, views: 9 } }, projectId: 'p', ...extra });
    const list = { id: 'L', name: 'Fondo', postIds: ['a', 'gone', 'b'], slots, platforms: [], active: true, cursor: 0, createdAt: 0 };
    const posts = [post('a'), post('b', { platforms: ['x'] })];
    const r = A.fillAutolist(list, posts, now);
    assert.strictEqual(r.copies.length, 6, '14 días = 6 huecos');
    assert.deepStrictEqual(r.copies.map((c) => c.title), ['a', 'b', 'a', 'b', 'a', 'b'], 'por turnos, saltando las que ya no existen');
    const c = r.copies[0];
    assert.deepStrictEqual([c.status, c.autolistId, c.publishedOn, c.metrics, c.projectId, c.id !== 'a'], ['scheduled', 'L', {}, undefined, 'p', true], 'copia limpia y programada');
    assert.deepStrictEqual([r.list.cursor, r.list.filledUntil], [0, now + 14 * 864e5]);
    const again = A.fillAutolist(r.list, [...posts, ...r.copies], now + 3600e3);
    assert.strictEqual(again.copies.length, 0, 'no duplica lo ya rellenado');
    const later = A.fillAutolist(r.list, [...posts, ...r.copies], now + 7 * 864e5);
    assert.deepStrictEqual(later.copies.map((x) => x.title), ['a', 'b', 'a'], 'sigue el turno donde iba');
    console.log('✔ Copias por turnos, limpias, sin duplicar y siguiendo el turno');

    const onlyX = A.fillAutolist({ ...list, platforms: ['x'] }, posts, now);
    assert.ok(onlyX.copies.every((x) => x.platforms.join() === 'x'));
    assert.strictEqual(A.fillAutolist({ ...list, active: false }, posts, now).copies.length, 0, 'en pausa no crea nada');
    assert.strictEqual(A.fillAutolist({ ...list, postIds: ['gone'] }, posts, now).copies.length, 0);
    assert.strictEqual(A.upcomingCopies(list, r.copies, now).length, 6);
    console.log('✔ Redes elegidas, pausa y listas sin publicaciones');
  } finally {
    await server.close();
  }
})().catch((e) => { console.error('✘', e); process.exit(1); });
