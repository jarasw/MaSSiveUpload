// Prueba la aprobación con cliente (src/lib/approval.ts).
// Uso: node tests/approval.test.cjs
const assert = require('node:assert');
const path = require('node:path');

globalThis.window = globalThis.window || {};

(async () => {
  const { createServer } = await import('vite');
  const server = await createServer({ configFile: path.join(__dirname, '..', 'vite.config.ts'), server: { middlewareMode: true }, logLevel: 'silent' });
  try {
    const A = await server.ssrLoadModule('/src/lib/approval.ts');
    const G = await server.ssrLoadModule('/src/lib/agency.ts');
    const post = (extra = {}) => ({ id: 'p', title: '', text: 'Hola', description: '', tags: [], media: [], thumbnail: null, platforms: ['instagram'], overrides: {}, publishedOn: {}, status: 'scheduled', scheduledAt: Date.now() + 864e5, ...extra });
    const project = { id: 'c', name: 'Café Sol', pillars: [], frequency: {}, client: { required: true, name: 'Laura', checklist: ['Logo', 'Enlace'] } };

    // Estados y huella: cambiar el texto tras aprobar obliga a volver a aprobar; mover la fecha no.
    const p = post();
    assert.strictEqual(A.approvalState(p), 'sin-enviar');
    assert.ok(A.needsApproval(p, project));
    assert.ok(!A.needsApproval(p, { ...project, client: { required: false, checklist: [] } }));
    const approved = { ...p, approval: A.withApproval(p, 'aprobada') };
    assert.strictEqual(A.approvalState(approved), 'aprobada');
    assert.ok(!A.needsApproval(approved, project));
    assert.strictEqual(A.approvalState({ ...approved, scheduledAt: 1 }), 'aprobada');
    assert.strictEqual(A.approvalState({ ...approved, text: 'Hola!' }), 'cambiada');
    assert.ok(A.needsApproval({ ...approved, text: 'Hola!' }, project));
    const again = A.withApproval(approved, 'cambios', 'Otra foto');
    assert.strictEqual(again.history.length, 2);
    assert.strictEqual(again.note, 'Otra foto');
    assert.ok(!A.needsApproval({ ...p, status: 'published', publishedOn: { instagram: 1 } }, project), 'lo ya publicado no se bloquea');
    console.log('✔ Estados de aprobación (y volver a aprobar si cambia el contenido)');

    const cs = A.checklistState({ ...p, checks: { Logo: true } }, project);
    assert.deepStrictEqual([cs.done, cs.total, cs.missing], [1, 2, ['Enlace']]);
    console.log('✔ Lista de revisión');

    assert.strictEqual(A.nextLetter([]), 'A');
    assert.strictEqual(A.nextLetter([{}, {}]), 'C');
    const txt = A.proposalText(project, [{ code: 'A1', post: post({ title: 'Café de temporada', text: 'Llega el café de Navidad' }) }, { code: 'A2', post: post({ platforms: ['instagram', 'tiktok'] }) }]);
    assert.match(txt, /Propuesta de publicaciones · Café Sol/);
    assert.match(txt, /Para: Laura/);
    assert.match(txt, /\*A2\* · .* · Instagram, TikTok/);
    assert.match(txt, /A1 OK, A2 cambiar la foto/);
    console.log('✔ Texto de la propuesta para WhatsApp o correo');

    const codes = ['A1', 'A2', 'A3', 'A4'];
    const d = A.quickParse('A1 ok! A2: cambiad la foto por una más luminosa. a3 sí, perfecto\nA4 no me gusta el texto', codes);
    assert.deepStrictEqual(d.map((x) => [x.code, x.status]), [['A1', 'aprobada'], ['A2', 'cambios'], ['A3', 'aprobada'], ['A4', 'cambios']]);
    assert.match(d[1].note, /foto por una más luminosa/);
    assert.deepStrictEqual(A.quickParse('Todo perfecto, adelante!', ['B1', 'B2']).map((x) => x.status), ['aprobada', 'aprobada']);
    assert.deepStrictEqual(A.quickParse('Hola, ¿lo vemos mañana?', codes), []);
    console.log('✔ Lectura rápida de la respuesta del cliente');

    const clean = A.cleanDecisions([{ code: 'a2', status: 'cambios', note: ' Otra foto ' }, { code: 'Z9', status: 'aprobada' }, { code: 'A1', status: 'quizá' }, { code: 'A2', status: 'aprobada' }], codes);
    assert.deepStrictEqual(clean, [{ code: 'A2', status: 'cambios', note: 'Otra foto' }]);
    assert.match(A.replyPrompt([{ code: 'A1', post: post({ title: 'Brunch' }) }], 'A1 ok'), /A1: Brunch[\s\S]*SOLO JSON/);
    console.log('✔ Respuesta leída por Claude: solo se aceptan códigos y estados válidos');

    const now = Date.now();
    const posts = [
      { ...post({ id: 'x1', scheduledAt: now + 3600e3 }), projectId: 'c' },
      { ...post({ id: 'x2' }), projectId: 'c', approval: A.withApproval(post(), 'enviada') },
      { ...post({ id: 'x3', scheduledAt: now + 10 * 864e5 }), projectId: 'c', approval: A.withApproval(post(), 'cambios', 'x') },
    ];
    const st = G.projectStatus(project, posts, [], now);
    assert.strictEqual(st.approval.waiting, 1);
    assert.strictEqual(st.approval.changes, 1);
    assert.strictEqual(st.approval.unapprovedSoon.length, 2);
    assert.strictEqual(st.alerts[0].text, '2 salen en 3 días sin aprobar');
    console.log('✔ Avisos de aprobación en la vista de agencia');
  } finally {
    await server.close();
  }
})().catch((e) => { console.error('✘', e); process.exit(1); });
