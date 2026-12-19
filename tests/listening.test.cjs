// Prueba la escucha social (src/lib/listening.ts) y las fuentes sin red (electron/listening.cjs).
// Uso: node tests/listening.test.cjs
const assert = require('node:assert');
const path = require('node:path');

globalThis.window = globalThis.window || {};

(async () => {
  const { createServer } = await import('vite');
  const server = await createServer({ configFile: path.join(__dirname, '..', 'vite.config.ts'), server: { middlewareMode: true }, logLevel: 'silent' });
  try {
    const L = await server.ssrLoadModule('/src/lib/listening.ts');

    // Palabras completas, sin tildes ni mayúsculas, hashtags y nombres con espacios.
    assert.ok(L.hasKeyword('Me encanta Dark Money, brutal', 'dark money'));
    assert.ok(L.hasKeyword('#DarkMoney ya está en Steam', 'dark money'));
    assert.ok(L.hasKeyword('Probando dark-money hoy', 'Dark Money'));
    assert.ok(L.hasKeyword('La canción de Ñandú', 'ñandu'));
    assert.ok(!L.hasKeyword('darkmoneyfan123 dice hola', 'dark money'), 'no vale dentro de otra palabra');
    assert.ok(!L.hasKeyword('Moneyball es una película', 'money'));
    const topic = { keywords: ['Dark Money'], exclude: ['película'] };
    assert.ok(L.matchesTopic({ title: 'Reseña de Dark Money', text: 'un juego de estrategia' }, topic));
    assert.ok(!L.matchesTopic({ text: 'Dark Money, la película de 2025' }, topic), 'palabra excluida');
    assert.ok(!L.matchesTopic({ text: 'Nada que ver' }, topic));
    console.log('✔ Filtro de precisión: palabras completas, tildes, hashtags y exclusiones');

    const t = { id: 't1', name: 'DM', kind: 'brand', keywords: ['Dark Money', '#darkmoney', 'dm'], exclude: ['película'], sources: [], color: '#fff', createdAt: 0 };
    assert.deepStrictEqual(L.queriesFor(t, 'news'), ['"Dark Money"', '#darkmoney', 'dm']);
    assert.deepStrictEqual(L.queriesFor(t, 'mastodon'), ['darkmoney']);
    assert.deepStrictEqual(L.queriesFor(t, 'x'), ['"Dark Money" OR #darkmoney OR dm -película']);
    assert.deepStrictEqual(L.queriesFor({ ...t, kind: 'hashtag', keywords: ['indie dev'] }, 'mastodon'), ['indiedev']);
    console.log('✔ Búsquedas por fuente (comillas, OR y exclusiones en X, solo hashtags en Mastodon)');

    const now = new Date(2026, 11, 18, 12).getTime(), D = 864e5;
    const m = (id, at, extra = {}) => ({ id, topicIds: ['t1'], source: 'bluesky', url: 'https://x/' + id, text: 'Dark Money', at, fetchedAt: now, ...extra });
    const old = [m('a', now - 2 * D, { starred: true, sentiment: 'pos', sentimentBy: 'user', likes: 3 }), m('b', now - 200 * D), m('c', now - 200 * D, { starred: true })];
    const { list, added } = L.mergeMentions(old, [m('a', now - 2 * D, { topicIds: ['t2'], likes: 9 }), m('d', now - D)], now);
    assert.deepStrictEqual(list.map((x) => x.id), ['d', 'a', 'c'], 'sin duplicados, ordenadas, sin las viejas salvo guardadas');
    assert.deepStrictEqual(added.map((x) => x.id), ['d']);
    const a = list.find((x) => x.id === 'a');
    assert.deepStrictEqual([a.sentiment, a.sentimentBy, a.starred, a.likes, a.topicIds], ['pos', 'user', true, 9, ['t1', 't2']], 'conserva tu sentimiento y estrella; actualiza cifras');
    console.log('✔ Junta menciones sin duplicar, conserva tus cambios y borra las de más de 120 días');

    assert.strictEqual(L.impactOf(m('x', now)), 1);
    assert.strictEqual(L.impactOf({ ...m('x', now), source: 'news' }), 4);
    assert.ok(L.impactOf(m('x', now, { likes: 5000, views: 200000 })) > L.impactOf(m('y', now, { likes: 10 })));
    assert.ok(L.impactOf(m('x', now, { views: 1e12 })) <= 10);
    assert.strictEqual(L.localSentiment('Me encanta, es increíble'), 'pos');
    assert.strictEqual(L.localSentiment('Está lleno de bugs, una estafa'), 'neg');
    assert.strictEqual(L.localSentiment('Sale el jueves'), 'neu');
    console.log('✔ Impacto de 0 a 10 y sentimiento estimado sin Claude');

    const brand = { ...t, id: 'b', kind: 'brand', name: 'Yo' }, rival = { ...t, id: 'r', kind: 'competitor', name: 'Rival' }, sector = { ...t, id: 's', kind: 'topic', name: 'Sector' };
    const list2 = [
      ...Array.from({ length: 3 }, (_, i) => ({ ...m('b' + i, now - D), topicIds: ['b'], likes: 10 })),
      { ...m('r0', now - D), topicIds: ['r'], likes: 30 },
      { ...m('s0', now - D), topicIds: ['s'] },
    ];
    const sov = L.shareOfVoice([brand, rival, sector], list2);
    assert.deepStrictEqual(sov.map((r) => [r.topic.name, r.count, Math.round(r.share * 100), Math.round(r.shareI * 100)]), [['Yo', 3, 75, 50], ['Rival', 1, 25, 50]]);
    const st = L.listenStats([...list2, { ...m('n', now - 3 * D), sentiment: 'neg' }], now - 7 * D, now);
    assert.deepStrictEqual([st.count, st.sentiment.neg, st.byDay.length, st.byDay.reduce((s, d) => s + d.count, 0)], [6, 1, 8, 6]);
    console.log('✔ Cuota de voz frente a la competencia y estadísticas por día');

    const quiet = Array.from({ length: 7 }, (_, i) => m('q' + i, now - (2 + i) * D));
    const spike = Array.from({ length: 8 }, (_, i) => m('s' + i, now - i * 36e5));
    const neg = { ...m('neg', now - 36e5), sentiment: 'neg', views: 50000 };
    const alerts = L.detectAlerts([...quiet, ...spike, neg], [neg], [{ ...t, name: 'Dark Money' }], now);
    assert.deepStrictEqual(alerts.map((x) => x.kind), ['spike', 'negative']);
    assert.match(alerts[0].text, /9 en 24 h/);
    assert.deepStrictEqual(L.detectAlerts(quiet, [], [t], now), [], 'sin pico no avisa');
    console.log('✔ Avisos de picos de menciones y de menciones negativas con impacto');

    const batch = [m('1', now), m('2', now), m('3', now)];
    assert.deepStrictEqual(L.parseSentiments({ 1: 'pos', 2: 'malo', 3: 'neg', 9: 'pos' }, batch), { 1: 'pos', 3: 'neg' });
    assert.match(L.sentimentPrompt(batch, [t]), /1\. \[tema: DM\] Dark Money/);
    console.log('✔ Sentimiento con Claude: respuesta validada y emparejada con cada mención');

    // Días del gráfico con el calendario: octubre (cambio de hora) tiene sus 31 días, sin repetir ni perder ninguno.
    const oct = L.listenStats([], +new Date(2026, 9, 1, 12), +new Date(2026, 10, 1));
    assert.strictEqual(oct.byDay.length, 31);
    assert.strictEqual(new Set(oct.byDay.map((d) => new Date(d.day).getDate())).size, 31);
    // Comparación solo con periodos vigilados enteros (la primera búsqueda trae pocas menciones antiguas).
    assert.strictEqual(L.periodChange(30, 10, now - 14 * D, now - 3 * D), null, 'empezó a vigilar hace 3 días');
    assert.strictEqual(L.periodChange(30, 10, now - 14 * D, now - 20 * D), 200);
    assert.strictEqual(L.watchStart({ mentions: [{ fetchedAt: 5 }, { fetchedAt: 3 }] }), 3);
    assert.strictEqual(L.watchStart({ since: 9, mentions: [{ fetchedAt: 3 }] }), 9);
    console.log('✔ Mediciones exactas: días con cambio de hora y comparaciones justas');
  } finally {
    await server.close();
  }
  const S = require('../electron/listening.cjs');
  const now = Date.now();
  assert.ok(Math.abs(S.relativeTime('hace 3 días', now) - (now - 3 * 864e5)) < 1000);
  assert.ok(Math.abs(S.relativeTime('2 hours ago', now) - (now - 2 * 36e5)) < 1000);
  assert.strictEqual(S.relativeTime('Emitido en directo', now), null);
  assert.deepStrictEqual(S.SOURCES, ['news', 'youtube', 'hn', 'bluesky', 'mastodon', 'x']);
  console.log('✔ Fechas relativas de YouTube («hace 3 días», «2 hours ago»)');
})().catch((e) => { console.error('✘', e); process.exit(1); });
