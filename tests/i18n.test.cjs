// Prueba el cambio de idioma (src/i18n). Uso: node tests/i18n.test.cjs
const assert = require('node:assert');
const path = require('node:path');
globalThis.window = globalThis.window || {};

(async () => {
  const { createServer } = await import('vite');
  const server = await createServer({ configFile: path.join(__dirname, '..', 'vite.config.ts'), server: { middlewareMode: true }, logLevel: 'silent' });
  try {
    const I = await server.ssrLoadModule('/src/i18n/index.ts');
    const B = await server.ssrLoadModule('/src/i18n/batch.ts');
    const catalog = require('../src/i18n/catalog.json');
    const en = require('../src/i18n/en.json');

    // El inglés incluido cubre todo el catálogo y respeta los huecos {}.
    const missing = [...catalog.strings.filter((s) => !en.strings[s]), ...catalog.templates.filter((s) => !en.templates[s])];
    assert.deepStrictEqual(missing.slice(0, 5), [], `faltan ${missing.length} textos en inglés: ejecuta node scripts/i18n-translate.mjs en "English"`);
    for (const [k, v] of Object.entries(en.templates)) assert.strictEqual(B.holes(v), B.holes(k), `huecos de «${k}»`);
    console.log(`✔ Inglés incluido: ${catalog.strings.length} frases y ${catalog.templates.length} plantillas, con sus huecos`);

    I.useDict('es', null);
    assert.strictEqual(I.translate('Ajustes'), null, 'en español no traduce');
    assert.strictEqual(I.loc(), 'es-ES');
    I.useDict('en', {
      strings: { Ajustes: 'Settings', Calendario: 'Calendar', 'Buscar ahora': 'Search now' },
      templates: { 'Abrir en {}': 'Open in {}', '{} de {} publicaciones': '{1} posts: {0} done', 'Hola {}, tienes {} avisos': 'Hi {}, you have {} alerts' },
    });
    assert.strictEqual(I.loc(), 'en-GB');
    assert.strictEqual(I.translate('Ajustes'), 'Settings');
    assert.strictEqual(I.translate('  Buscar   ahora '), '  Search now ', 'espacios de los lados se conservan; los de dentro se normalizan');
    assert.strictEqual(I.translate('Abrir en Calendario'), 'Open in Calendar', 'traduce también lo que va dentro del hueco');
    assert.strictEqual(I.translate('3 de 10 publicaciones'), '10 posts: 3 done', 'huecos numerados para cambiar el orden');
    assert.strictEqual(I.translate('Hola Ana, tienes 2 avisos'), 'Hi Ana, you have 2 alerts');
    assert.strictEqual(I.translate('Mi publicación sobre Ajustes'), null, 'el contenido del usuario no se toca');
    assert.strictEqual(I.translate('123'), null);
    assert.strictEqual(I.t('Texto desconocido'), 'Texto desconocido');
    console.log('✔ Traducción exacta, plantillas con huecos (también reordenados) y contenido del usuario intacto');

    assert.deepStrictEqual(B.acceptBatch(['Hola', 'Abrir en {}', 'Adiós'], { 1: 'Hello', 2: 'Open', 3: 'Bye' }), { Hola: 'Hello', 'Adiós': 'Bye' }, 'descarta la que pierde el hueco');
    assert.deepStrictEqual(B.acceptBatch(['a {} b {}'], { 1: '{1} x {0}' }), { 'a {} b {}': '{1} x {0}' });
    assert.deepStrictEqual(B.acceptBatch(['Formatos', 'General'], { 1: 'Formats', 2: 'Saved and sent to the client for approval right now (' }), { Formatos: 'Formats' }, 'descarta respuestas cruzadas de otra longitud');
    assert.deepStrictEqual(B.acceptBatch(['a', 'b'], ['x']), {}, 'una lista con otro número de elementos no vale');
    assert.deepStrictEqual(B.acceptBatch(['Hola'], null), {});
    assert.deepStrictEqual(B.parseArray('Aquí tienes:\n```json\n{"1":"a","2":"b"}\n```'), { 1: 'a', 2: 'b' });
    assert.deepStrictEqual(B.parseArray('```json\n["a","b"]\n```'), ['a', 'b']);
    const batches = B.batchesOf(Array.from({ length: 250 }, (_, i) => 'texto ' + i), 6000, 100);
    assert.deepStrictEqual(batches.map((b) => b.length), [100, 100, 50]);
    assert.match(B.batchPrompt('French', ['Hola']), /into French[\s\S]*same 1 keys[\s\S]*\{"1":"Hola"\}/);
    console.log('✔ Lotes para Claude: tamaño, respuesta validada (mismos huecos) y JSON dentro de ```');

    // Con otra IA elegida, «Claude» se muestra con su nombre (salvo «Claude Code», el programa).
    I.useDict('es', null);
    assert.strictEqual(I.translate('Resumir con Claude'), null, 'con Claude no cambia nada');
    I.setAssistantName('Gemini');
    assert.strictEqual(I.translate('Resumir con Claude'), 'Resumir con Gemini');
    assert.strictEqual(I.translate('Instala Claude Code y Claude'), 'Instala Claude Code y Gemini');
    assert.strictEqual(I.translate('Hola', true), null);
    assert.strictEqual(I.translate('Claude', true), null, 'data-keep-brand lo deja igual');
    I.setAssistantName('la IA');
    assert.strictEqual(I.translate('Claude está pensando. Pregunta a Claude'), 'La IA está pensando. Pregunta a la IA');
    I.useDict('en', { strings: { 'Resumir con Claude': 'Summarise with Claude' }, templates: {} });
    I.setAssistantName('ChatGPT');
    assert.strictEqual(I.translate('Resumir con Claude'), 'Summarise with ChatGPT');
    I.setAssistantName('Claude');
    assert.strictEqual(I.translate('Resumir con Claude'), 'Summarise with Claude');
    console.log('✔ Nombre de la IA elegida en toda la pantalla (Claude Code se queda igual)');
  } finally {
    await server.close();
  }
})().catch((e) => { console.error('✘', e); process.exit(1); });
