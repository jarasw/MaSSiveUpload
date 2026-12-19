// Publica una versión nueva: crea la etiqueta v<versión> y la sube a GitHub.
// GitHub Actions (.github/workflows/release.yml) compila el instalador en Windows y lo publica en Releases;
// las apps instaladas lo descargan solas al abrirse. No hace falta ninguna clave en tu equipo.
// Uso: sube "version" en package.json, haz commit y ejecuta npm run release.
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const pub = pkg.build?.publish?.[0] ?? {};
const sh = (cmd) => execSync(cmd, { cwd: root, encoding: 'utf8' }).trim();
const run = (cmd) => execSync(cmd, { cwd: root, stdio: 'inherit' });
const fail = (m) => { console.error('\n✘ ' + m + '\n'); process.exit(1); };

const tag = 'v' + pkg.version;
if (sh('git status --porcelain')) fail('Hay cambios sin guardar en git: haz commit antes de publicar.');
if (sh(`git tag --list ${tag}`)) fail(`La versión ${pkg.version} ya está publicada: sube "version" en package.json.`);

console.log(`Comprobando ${pkg.version} antes de publicar…`);
run('npx tsc --noEmit -p .');
run('npm test');

run(`git tag -a ${tag} -m "MaSSive Upload ${pkg.version}"`);
run('git push origin HEAD');
run(`git push origin ${tag}`);
console.log(`\n✔ Enviada ${tag}. GitHub compila y publica el instalador en unos minutos:`);
console.log(`  https://github.com/${pub.owner}/${pub.repo}/actions`);
console.log(`  https://github.com/${pub.owner}/${pub.repo}/releases`);
