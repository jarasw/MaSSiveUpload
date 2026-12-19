// Prueba el indicador SEO (src/lib/seo.ts) y el contenido por red (src/lib/validate.ts).
// Uso: node tests/seo.test.cjs
const assert = require('node:assert');
const path = require('node:path');

globalThis.window = globalThis.window || {};

(async () => {
  const { createServer } = await import('vite');
  const server = await createServer({ configFile: path.join(__dirname, '..', 'vite.config.ts'), server: { middlewareMode: true }, logLevel: 'silent' });
  try {
    const S = await server.ssrLoadModule('/src/lib/seo.ts');
    const V = await server.ssrLoadModule('/src/lib/validate.ts');
    const img = (id, w, h, alt) => ({ id, name: id + '.jpg', kind: 'image', path: null, url: 'x', width: w, height: h, size: 1000, ...(alt ? { alt } : {}) });
    const vid = (id, w, h, duration) => ({ id, name: id + '.mp4', kind: 'video', path: null, url: 'x', width: w, height: h, size: 1000, duration });
    const post = (x) => ({ id: 'p', createdAt: 0, updatedAt: 0, status: 'draft', scheduledAt: null, title: '', text: '', description: '', tags: [], media: [], thumbnail: null, platforms: ['instagram'], overrides: {}, publishedOn: {}, ...x });
    const check = (r, id) => r.checks.find((c) => c.id === id);

    // --- Coincidencia de palabra clave ---
    assert.strictEqual(S.kwMatch('Mis RECETAS FÁCILES de hoy', 'recetas fáciles'), 1);
    assert.strictEqual(S.kwMatch('Una receta muy facil', 'recetas fáciles'), 0.7);
    assert.strictEqual(S.kwMatch('Recetas fáciles para el lunes', 'recetas fáciles de cena'), 0.35);
    assert.strictEqual(S.kwMatch('Nada que ver', 'recetas fáciles'), 0);
    assert.strictEqual(S.kwCount('ahorro, ahorro y más ahorro', 'ahorro'), 3);
    console.log('✔ Palabra clave: frase exacta, plurales y tildes, coincidencia parcial');

    // --- Instagram bien hecho ---
    const good = post({
      keyword: 'recetas fáciles',
      text: 'Recetas fáciles para cenar en 10 minutos 🍳 Tres ideas con lo que tienes en la nevera.\n\n¿Cuál pruebas primero? Guárdalo para esta semana.\n\n#recetasfaciles #cenasrapidas #cocinacasera',
      media: [img('a', 1080, 1350, 'Tortilla y ensalada: recetas fáciles para cenar')],
    });
    const rg = S.seoScore('instagram', good);
    assert.ok(rg.score >= 90, 'instagram bueno: ' + rg.score + ' ' + JSON.stringify(rg.checks.map((c) => [c.id, c.value])));
    assert.strictEqual(check(rg, 'tags').value, 1);
    assert.strictEqual(check(rg, 'alt').value, 1);

    // Mismo post con 8 hashtags, sin texto alternativo y con un enlace: baja y explica por qué.
    const bad = post({ ...good, text: good.text + ' #a #b #c #d #e https://web.es', media: [img('a', 1080, 1350)] });
    const rb = S.seoScore('instagram', bad);
    assert.ok(rb.score < rg.score - 25, `baja: ${rb.score} vs ${rg.score}`);
    assert.strictEqual(check(rb, 'tags').value, 0);
    assert.match(check(rb, 'tags').detail, /solo admite 5/);
    assert.strictEqual(check(rb, 'link').value, 0);
    assert.strictEqual(check(rb, 'format').value, 0, 'el límite de hashtags es un error de publicación');
    assert.ok(S.gain(rb, check(rb, 'alt')) > 0);
    console.log('✔ Instagram: post cuidado ≥90; con 8 hashtags, sin ALT y con enlace baja y dice por qué');

    // --- Sin palabra clave ---
    const none = S.seoScore('instagram', post({ text: 'Hoy toca algo distinto en el local' }));
    assert.strictEqual(none.keyword, '');
    assert.match(check(none, 'kw').detail, /Escribe la palabra clave/);
    const fromProject = S.seoScore('instagram', post({ text: 'Nuevo brunch de domingo en el local' }), ['café de especialidad', 'brunch']);
    assert.strictEqual(fromProject.keyword, 'brunch');
    assert.strictEqual(fromProject.keywordFrom, 'project');
    console.log('✔ Sin palabra clave lo avisa; si el texto usa una del proyecto, la detecta');

    // --- Relleno ---
    const stuffed = S.seoScore('instagram', post({ keyword: 'ahorro', text: 'Ahorro: el ahorro es clave. Ahorro cada mes y ahorro más. #ahorro' }));
    assert.strictEqual(check(stuffed, 'stuffing').value, 0);
    console.log('✔ Detecta el relleno de palabras clave');

    // --- X: enlace en el post o en la respuesta ---
    const xp = post({ platforms: ['x'], keyword: 'fondos indexados', text: '¿Fondos indexados o depósito? Te lo explico https://blog.es/fondos' });
    assert.strictEqual(check(S.seoScore('x', xp), 'link').value, 0.1);
    const xr = post({ ...xp, text: '¿Fondos indexados o depósito? Te lo explico en la respuesta 👇', overrides: { x: { firstComment: 'https://blog.es/fondos' } } });
    assert.strictEqual(check(S.seoScore('x', xr), 'link').value, 1);
    assert.ok(S.seoScore('x', xr).score > S.seoScore('x', xp).score);
    console.log('✔ X: el enlace en el post resta; en la respuesta, no');

    // --- YouTube ---
    const ytBase = { platforms: ['youtube'], keyword: 'presupuesto mensual', title: 'Presupuesto mensual: cómo hacerlo en 10 minutos',
      text: 'Presupuesto mensual paso a paso con una hoja gratis. Te enseño a repartir ingresos, gastos fijos y ahorro sin agobios, con ejemplos reales y los errores más comunes que veo cada semana.\n\n00:00 Intro\n01:10 Ingresos\n03:40 Gastos\n06:20 Ahorro\n\n#finanzaspersonales',
      media: [vid('v', 1920, 1080, 600)] };
    const yGood = S.seoScore('youtube', post({ ...ytBase, thumbnail: img('t', 1280, 720) }));
    const yNoThumb = S.seoScore('youtube', post(ytBase));
    assert.ok(yGood.score >= 90, 'youtube bueno: ' + yGood.score + ' ' + JSON.stringify(yGood.checks.map((c) => [c.id, c.value])));
    assert.strictEqual(check(yGood, 'chapters').value, 1);
    assert.ok(yGood.score - yNoThumb.score >= 10);
    const yLate = S.seoScore('youtube', post({ ...ytBase, title: 'Te enseño todo lo que necesitas saber sobre tu presupuesto mensual', thumbnail: img('t', 1280, 720) }));
    assert.strictEqual(check(yLate, 'title-kw').value, 0.8);
    console.log('✔ YouTube: título, descripción, capítulos y miniatura; sin miniatura o con la palabra clave al final, baja');

    // --- Threads: una etiqueta ---
    assert.strictEqual(check(S.seoScore('threads', post({ platforms: ['threads'], text: 'Hola #uno #dos' })), 'tags').value, 0.5);
    assert.strictEqual(check(S.seoScore('threads', post({ platforms: ['threads'], text: 'Hola #uno' })), 'tags').value, 1);
    console.log('✔ Threads: una sola etiqueta de tema');

    // --- Contenido por red ---
    const multi = post({ platforms: ['instagram', 'pinterest'], keyword: 'salón nórdico', title: 'Salón nórdico pequeño: 7 ideas', text: 'Ideas para un salón nórdico pequeño y luminoso con poco presupuesto, paso a paso.',
      media: [img('a', 1080, 1350)],
      overrides: { pinterest: { media: [img('p', 1000, 1500, 'Salón nórdico pequeño con sofá gris')], link: 'https://web.es/salon' } } });
    assert.strictEqual(V.platformMedia('pinterest', multi)[0].id, 'p');
    assert.strictEqual(V.platformMedia('instagram', multi)[0].id, 'a');
    const pin = S.seoScore('pinterest', multi);
    assert.strictEqual(check(pin, 'alt').value, 1, 'usa la imagen propia de Pinterest (con ALT)');
    assert.strictEqual(check(pin, 'pin-link').value, 1);
    assert.strictEqual(check(S.seoScore('instagram', multi), 'alt').value, 0);
    // Portada: el carrusel de Instagram no usa portada aparte; el reel y el vídeo de YouTube, sí.
    assert.strictEqual(V.usesCover('instagram', post({ media: [img('a', 1080, 1350), img('b', 1080, 1350)] })), false);
    assert.strictEqual(V.usesCover('instagram', post({ media: [vid('v', 1080, 1920, 20)] })), true);
    assert.strictEqual(V.usesCover('youtube', post({ platforms: ['youtube'], media: [vid('v', 1920, 1080, 600)] })), true);
    assert.strictEqual(V.usesCover('youtube', post({ platforms: ['youtube'], media: [vid('v', 1080, 1920, 30)] })), false, 'short');
    console.log('✔ Archivos propios por red (Pinterest con su imagen) y portada solo donde se usa');
  } finally {
    await server.close();
  }
})().catch((e) => { console.error('✘', e); process.exit(1); });
