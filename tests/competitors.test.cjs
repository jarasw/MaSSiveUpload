// Prueba el seguimiento de la competencia (src/lib/competitors.ts).
// Uso: node tests/competitors.test.cjs
const assert = require('node:assert');
const path = require('node:path');

globalThis.window = globalThis.window || {};

(async () => {
  const { createServer } = await import('vite');
  const server = await createServer({ configFile: path.join(__dirname, '..', 'vite.config.ts'), server: { middlewareMode: true }, logLevel: 'silent' });
  try {
    const C = await server.ssrLoadModule('/src/lib/competitors.ts');
    const cases = [['12,3 mil', 12300], ['1.234', 1234], ['1,2 M', 1200000], ['15K', 15000], ['2.5M seguidores', 2500000], ['1,23 M de suscriptores', 1230000],
      ['987', 987], ['12.345.678', 12345678], ['3,4 mil suscriptores', 3400], ['1.2K', 1200], [4321, 4321], ['', null], ['sin datos', null]];
    for (const [s, n] of cases) assert.strictEqual(C.parseCount(s), n, `parseCount(${s})`);
    console.log('✔ Cifras de seguidores en los formatos de cada red (mil, M, K, puntos y comas)');

    const D = 864e5, t0 = new Date(2026, 10, 1, 10).getTime();
    const snap = (followers, at, extra = {}) => ({ platform: 'instagram', handle: 'rival', avatar: null, items: [], stats: { followers }, fetchedAt: at, ...extra });
    let h = C.addPoint([], snap('10 mil', t0));
    h = C.addPoint(h, snap('10,2 mil', t0 + 2 * 36e5)); // mismo día: sustituye
    assert.strictEqual(h.length, 1);
    assert.strictEqual(h[0].followers, 10200);
    h = C.addPoint(h, snap('11 mil', t0 + 10 * D));
    h = C.addPoint(h, snap('12 mil', t0 + 20 * D));
    h = C.addPoint(h, { platform: 'youtube', handle: '@otro', channelId: 'UCxxxxxxxxxxxxxxxxxxxxxx', avatar: null, items: [], subscribers: '5 mil', fetchedAt: t0 + 20 * D });
    const g = C.growth(h, 'instagram:rival', 30, t0 + 20 * D);
    assert.deepStrictEqual([g.delta, Math.round(g.pct)], [1800, 18]);
    assert.strictEqual(C.growth(h, 'youtube:ucxxxxxxxxxxxxxxxxxxxxxx', 30, t0 + 20 * D), null, 'una sola lectura: sin crecimiento');
    console.log('✔ Historial: una lectura por día y crecimiento en 30 días');

    const items = [{ id: 'a', image: null, views: '12K', date: t0 + 19 * D }, { id: 'b', image: null, views: 3000, date: t0 + 12 * D }, { id: 'c', image: null, views: '1,5 mil', date: t0 + 2 * D }, { id: 'd', image: null, date: t0 - 40 * D }];
    assert.strictEqual(C.avgViews(items), 5500);
    assert.strictEqual(C.perWeek(items, t0 + 20 * D), 0.8);
    const big = { platform: 'youtube', handle: '@big', avatar: null, fetchedAt: 0, items: [100000, 110000, 90000, 95000].map((v, i) => ({ id: 'y' + i, image: null, views: v })) };
    const top = C.topItems([{ platform: 'tiktok', handle: 'x', avatar: null, items, fetchedAt: 0 }, big], 3);
    assert.deepStrictEqual(top.map((t) => t.item.id), ['a', 'y1', 'y0'], 'por encima de su propia media, no por cifra bruta');
    assert.strictEqual(Math.round(top[0].ratio * 10) / 10, 2.2);
    assert.match(C.rivalsDigest([{ platform: 'tiktok', handle: 'x', name: 'X', avatar: null, items, stats: { followers: '20 mil' }, fetchedAt: 0 }], h, []), /COMPETIDOR · tiktok @x \(X\): 20 mil seguidores, media 5500 vistas/);
    console.log('✔ Media de vistas, ritmo semanal, lo que mejor les funciona y resumen para Claude');
  } finally {
    await server.close();
  }
})().catch((e) => { console.error('✘', e); process.exit(1); });
