// Prueba las copias de seguridad y la recuperación de datos dañados (sin Electron).
// Uso: node tests/backup.test.cjs
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const store = require('../electron/store.cjs');
const backup = require('../electron/backup.cjs');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'msu-backup-'));
const dataFile = path.join(dir, 'massive-upload-data.json');
const copias = path.join(dir, 'copias');

// Arranque normal con datos.
fs.writeFileSync(dataFile, JSON.stringify({ projects: [{ id: 'dm', name: 'Dark Money' }], posts: [{ id: 'p1' }], ideas: [] }));
assert.strictEqual(store.init(dir).status, 'ok');
backup.init(dir);

// Copia diaria: una sola por día.
const d1 = backup.daily();
assert.ok(d1 && d1.reason === 'diaria');
assert.strictEqual(backup.daily(), null, 'la segunda del mismo día no se repite');
const listed = backup.list();
assert.strictEqual(listed.length, 1);
assert.deepStrictEqual([listed[0].projects, listed[0].posts, listed[0].projectNames[0]], [1, 1, 'Dark Money']);
console.log('✔ Copia diaria (una al día) con resumen de su contenido');

// Restaurar: vuelve al estado de la copia y guarda antes el actual.
store.set('posts', [{ id: 'p1' }, { id: 'p2' }, { id: 'p3' }]);
store.flush();
const manual = backup.create('manual');
store.set('posts', []);
store.flush();
const sum = backup.restore(manual.name);
assert.strictEqual(sum.posts, 3);
assert.strictEqual(store.get('posts').length, 3);
assert.ok(backup.list().some((b) => b.reason === 'antes-de-restaurar' && b.posts === 0), 'el estado anterior se guardó antes de restaurar');
console.log('✔ Restaurar una copia (guardando antes el estado actual)');

// Escrituras bloqueadas mientras se restaura.
store.lock(true);
assert.strictEqual(store.set('posts', []), false);
store.lock(false);
assert.strictEqual(store.get('posts').length, 3);
console.log('✔ La interfaz no puede pisar los datos durante una restauración');

// Archivo dañado: se aparta (no se borra) y se recupera la copia más reciente.
fs.writeFileSync(dataFile, '{"projects": [ roto');
const st = store.init(dir);
assert.strictEqual(st.status, 'damaged');
assert.ok(fs.existsSync(st.damagedFile), 'el archivo dañado se conserva');
const rec = backup.recoverLatest();
assert.ok(rec && rec.projects === 1);
assert.strictEqual(store.get('projects')[0].name, 'Dark Money');
assert.ok(store.readJson(dataFile).projects, 'los datos recuperados ya están guardados');
console.log('✔ Datos dañados: se apartan y se recupera la última copia buena');

// Cierre a mitad de guardado: solo existe el temporal.
fs.renameSync(dataFile, dataFile + '.tmp');
assert.strictEqual(store.init(dir).status, 'ok');
assert.ok(fs.existsSync(dataFile) && store.get('projects').length === 1);
console.log('✔ Guardado interrumpido: se recupera el temporal');

// Un archivo que no es una copia no se puede restaurar.
const bad = path.join(dir, 'otro.json');
fs.writeFileSync(bad, JSON.stringify({ hola: 1 }));
assert.throws(() => backup.restore(bad), /no es una copia/);
console.log('✔ Se rechazan archivos que no son copias');

// Rotación: se quedan las 14 diarias más recientes.
for (let i = 1; i <= 20; i++) {
  const day = String(i).padStart(2, '0');
  fs.writeFileSync(path.join(copias, `massive-upload-copia-2026-01-${day}_10-00-00-diaria.json`), '{"projects":[]}');
}
backup.create('manual');
const daily = fs.readdirSync(copias).filter((n) => n.endsWith('-diaria.json'));
assert.strictEqual(daily.length, 14);
assert.ok(!daily.some((n) => n.includes('2026-01-01_')), 'las más antiguas se borran');
console.log('✔ Rotación: 14 copias diarias');

// Carpeta extra (p. ej. OneDrive): recibe las copias diarias y manuales.
const extra = fs.mkdtempSync(path.join(os.tmpdir(), 'msu-extra-'));
store.set('backupExtraDir', extra);
backup.create('manual');
backup.create('antes-de-importar');
const mirrored = fs.readdirSync(extra);
assert.strictEqual(mirrored.length, 1);
assert.ok(mirrored[0].endsWith('-manual.json'));
console.log('✔ Copia duplicada en la carpeta extra');

fs.rmSync(dir, { recursive: true, force: true });
fs.rmSync(extra, { recursive: true, force: true });
