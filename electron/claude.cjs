// Puente con el CLI de Claude Code.
// Usa la sesión iniciada en tu plan de Claude (Pro/Max): NO usa la API de pago.
// Por seguridad se eliminan del entorno las claves de API para que nunca se facture por API.
const { spawn, execFile } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

let workDir = null;
let customPath = null;
const running = new Map();

const SYSTEM_PROMPT = [
  'Eres el asistente de MaSSive Upload, una app de escritorio para publicar a la vez en Instagram, TikTok, X, YouTube y LinkedIn.',
  'Responde SIEMPRE en español, de forma práctica y concreta, con formato Markdown ligero (títulos cortos, listas).',
  'Eres experto en SEO social, copywriting, hashtags, horarios de publicación, algoritmos y formatos de cada red.',
  'Cuando te pidan datos actuales (tendencias, cambios de algoritmo, límites recientes) usa la búsqueda web y cita la fuente brevemente.',
  'Cuando propongas textos listos para publicar, ponlos dentro de bloques ``` para que el usuario pueda copiarlos.',
  'No inventes métricas. Si algo no es seguro, dilo.',
  'Si en la conversación descubres un dato o aprendizaje útil y duradero sobre el proyecto del usuario (preferencias, qué funciona, decisiones),',
  'añádelo al final en una línea que empiece exactamente por "MEMORIA: " (máximo 2 líneas así por respuesta; solo si aporta).',
].join(' ');

function init(userDataDir) {
  workDir = path.join(userDataDir, 'claude-workspace');
  fs.mkdirSync(workDir, { recursive: true });
  try {
    const cfg = JSON.parse(fs.readFileSync(path.join(userDataDir, 'claude-path.json'), 'utf8'));
    customPath = cfg.path || null;
  } catch { /* sin ruta personalizada */ }
}

function candidates() {
  const home = os.homedir();
  return [
    customPath,
    process.env.CLAUDE_PATH,
    path.join(home, '.local', 'bin', 'claude.exe'),
    path.join(home, 'AppData', 'Roaming', 'npm', 'claude.cmd'),
    path.join(home, '.claude', 'local', 'claude.exe'),
  ].filter(Boolean);
}

