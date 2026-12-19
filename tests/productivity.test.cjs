// Prueba plantillas, UTM, recorte y CSV (src/lib/productivity.ts).
// Uso: node tests/productivity.test.cjs
const assert = require('node:assert');
const path = require('node:path');

globalThis.window = globalThis.window || {};

(async () => {
  const { createServer } = await import('vite');
  const server = await createServer({ configFile: path.join(__dirname, '..', 'vite.config.ts'), server: { middlewareMode: true }, logLevel: 'silent' });
  try {
    const P = await server.ssrLoadModule('/src/lib/productivity.ts');
    const V = await server.ssrLoadModule('/src/lib/validate.ts');
    const project = { id: 'c', name: 'Café Sol', pillars: [{ id: 'e', name: 'Educación' }], client: { name: 'Laura' } };

    // Plantillas
    const at = new Date(2026, 11, 18, 10, 30).getTime();
    assert.strictEqual(P.fillTemplate('Hoy {dia} en {proyecto} ({fecha}, {hora}) para {cliente}', { project, at }), 'Hoy viernes en Café Sol (18 de diciembre, 10:30) para Laura');
    assert.deepStrictEqual(P.insertTemplate('', { kind: 'texto' }, 'Hola'), { text: 'Hola', cursor: 4 });
    assert.strictEqual(P.insertTemplate('Texto  ', { kind: 'firma' }, '— Café Sol').text, 'Texto\n\n— Café Sol');
    assert.deepStrictEqual(P.insertTemplate('AB', { kind: 'texto' }, 'x', 1), { text: 'A x B', cursor: 3 });
    console.log('✔ Plantillas: variables, firma al final e inserción en el cursor');

    // UTM
    const t = 'Reserva en https://cafesol.es/reservas. Síguenos en https://instagram.com/cafesol y https://shop.es/?utm_source=mail';
    const ig = P.withUtm(t, 'instagram', { campaign: 'Navidad 2026' });
    assert.match(ig, /https:\/\/cafesol\.es\/reservas\?utm_source=instagram&utm_medium=social&utm_campaign=navidad-2026\./);
    assert.match(ig, /https:\/\/instagram\.com\/cafesol /, 'los enlaces a redes no se tocan');
    assert.match(ig, /utm_source=mail$/, 'se respetan los UTM que ya tenga');
    assert.deepStrictEqual(P.linksIn(t), ['https://cafesol.es/reservas', 'https://instagram.com/cafesol', 'https://shop.es/?utm_source=mail']);
    const post = { text: t, overrides: { x: { text: 'Mira https://cafesol.es' } }, utm: { campaign: 'navidad' } };
    assert.match(V.platformText('x', post), /cafesol\.es\/\?utm_source=x&utm_medium=social&utm_campaign=navidad/);
    assert.match(V.platformText('linkedin', post), /utm_source=linkedin/);
    assert.strictEqual(V.platformText('linkedin', { ...post, utm: undefined }), t);
    console.log('✔ UTM por red en los enlaces (sin tocar enlaces a redes ni UTM existentes)');

    // Recorte
    assert.strictEqual(P.fitRatio(1080, 1350, [0.8, 1.91]), null);
    assert.strictEqual(P.fitRatio(1080, 1920, [0.8, 1.91]), 0.8);
    assert.strictEqual(P.fitRatio(3000, 1000, [0.8, 1.91]), 1.91);
    assert.deepStrictEqual(P.cropRect(1080, 1920, 0.8), { x: 0, y: 285, w: 1080, h: 1350 });
    assert.deepStrictEqual(P.cropRect(1080, 1920, 0.8, { x: 0.5, y: 0 }), { x: 0, y: 0, w: 1080, h: 1350 });
    assert.deepStrictEqual(P.cropRect(2000, 1000, 1), { x: 500, y: 0, w: 1000, h: 1000 });
    const targets = P.cropTargets([{ kind: 'image', width: 1080, height: 1920 }, { kind: 'video', width: 10, height: 1 }], [{ pid: 'instagram', range: [0.8, 1.91] }, { pid: 'facebook', range: [0.8, 1.91] }, { pid: 'tiktok', range: [0.5, 0.6] }]);
    assert.deepStrictEqual(targets.map((x) => [x.label, x.platforms]), [['4:5', ['instagram', 'facebook']]]);
    console.log('✔ Recorte: proporción adecuada y encuadre en el punto de interés');

    // CSV
    const csv = '﻿Fecha;Hora;Redes;Texto;Pilar\n18/12/2026;10:30;IG, TikTok;"Hola; con ""comillas""\ny salto";Educación\n2026-12-19;;linkedin;Otra;\n32/13/2026;;Myspace;;';
    const { rows, missing } = P.csvToRows(csv, ['instagram']);
    assert.deepStrictEqual(missing, []);
    assert.strictEqual(rows.length, 3);
    assert.strictEqual(rows[0].text, 'Hola; con "comillas"\ny salto');
    assert.deepStrictEqual(rows[0].platforms, ['instagram', 'tiktok']);
    assert.strictEqual(rows[0].scheduledAt, new Date(2026, 11, 18, 10, 30).getTime());
    assert.strictEqual(rows[0].pillar, 'Educación');
    assert.strictEqual(rows[1].scheduledAt, new Date(2026, 11, 19, 10, 0).getTime(), 'sin hora: 10:00');
    assert.strictEqual(rows[2].errors.length, 3);
    assert.deepStrictEqual(P.parseCsv('a,b\n1,"x,y"'), [['a', 'b'], ['1', 'x,y']]);
    assert.deepStrictEqual(P.csvToRows('fecha,redes\n1/1/2027,ig', []).missing, ['texto']);
    const out = P.postsToCsv([{ title: '', text: 'Hola; "yo"', platforms: ['instagram'], scheduledAt: at, status: 'scheduled', media: [], pillarId: 'e' }], project);
    const back = P.parseCsv(out);
    assert.deepStrictEqual(back[1].slice(0, 6), ['18/12/2026', '10:30', 'Instagram', '', 'Hola; "yo"', 'Educación']);
    console.log('✔ CSV: Excel en español, comillas, saltos de línea, fechas y redes; exportar y volver a leer');
  } finally {
    await server.close();
  }
})().catch((e) => { console.error('✘', e); process.exit(1); });
