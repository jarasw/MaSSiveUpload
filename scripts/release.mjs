// Publica una versión nueva en GitHub Releases; la app instalada la descarga sola al abrirse.
// Uso (PowerShell):
//   1. Sube "version" en package.json (p. ej. 0.1.0-beta.6).
//   2. $env:GH_TOKEN = "<token de GitHub con permiso de escritura en el repositorio de versiones>"
//   3. npm run release
// El token solo vive en tu equipo durante la publicación: nunca va dentro de la app.
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const pub = pkg.build?.publish?.[0] ?? {};
const fail = (m) => { console.error('\n✘ ' + m + '\n'); process.exit(1); };

if (!pub.owner || pub.owner === 'PENDIENTE') fail('Falta tu usuario de GitHub en package.json → build.publish[0].owner.');
if (!process.env.GH_TOKEN) fail('Falta GH_TOKEN. En PowerShell: $env:GH_TOKEN = "ghp_…" y vuelve a ejecutar npm run release.');

console.log(`Publicando MaSSive Upload ${pkg.version} en github.com/${pub.owner}/${pub.repo}/releases …`);
const run = (cmd) => execSync(cmd, { cwd: root, stdio: 'inherit' });
run('npx tsc --noEmit -p .');
run('npm test');
run('npx vite build');
run('npx electron-builder --win --publish always');
console.log(`\n✔ Publicada ${pkg.version}. Las apps instaladas la descargarán al abrirse (o en menos de 6 h si siguen abiertas).`);
