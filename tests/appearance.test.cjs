// Prueba la apariencia (src/lib/appearance.ts): contraste WCAG de cualquier color de acento en cualquier tema.
// Uso: node tests/appearance.test.cjs
const assert = require('node:assert');
const path = require('node:path');
globalThis.window = globalThis.window || {};

(async () => {
  const { createServer } = await import('vite');
  const server = await createServer({ configFile: path.join(__dirname, '..', 'vite.config.ts'), server: { middlewareMode: true }, logLevel: 'silent' });
  let ok = 0, bad = 0;
  const check = (name, fn) => { try { fn(); ok++; console.log('  ✔', name); } catch (e) { bad++; console.log('  ✘', name, '\n   ', e.message); } };
  try {
    const A = await server.ssrLoadModule('/src/lib/appearance.ts');

    check('contraste conocido: blanco sobre negro 21:1 y gris medio ~4,5:1', () => {
      assert.strictEqual(Math.round(A.contrast('#ffffff', '#000000')), 21);
      assert.ok(Math.abs(A.contrast('#767676', '#ffffff') - 4.54) < 0.02);
      assert.strictEqual(A.hexToRgb('#abc').join(','), '170,187,204');
      assert.strictEqual(A.hexToRgb('nope'), null);
    });

    // Fondos reales de la app (styles.css) donde va texto de acento.
    const BGS = { dark: ['#191b22', '#14161c'], light: ['#ffffff', '#eceef3'] };
    const colors = [...A.ACCENTS.map((c) => c.hex), '#ffff00', '#00ffff', '#111111', '#eeeeee', '#808080', '#ff00ff'];
    check('cualquier acento: texto ≥ 4,5:1 en tema oscuro y claro, y ≥ 7:1 con más contraste', () => {
      for (const theme of ['dark', 'light']) for (const hex of colors) {
        const t = A.accentTokens(hex, theme, false);
        for (const bg of BGS[theme]) assert.ok(A.contrast(t['--accent-text'], bg) >= 4.5, `${hex} ${theme} sobre ${bg}: ${A.contrast(t['--accent-text'], bg).toFixed(2)}`);
        const more = A.accentTokens(hex, theme, true);
        const panel = theme === 'dark' ? '#000000' : '#ffffff';
        assert.ok(A.contrast(more['--accent-text'], panel) >= 7, `${hex} ${theme} AAA`);
      }
    });

    check('botones: el texto sobre el color de acento siempre se lee (≥ 4,5:1)', () => {
      for (const theme of ['dark', 'light']) for (const hex of colors) {
        const t = A.accentTokens(hex, theme, false);
        assert.ok(A.contrast(t['--on-accent'], t['--accent']) >= 4.5, `${hex}: ${t['--on-accent']} sobre ${t['--accent']}`);
      }
    });

    check('el color elegido se respeta: ámbar sigue siendo ámbar (texto oscuro), violeta con texto blanco', () => {
      const amber = A.accentTokens('#f59e0b', 'dark');
      assert.strictEqual(amber['--accent'], '#f59e0b');
      assert.strictEqual(amber['--on-accent'], '#111318');
      // Violeta con blanco da 4,4:1: se oscurece apenas (mismo tono) hasta llegar a 4,5:1.
      const violet = A.accentTokens('#7c5cff', 'dark');
      assert.strictEqual(violet['--on-accent'], '#ffffff');
      const [r, g, b] = A.hexToRgb(violet['--accent']);
      assert.ok(Math.abs(r - 124) <= 8 && Math.abs(g - 92) <= 8 && Math.abs(b - 255) <= 12, violet['--accent']);
    });

    check('color no válido → acento por defecto', () => {
      assert.strictEqual(A.accentTokens('rojo', 'dark')['--accent'], A.accentTokens('#7c5cff', 'dark')['--accent']);
    });
  } finally {
    await server.close();
  }
  console.log(`\n${ok} ✔  ${bad} ✘`);
  process.exit(bad ? 1 : 0);
})();
