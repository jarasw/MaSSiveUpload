// Elegir y configurar la IA de la app: Claude, ChatGPT, Gemini o una IA local. Se usa en Ajustes y en la bienvenida.
import { useEffect, useState } from 'react';
import { CheckCircle2, CircleAlert, Copy, KeyRound, Loader2, LogIn, PlugZap, RefreshCw, Server } from 'lucide-react';
import { api, type AiDetect, type AiProvider, type ClaudeStatus } from '../lib/api';
import { loc } from '../i18n';
import { aiConfig, LOCAL_PRESETS, PROVIDERS, providerInfo, updateAi, useAiConfig } from '../lib/ai';
import { BrandIcon, type BrandId } from './BrandIcon';

/** Logotipo oficial de la IA (la local muestra el de Ollama, LM Studio, OpenRouter o Groq según lo elegido). */
export function AiLogo({ id, size = 30, preset }: { id: AiProvider; size?: number; preset?: string }) {
  const local = preset ?? aiConfig()?.local.preset;
  const brand: BrandId | null = id === 'claude' ? 'claude' : id === 'chatgpt' ? 'openai' : id === 'gemini' ? 'gemini'
    : local === 'ollama' || local === 'lmstudio' || local === 'openrouter' || local === 'groq' ? local : null;
  return (
    <span className="ai-logo" style={{ width: size, height: size }} aria-hidden>
      {brand ? <BrandIcon id={brand} size={Math.round(size * (brand === 'claude' || brand === 'gemini' ? 0.78 : 1))} /> : <Server size={size * 0.55} />}
    </span>
  );
}

function Cmd({ text }: { text: string }) {
  const [ok, setOk] = useState(false);
  return (
    <div className="cmd-line">
      <code>{text}</code>
      <button className="icon-btn" title="Copiar" onClick={() => { navigator.clipboard.writeText(text); setOk(true); setTimeout(() => setOk(false), 1500); }}>
        {ok ? <CheckCircle2 size={14} /> : <Copy size={14} />}
      </button>
    </div>
  );
}

const ready = (id: AiProvider, d: AiDetect | null) => !d ? false : id === 'claude' ? d.claude : id === 'chatgpt' ? d.chatgpt : id === 'gemini' ? d.gemini : d.ollama || d.lmstudio;

