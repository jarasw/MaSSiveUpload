// Comprueba que cada proyecto tiene sus propias sesiones y cuentas conectadas, sin mezclarse.
// Uso: node tests/scope.test.cjs
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// Electron simulado: safeStorage sin cifrado.
require.cache[require.resolve('electron')] = { exports: { safeStorage: { isEncryptionAvailable: () => false } } };

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'msu-scope-'));
const store = require('../electron/store.cjs');
store.init(dir);
// "Dark Money" ya tenía cuentas leídas: es el dueño de las sesiones antiguas.
store.set('projects', [{ id: 'default', name: 'Mi proyecto' }, { id: 'dm1', name: 'Dark Money', accounts: { instagram: {}, youtube: {} } }]);
store.set('activeProject', 'default');

const scope = require('../electron/scope.cjs');
const secrets = require('../electron/secrets.cjs');
secrets.init(dir);

// Dueño heredado: el proyecto que ya usaba las sesiones.
assert.strictEqual(scope.legacyOwner(), 'dm1');
// Dark Money conserva sus sesiones de siempre; el resto tiene las suyas propias.
assert.strictEqual(scope.partition('dm1', 'instagram'), 'persist:msu-instagram');
assert.strictEqual(scope.partition('default', 'instagram'), 'persist:msu-p-default-instagram');
assert.notStrictEqual(scope.partition('default', 'instagram'), scope.partition('otro', 'instagram'));
// Identificadores raros no pueden salirse de su partición.
assert.strictEqual(scope.partition('../x y', 'x'), 'persist:msu-p-xy-x');

// Secretos: la app de desarrollador es común, las cuentas conectadas no.
scope.current.run('dm1', () => secrets.setScoped('youtube', { clientId: 'APP', clientSecret: 'S', refreshToken: 'tok-dm', account: { name: 'Dark Money TV' } }));
scope.current.run('default', () => {
  const s = secrets.getScoped('youtube');
  assert.strictEqual(s.clientId, 'APP');
  assert.strictEqual(s.refreshToken, undefined, 'otro proyecto no debe ver la cuenta de Dark Money');
  secrets.setScoped('youtube', { refreshToken: 'tok-otro', account: { name: 'Cliente' } });
});
scope.current.run('dm1', () => assert.strictEqual(secrets.getScoped('youtube').account.name, 'Dark Money TV'));
scope.current.run('default', () => assert.strictEqual(secrets.getScoped('youtube').account.name, 'Cliente'));
// Desconectar en un proyecto no toca el otro.
scope.current.run('default', () => secrets.clearScoped('youtube', ['refreshToken', 'account']));
scope.current.run('dm1', () => assert.strictEqual(secrets.getScoped('youtube').refreshToken, 'tok-dm'));
// Borrar un proyecto borra sus conexiones.
scope.current.run('p2', () => secrets.setScoped('linkedin', { accessToken: 'x' }));
secrets.clearProject('p2');
scope.current.run('p2', () => assert.strictEqual(secrets.getScoped('linkedin').accessToken, undefined));

// Pasar las sesiones antiguas a otro proyecto.
scope.setLegacyOwner('default');
assert.strictEqual(scope.partition('default', 'instagram'), 'persist:msu-instagram');
assert.strictEqual(scope.partition('dm1', 'instagram'), 'persist:msu-p-dm1-instagram');

console.log('✔ Sesiones y cuentas separadas por proyecto');