function findClaude() {
  for (const c of candidates()) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

function setPath(p) {
  customPath = p || null;
  try {
    fs.writeFileSync(path.join(path.dirname(workDir), 'claude-path.json'), JSON.stringify({ path: customPath }));
  } catch { /* nada */ }
  return status();
}

function cleanEnv() {
  const env = { ...process.env };
  // Nunca facturar por API: forzamos el uso de la sesión del plan.
  delete env.ANTHROPIC_API_KEY;
  delete env.ANTHROPIC_AUTH_TOKEN;
  delete env.CLAUDECODE;
  delete env.CLAUDE_CODE_ENTRYPOINT;
  return env;
}

function status() {
  const bin = findClaude();
  if (!bin) return Promise.resolve({ ok: false, path: null, error: 'No se encontró Claude Code en este equipo.' });
  return new Promise((resolve) => {
    execFile(bin, ['--version'], { env: cleanEnv(), timeout: 20000, shell: bin.endsWith('.cmd') }, (err, stdout) => {
      if (err) resolve({ ok: false, path: bin, error: String(err.message || err) });
      else resolve({ ok: true, path: bin, version: String(stdout).trim() });
    });
  });
}

/**
 * Lanza una consulta. Emite eventos: {id,type:'delta',text} {id,type:'tool',name,input} {id,type:'done',text,error?}
 */
/** Prompt de sistema (idioma del usuario + contexto del proyecto). Lo usan también las otras IA (ai.cjs). */
function systemFor(req) {
  const lang = typeof req.lang === 'string' ? req.lang.replace(/[^\p{L} ()-]/gu, '').slice(0, 40) : '';
  const base = lang ? SYSTEM_PROMPT.replace('Responde SIEMPRE en español', `Responde SIEMPRE en ${lang} (aunque el mensaje pida español: es el idioma del usuario; los textos listos para publicar, en el idioma del proyecto)`) : SYSTEM_PROMPT;
  return req.context ? `${base}\n\n--- CONTEXTO DEL PROYECTO DEL USUARIO (úsalo para personalizar todo) ---\n${String(req.context).slice(0, 12000)}` : base;
}

/** Imágenes válidas que la IA puede mirar (rutas absolutas de imágenes que existen). */
function imageFiles(req) {
  return (Array.isArray(req.files) ? req.files : [])
    .filter((f) => typeof f === 'string' && path.isAbsolute(f) && /\.(png|jpe?g|webp|gif)$/i.test(f) && fs.existsSync(f))
    .slice(0, 6);
}

function ask(req, emit) {
  const { id, prompt, model = 'sonnet', web = true, effort } = req;
  // Imágenes que Claude puede mirar (capturas de estadísticas). Solo archivos de imagen que existen.
  const files = imageFiles(req);
  // Idioma de la interfaz: explicaciones y análisis en ese idioma; los textos para publicar, en el del proyecto.
  const system = systemFor(req);
  const bin = findClaude();
  if (!bin) {
    emit({ id, type: 'done', text: '', error: 'No se encontró Claude Code. Instálalo o indica la ruta en Ajustes.' });
    return { started: false };
  }
  // El prompt de sistema va en un archivo: evita límites de longitud de la línea de comandos.
  const sysFile = path.join(workDir, `system-${String(id).replace(/[^\w-]/g, '')}.txt`);
  fs.writeFileSync(sysFile, system, 'utf8');

  const args = [
    '-p',
    '--output-format', 'stream-json',
    '--verbose',
    '--include-partial-messages',
    '--no-session-persistence',
    '--strict-mcp-config',
    '--model', model,
    '--system-prompt-file', sysFile,
  ];
  const tools = [...(web ? ['WebSearch', 'WebFetch'] : []), ...(files.length ? ['Read'] : [])];
  args.push('--tools', tools.join(','));
  if (tools.length) args.push('--allowedTools', tools.join(','));
  // Solo las carpetas de esas imágenes, para que pueda leerlas y nada más.
  for (const dir of new Set(files.map((f) => path.dirname(f)))) args.push('--add-dir', dir);
  if (effort) args.push('--effort', effort);

  const child = spawn(bin, args, { cwd: workDir, env: cleanEnv(), windowsHide: true, shell: bin.endsWith('.cmd') });
  running.set(id, child);

  let buffer = '';
  let finalText = '';
  let streamed = '';
  let stderr = '';
  let finished = false;

  const finish = (payload) => {
    if (finished) return;
    finished = true;
    running.delete(id);
    fs.rm(sysFile, () => {});
    emit({ id, type: 'done', ...payload });
  };

  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (chunk) => {
    buffer += chunk;
    let nl;
    while ((nl = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, nl).trim();
      buffer = buffer.slice(nl + 1);
      if (!line) continue;
      let msg;
      try { msg = JSON.parse(line); } catch { continue; }
      handleMessage(msg);
    }
  });

  function handleMessage(msg) {
    if (msg.type === 'stream_event') {
      const ev = msg.event;
      if (ev?.type === 'content_block_delta' && ev.delta?.type === 'text_delta') {
        streamed += ev.delta.text;
        emit({ id, type: 'delta', text: ev.delta.text });
      } else if (ev?.type === 'message_start' && streamed && !streamed.endsWith('\n\n')) {
        // Nuevo turno tras usar herramientas: separa párrafos.
        streamed += '\n\n';
        emit({ id, type: 'delta', text: '\n\n' });
      }
    } else if (msg.type === 'assistant') {
      for (const block of msg.message?.content ?? []) {
        if (block.type === 'tool_use' || block.type === 'server_tool_use') {
          emit({ id, type: 'tool', name: block.name, input: block.input });
        }
      }
    } else if (msg.type === 'result') {
      finalText = typeof msg.result === 'string' ? msg.result : streamed;
      finish({
        text: msg.is_error ? streamed : (streamed || finalText),
        error: msg.is_error ? (friendlyError(finalText) || finalText || 'Error de Claude') : undefined,
      });
    }
  }

  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (d) => { stderr += d; });
  child.on('error', (err) => finish({ text: streamed, error: String(err.message || err) }));
  child.on('close', (code) => {
    if (code !== 0 && !finished) {
      finish({ text: streamed, error: friendlyError(stderr) || `Claude terminó con código ${code}` });
    } else finish({ text: streamed || finalText });
  });

  child.stdin.write(prompt);
  child.stdin.end();
  return { started: true };
}

function friendlyError(stderr) {
  const s = String(stderr || '').trim();
  if (!s) return '';
  if (/log ?in|\/login|auth|credential/i.test(s)) return 'Claude Code no tiene sesión iniciada. Abre una terminal, ejecuta "claude" e inicia sesión con tu cuenta.';
  if (/limit|quota|usage/i.test(s)) return 'Has alcanzado el límite de uso de tu plan por ahora. Prueba más tarde.';
  return s.split('\n').slice(-3).join('\n');
}

function cancel(id) {
  const child = running.get(id);
  if (child) {
    child.kill();
    running.delete(id);
  }
  return true;
}

function cancelAll() {
  for (const id of [...running.keys()]) cancel(id);
}

module.exports = { init, ask, cancel, cancelAll, status, setPath, systemFor, imageFiles, findClaude, cleanEnv, workspace: () => workDir };