export function AiPanel({ compact = false }: { compact?: boolean }) {
  const cfg = useAiConfig();
  const [detect, setDetect] = useState<AiDetect | null>(null);
  const [sel, setSel] = useState<AiProvider>(cfg?.provider ?? 'claude');
  const [status, setStatus] = useState<ClaudeStatus | null>(null);
  const [test, setTest] = useState<{ ok: boolean; text?: string; error?: string; ms?: number } | 'running' | null>(null);
  const [models, setModels] = useState<string[]>([]);
  const [key, setKey] = useState('');
  const [claudePath, setClaudePath] = useState('');
  const [codexPath, setCodexPath] = useState('');

  useEffect(() => { api.ai?.detect().then(setDetect); }, []);
  useEffect(() => { if (cfg && !detect) setSel(cfg.provider); }, [cfg?.provider]);
  const refresh = () => {
    if (!api.ai) return;
    setStatus(null); setTest(null); setKey('');
    api.ai.statusOf(sel).then((s) => { setStatus(s); if (sel === 'claude') setClaudePath(s.path ?? ''); if (sel === 'chatgpt') setCodexPath(cfg?.chatgpt.path || s.path || ''); });
    if (sel === 'gemini' || sel === 'local') api.ai.models(sel).then(setModels); else setModels([]);
  };
  useEffect(refresh, [sel, cfg?.local.baseUrl, cfg?.gemini.hasKey, cfg?.local.hasKey]);

  if (!api.ai) return <p className="muted small">La IA solo funciona en la app de escritorio.</p>;
  if (!cfg) return <p className="muted small"><Loader2 size={14} className="spin" /> Cargando…</p>;

  const info = providerInfo(sel);
  const active = cfg.provider === sel;
  const preset = LOCAL_PRESETS.find((p) => p.id === cfg.local.preset) ?? LOCAL_PRESETS[0];
  const runTest = () => { setTest('running'); api.ai!.test(sel).then(setTest); };
  const use = async () => { await updateAi({ provider: sel }); api.ai!.detect().then(setDetect); };

  return (
    <div className={'ai-panel' + (compact ? ' compact' : '')}>
      <div className="ai-grid" role="radiogroup" aria-label="Inteligencia artificial">
        {PROVIDERS.map((p) => (
          <button key={p.id} role="radio" aria-checked={sel === p.id} className={'ai-tile' + (sel === p.id ? ' sel' : '') + (cfg.provider === p.id ? ' active' : '')} onClick={() => setSel(p.id)}>
            <AiLogo id={p.id} />
            <span className="ai-tile-body">
              <b data-keep-brand>{p.name}</b>
              <span className="muted small">{p.cost}</span>
            </span>
            {cfg.provider === p.id ? <span className="ai-badge on">En uso</span> : ready(p.id, detect) ? <span className="ai-badge">Disponible</span> : null}
          </button>
        ))}
      </div>

      <div className="ai-detail">
        <p className="muted small" data-keep-brand>{info.tagline}{!info.web && ' No busca en la web.'}</p>

        {sel === 'claude' && (<>
          <div className="field">
            <label data-keep-brand>Ruta de Claude Code (claude.exe)</label>
            <div className="row gap">
              <input className="grow" value={claudePath} onChange={(e) => setClaudePath(e.target.value)} placeholder="C:\Users\…\.local\bin\claude.exe" />
              <button className="btn sm" onClick={() => api.claude.setPath(claudePath || null).then(() => refresh())}>Guardar</button>
            </div>
          </div>
          {status && !status.ok && !status.path && (
            <div className="note" data-keep-brand>
              <b>Instalar Claude Code:</b> abre PowerShell, pega esto y pulsa Enter. Después pulsa «Iniciar sesión» y entra con tu cuenta de Claude (la suscripción, no la consola de API).
              <Cmd text="irm https://claude.ai/install.ps1 | iex" />
            </div>
          )}
        </>)}

        {sel === 'chatgpt' && (<>
          {status && !status.path && (
            <div className="note">
              <b>Instalar Codex (gratis):</b> necesitas Node.js (nodejs.org, versión LTS). Después, en PowerShell:
              <Cmd text="npm install -g @openai/codex" />
              Luego pulsa «Comprobar» y «Iniciar sesión»: se abre el navegador para entrar con tu cuenta de ChatGPT. La app nunca ve tu contraseña.
            </div>
          )}
          <div className="row gap wrap">
            <div className="field grow">
              <label>Modelo (opcional)</label>
              <input defaultValue={cfg.chatgpt.model} placeholder="Automático (el de tu plan)" onBlur={(e) => e.target.value.trim() !== cfg.chatgpt.model && updateAi({ codexModel: e.target.value })} />
            </div>
            <div className="field grow">
              <label>Ruta de Codex (opcional)</label>
              <input value={codexPath} onChange={(e) => setCodexPath(e.target.value)} onBlur={() => codexPath !== (cfg.chatgpt.path || status?.path || '') && updateAi({ codexPath }).then(refresh)} placeholder="Se busca sola" />
            </div>
          </div>
        </>)}

        {sel === 'gemini' && (<>
          <div className="field">
            <label><KeyRound size={13} /> Clave de Gemini {cfg.gemini.hasKey && <span className="ok small">· guardada (cifrada en este equipo)</span>}</label>
            <div className="row gap wrap">
              <input className="grow" type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} placeholder={cfg.gemini.hasKey ? '•••••••• (pega otra para cambiarla)' : 'Pega aquí tu clave (empieza por AIza…)'} />
              <button className="btn sm primary" disabled={!key.trim()} onClick={() => updateAi({ geminiKey: key })}>Guardar</button>
              {cfg.gemini.hasKey && <button className="btn sm ghost" onClick={() => updateAi({ geminiKey: '' })}>Quitar</button>}
              <button className="btn sm" onClick={() => api.sys.openExternal('https://aistudio.google.com/apikey')}><BrandIcon id="google" size={14} /> Crear clave gratis</button>
            </div>
          </div>
          <div className="field">
            <label>Modelo</label>
            <select value={cfg.gemini.model} onChange={(e) => updateAi({ geminiModel: e.target.value })}>
              <option value="">Automático: Flash Lite, Flash o Pro según la tarea (recomendado)</option>
              {models.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
          <p className="muted small">
            Con el nivel gratuito, Google puede usar lo que envías para mejorar sus productos: no lo uses con datos confidenciales de clientes.
            Si se acaba el límite del día, la app pasa sola a un modelo más ligero.
          </p>
        </>)}

        {sel === 'local' && (<>
          <div className="field">
            <label id="ai-server-label">Servidor</label>
            <div className="chips" role="radiogroup" aria-labelledby="ai-server-label">
              {LOCAL_PRESETS.map((p) => (
                <button key={p.id} type="button" role="radio" aria-checked={preset.id === p.id} className={'chip' + (preset.id === p.id ? ' on' : '')}
                  onClick={() => updateAi({ localPreset: p.id, localBase: p.url || cfg.local.baseUrl, localModel: '' })}>
                  <AiLogo id="local" preset={p.id} size={20} /> {p.name}
                </button>
              ))}
            </div>
          </div>
          <div className="row gap wrap">
            <div className="field grow">
              <label>Dirección</label>
              <input key={cfg.local.baseUrl} defaultValue={cfg.local.baseUrl} disabled={preset.id !== 'custom'} onBlur={(e) => e.target.value !== cfg.local.baseUrl && updateAi({ localBase: e.target.value })} />
            </div>
          </div>
          {(preset.key || cfg.local.hasKey) && (
            <div className="field">
              <label><KeyRound size={13} /> Clave {cfg.local.hasKey && <span className="ok small">· guardada</span>}</label>
              <div className="row gap">
                <input className="grow" type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} placeholder={cfg.local.hasKey ? '••••••••' : 'Pega la clave'} />
                <button className="btn sm primary" disabled={!key.trim()} onClick={() => updateAi({ localKey: key })}>Guardar</button>
                {cfg.local.hasKey && <button className="btn sm ghost" onClick={() => updateAi({ localKey: '' })}>Quitar</button>}
              </div>
            </div>
          )}
          <div className="field">
            <label>Modelo</label>
            <select value={cfg.local.model} onChange={(e) => updateAi({ localModel: e.target.value })}>
              <option value="">{models.length ? `Automático (${models[0]})` : 'Sin modelos: abre el servidor y pulsa Comprobar'}</option>
              {models.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
          <p className="muted small">{preset.hint} Los modelos pequeños escriben peor que Claude o ChatGPT: para textos importantes, revisa el resultado.</p>
        </>)}

        <div className="status-row">
          {!status ? <span className="muted"><Loader2 size={14} className="spin" /> Comprobando…</span> : status.ok ? (
            <span className="ok row gap-xs"><CheckCircle2 size={16} /> Lista{status.version ? `: ${status.version}` : ''}</span>
          ) : (
            <span className="error row gap-xs"><CircleAlert size={16} /> {status.error}</span>
          )}
          <span className="grow" />
          <button className="btn sm ghost" onClick={refresh}><RefreshCw size={14} /> Comprobar</button>
          {(sel === 'claude' || sel === 'chatgpt') && status?.path && <button className="btn sm" onClick={() => api.ai!.login(sel)}><LogIn size={14} /> Iniciar sesión</button>}
          <button className="btn sm" disabled={test === 'running'} onClick={runTest}>{test === 'running' ? <Loader2 size={14} className="spin" /> : <PlugZap size={14} />} Probar</button>
          {!active && <button className="btn sm primary" onClick={use}>Usar <span data-keep-brand>{info.name}</span></button>}
        </div>
        {test && test !== 'running' && (
          test.ok
            ? <p className="ok small">Responde bien ({((test.ms ?? 0) / 1000).toLocaleString(loc(), { maximumFractionDigits: 1 })} s): «{test.text}»</p>
            : <p className="error small">{test.error}</p>
        )}
      </div>
    </div>
  );
}
