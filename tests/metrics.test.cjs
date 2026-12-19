// Prueba los cálculos de Resultados (src/lib/metrics.ts) cargándolos con Vite.
// Uso: node tests/metrics.test.cjs
const assert = require('node:assert');
const path = require('node:path');

// Algunos módulos esperan un navegador: basta con un window vacío.
globalThis.window = globalThis.window || {};

(async () => {
  const { createServer } = await import('vite');
  const server = await createServer({ configFile: path.join(__dirname, '..', 'vite.config.ts'), server: { middlewareMode: true }, logLevel: 'silent' });
  try {
    const M = await server.ssrLoadModule('/src/lib/metrics.ts');
    const DAY = 864e5;

    // Cifras tal y como las escriben las redes.
    assert.strictEqual(M.parseCount('12,3 mil seguidores'), 12300);
    assert.strictEqual(M.parseCount('1.2K'), 1200);
    assert.strictEqual(M.parseCount('3,4 M'), 3400000);
    assert.strictEqual(M.parseCount('1.234'), 1234);
    assert.strictEqual(M.parseCount('1,5 millones'), 1500000);
    assert.strictEqual(M.parseCount('5 me gusta'), 5);
    assert.strictEqual(M.parseCount(''), undefined);
    assert.strictEqual(M.parseCount(42), 42);
    console.log('✔ Lectura de cifras (mil, K, M, millones, separadores)');

    // Tasa de interacción y totales.
    const m = { updatedAt: 1, views: 1000, reach: 500, likes: 40, comments: 5, shares: 3, saves: 2 };
    assert.strictEqual(M.interactionsOf(m), 50);
    assert.strictEqual(M.erOf(m), 10); // 50 / 500 (alcance)
    assert.strictEqual(M.erOf({ updatedAt: 1, views: 200, likes: 10 }), 5); // sin alcance: visualizaciones
    assert.strictEqual(M.erOf({ updatedAt: 1, likes: 10 }), null);

    const now = Date.now();
    const post = (id, pid, at, metrics, extra = {}) => ({ id, platforms: [pid], publishedOn: { [pid]: at }, metrics: metrics ? { [pid]: metrics } : undefined, media: [], overrides: {}, title: id, text: '', scheduledAt: at, ...extra });
    const posts = [
      post('a', 'instagram', now - 2 * DAY, { updatedAt: 1, views: 1000, reach: 800, likes: 80 }),
      post('b', 'tiktok', now - 3 * DAY, { updatedAt: 1, views: 5000, likes: 100 }),
      post('c', 'instagram', now - 40 * DAY, { updatedAt: 1, views: 300, likes: 3 }),
      post('d', 'x', now - 4 * DAY, null),
      { ...post('e', 'x', 0, null), publishedOn: {} }, // sin publicar: no cuenta
    ];
    const rows = M.publishedRows(posts, now - 30 * DAY, now + 1);
    assert.deepStrictEqual(rows.map((r) => r.post.id).sort(), ['a', 'b', 'd']);
    const s = M.summarize(rows);
    assert.strictEqual(s.posts, 3);
    assert.strictEqual(s.withData, 2);
    assert.strictEqual(s.views, 6000);
    assert.strictEqual(s.interactions, 180);
    assert.strictEqual(Math.round(s.er * 100) / 100, 3.1); // 180 / (800 + 5000)
    assert.strictEqual(M.missingMetrics(posts, now).map((r) => r.post.id).join(), 'd');
    assert.strictEqual(M.change(150, 100), 50);
    assert.strictEqual(M.change(1, 0), null);
    console.log('✔ Totales, tasa de interacción y pendientes');

    // Periodos: el anterior tiene la misma duración y acaba donde empieza el actual.
    for (const id of ['7d', '30d', '90d', 'prevMonth']) {
      const p = M.periodRange(id, new Date(2026, 11, 15, 10));
      assert.ok(p.from < p.to && p.prevTo === p.from && p.prevFrom < p.prevTo, id);
    }
    // Mes en curso (1–15 dic) frente a los mismos días del mes anterior (1–15 nov), no frente a noviembre entero.
    const cm = M.periodRange('month', new Date(2026, 11, 15, 10));
    assert.strictEqual(new Date(cm.prevFrom).getDate(), 1);
    assert.strictEqual(new Date(cm.prevTo).getMonth(), 10);
    assert.strictEqual(new Date(cm.prevTo).getDate(), 16);
    const cm31 = M.periodRange('month', new Date(2027, 2, 31, 10)); // 31 de marzo → hasta el 28 de febrero incluido
    assert.strictEqual(new Date(cm31.prevTo).getMonth(), 2);
    assert.strictEqual(new Date(cm31.prevTo).getDate(), 1);
    const pm = M.periodRange('prevMonth', new Date(2026, 11, 15));
    assert.strictEqual(new Date(pm.from).getMonth(), 10);
    assert.strictEqual(new Date(pm.to).getMonth(), 11);
    const t = M.trend(rows, M.periodRange('7d', new Date(now)), (l) => l.length);
    assert.strictEqual(t.length, 7);
    assert.strictEqual(t.reduce((n, d) => n + d.value, 0), 3);
    console.log('✔ Periodos y evolución');

    // Mejores horas aprendidas: los jueves a las 20 h funcionan mucho mejor que el resto.
    const learn = [];
    const base = new Date(2026, 8, 7); // lunes
    for (let w = 0; w < 6; w++) {
      const good = new Date(base); good.setDate(good.getDate() + w * 7 + 3); good.setHours(20);
      const bad = new Date(base); bad.setDate(bad.getDate() + w * 7); bad.setHours(9);
      learn.push(post('g' + w, 'instagram', +good, { updatedAt: 1, reach: 100, likes: 20 }));
      learn.push(post('b' + w, 'instagram', +bad, { updatedAt: 1, reach: 100, likes: 2 }));
    }
    const slots = M.learnedSlots('instagram', learn);
    assert.ok(slots, 'con 12 publicaciones ya aprende');
    assert.deepStrictEqual(slots.days, [4]); // jueves
    assert.strictEqual(slots.hours[0], 20);
    assert.strictEqual(M.learnedSlots('instagram', learn.slice(0, 5)), null); // pocos datos: horas generales
    const hm = M.heatmap(M.publishedRows(learn));
    assert.strictEqual(hm.cells[3][M.bandOf(20)].n, 6);
    // Un solo caso viral no gana a una franja con muchas publicaciones buenas (media ajustada).
    const lucky = new Date(base); lucky.setDate(lucky.getDate() + 1); lucky.setHours(14);
    // (26 % en 1 publicación frente a 20 % de media en 6)
    const hm2 = M.heatmap(M.publishedRows([...learn, post('suerte', 'instagram', +lucky, { updatedAt: 1, reach: 100, likes: 26 })]));
    const thu = hm2.cells[3][M.bandOf(20)], tue = hm2.cells[1][M.bandOf(14)];
    assert.ok(tue.avg > thu.avg && thu.score > tue.score, 'la franja con 6 buenas va por delante');
    assert.strictEqual(M.median([1, 100, 3]), 3);
    assert.strictEqual(M.median([4, 1, 3, 2]), 2.5);
    // Medias de visualizaciones solo con las publicaciones que tienen esa cifra; cifras apuntadas demasiado pronto.
    const mix = [post('v1', 'tiktok', now - 20 * DAY, { updatedAt: now - 19.5 * DAY, views: 1000, likes: 50 }), post('v2', 'tiktok', now - 3 * DAY, { updatedAt: now, likes: 5 })];
    assert.strictEqual(M.byPlatform(M.publishedRows(mix))[0].avgViews, 1000, 'la que solo tiene likes no cuenta como 0 vistas');
    assert.deepStrictEqual(M.staleMetrics(mix, now).map((r) => r.post.id), ['v1']);
    console.log('✔ Mejores horas aprendidas de tus resultados');

    // Enlaces: distintas formas del mismo vídeo se reconocen.
    assert.strictEqual(M.postKey('https://youtu.be/dQw4w9WgXcQ?si=x'), M.postKey('https://www.youtube.com/watch?v=dQw4w9WgXcQ'));
    assert.strictEqual(M.postKey('https://www.youtube.com/shorts/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
    assert.strictEqual(M.postKey('https://www.tiktok.com/@dark/video/7311?lang=es'), '7311');
    assert.strictEqual(M.postKey('https://www.instagram.com/reel/AbC_1/'), 'AbC_1');
    assert.strictEqual(M.postKey('https://x.com/dark/status/99'), '99');
    const project = {
      id: 'p', pillars: [], accounts: { tiktok: { platform: 'tiktok', handle: 'dark', items: [{ id: '1', url: 'https://www.tiktok.com/@dark/video/7311', views: '12,5 mil', image: null }], fetchedAt: now, avatar: null } },
    };
    const linked = [post('v', 'tiktok', now - DAY, { updatedAt: 1, url: 'https://tiktok.com/@dark/video/7311?x=1' })];
    assert.deepStrictEqual(M.matchAccountViews(project, linked), [{ postId: 'v', pid: 'tiktok', views: 12500 }]);
    console.log('✔ Visualizaciones leídas de la cuenta por enlace');

    // Seguidores: un punto por día y red; variación en el periodo.
    let hist = M.withFollowerPoint([], { platform: 'instagram', stats: { followers: '1.000' }, fetchedAt: now - 10 * DAY, items: [], avatar: null, handle: 'x' });
    hist = M.withFollowerPoint(hist, { platform: 'instagram', stats: { followers: '1.100' }, fetchedAt: now - 10 * DAY + 1000, items: [], avatar: null, handle: 'x' });
    assert.strictEqual(hist.length, 1, 'mismo día: se sustituye');
    hist = M.withFollowerPoint(hist, { platform: 'instagram', stats: { followers: '1,3 mil' }, fetchedAt: now, items: [], avatar: null, handle: 'x' });
    const fc = M.followerChange({ followers: hist }, now - 30 * DAY, now + 1);
    assert.strictEqual(fc[0].end, 1300);
    assert.strictEqual(fc[0].delta, 200);
    console.log('✔ Historial y variación de seguidores');

    // Contexto para Claude: solo con datos suficientes.
    assert.strictEqual(M.performanceContext({ pillars: [] }, posts.slice(0, 1)), '');
    assert.match(M.performanceContext({ pillars: [] }, learn), /RESULTADOS REALES/);
    console.log('✔ Resumen de resultados para Claude');
  } finally {
    await server.close();
  }
})().catch((e) => { console.error('✘', e); process.exit(1); });
