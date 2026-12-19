// Arranca la app en modo autodiagnóstico y muestra el resultado.
const { spawnSync } = require('node:child_process');
const r = spawnSync(require('electron'), ['.'], { cwd: require('node:path').join(__dirname, '..'), env: { ...process.env, MSU_SELFTEST: '1' }, encoding: 'utf8', timeout: Number(process.env.MSU_SELFTEST_TIMEOUT || 60000) });
const lines = (r.stdout + r.stderr).split('\n').filter((l) => /selftest|renderer|gone/.test(l));
console.log(lines.join('\n') || 'Sin salida de autodiagnóstico');
process.exit(lines.some((l) => l.includes('"desktop":true')) ? 0 : 1);
