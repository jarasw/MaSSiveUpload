// Traduce el catálogo de la interfaz (src/i18n/catalog.json) con Claude Code (la sesión del plan, sin API de pago).
// Uso: node scripts/i18n-translate.mjs en "English" [--model sonnet]  → src/i18n/en.json (solo traduce lo que falta)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [code, language] = process.argv.slice(2);
const model = process.argv.includes('--model') ? process.argv[process.argv.indexOf('--model') + 1] : 'sonnet';
if (!code || !language) { console.error('Uso: node scripts/i18n-translate.mjs <código> <idioma>'); process.exit(1); }

const bin = [path.join(os.homedir(), '.local', 'bin', 'claude.exe'), path.join(os.homedir(), '.local', 'bin', 'claude')].find((p) => fs.existsSync(p)) || 'claude';
function ask(prompt) {
  return new Promise((resolve, reject) => {
    const env = { ...process.env };
    for (const k of ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'CLAUDECODE', 'CLAUDE_CODE_ENTRYPOINT']) delete env[k];
    const child = spawn(bin, ['-p', '--output-format', 'json', '--no-session-persistence', '--strict-mcp-config', '--model', model, '--tools', ''], { env, cwd: os.tmpdir(), windowsHide: true });
    let out = '', err = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('close', (c) => {
      try { const j = JSON.parse(out); if (j.is_error) reject(new Error(j.result)); else resolve(j.result); } catch { reject(new Error(err || out || 'exit ' + c)); }
    });
    child.stdin.end(prompt);
  });
}

const server = await createServer({ configFile: path.join(ROOT, 'vite.config.ts'), server: { middlewareMode: true }, logLevel: 'silent' });
try {
  const B = await server.ssrLoadModule('/src/i18n/batch.ts');
  const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/i18n/catalog.json'), 'utf8'));
  const file = path.join(ROOT, 'src/i18n', `${code}.json`);
  const dict = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { strings: {}, templates: {} };
  for (const kind of ['strings', 'templates']) {
    for (let round = 0; round < 3; round++) {
      const todo = catalog[kind].filter((s) => !dict[kind][s]);
      if (!todo.length) break;
      const batches = B.batchesOf(todo, 5000, 100);
      console.log(`${kind}: faltan ${todo.length} (${batches.length} lotes, vuelta ${round + 1})`);
      let next = 0;
      const worker = async () => {
        while (next < batches.length) {
          const i = next++;
          try {
            const got = B.acceptBatch(batches[i], B.parseArray(await ask(B.batchPrompt(language, batches[i]))));
            Object.assign(dict[kind], got);
            fs.writeFileSync(file, JSON.stringify(dict, null, 1));
            console.log(`  lote ${i + 1}/${batches.length}: ${Object.keys(got).length}/${batches[i].length}`);
          } catch (e) { console.log(`  lote ${i + 1} falló: ${String(e.message).slice(0, 160)}`); }
        }
      };
      await Promise.all([worker(), worker(), worker(), worker()]);
    }
  }
  // Solo lo que sigue en el catálogo.
  for (const kind of ['strings', 'templates']) dict[kind] = Object.fromEntries(catalog[kind].filter((s) => dict[kind][s]).map((s) => [s, dict[kind][s]]));
  fs.writeFileSync(file, JSON.stringify(dict, null, 1));
  console.log('Listo:', file, Object.keys(dict.strings).length, '/', catalog.strings.length, 'frases,', Object.keys(dict.templates).length, '/', catalog.templates.length, 'plantillas');
} finally {
  await server.close();
}
