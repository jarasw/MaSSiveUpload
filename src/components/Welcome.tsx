// Bienvenida de la primera vez: idioma, IA y primer proyecto, en cuatro pasos cortos. Se puede saltar.
import { useState } from 'react';
import { ArrowLeft, ArrowRight, CalendarClock, Check, ImagePlus, Loader2, Megaphone, PenSquare, Radar, Sparkles, Users } from 'lucide-react';
import { useApp, PROJECT_COLORS } from '../lib/state';
import { PLATFORMS, PLATFORM_ORDER } from '../data/platforms';
import { PlatformIcon } from './PlatformIcon';
import { AiPanel } from './AiPanel';
import { fileToMedia } from '../lib/media';
import { askClaude } from '../lib/claude';
import { applyBrandFill, brandFillPrompt } from '../lib/brand';
import { useAiConfig } from '../lib/ai';
import { BUILT_IN, langOf } from '../i18n';
import type { MediaItem, Project } from '../lib/types';

const TONES = ['Cercano', 'Profesional', 'Divertido', 'Inspirador', 'Directo', 'Técnico'];
const CONTENT_LANGS = ['Español (España)', 'Español (Latinoamérica)', 'English', 'Català', 'Português', 'Français'];
const STEPS = ['Bienvenida', 'Inteligencia artificial', 'Tu proyecto', 'Listo'];

export function Welcome() {
  const { settings, setSettings, project, updateProject, finishOnboarding, setView, startNewPost } = useApp();
  const ai = useAiConfig();
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [color, setColor] = useState(PROJECT_COLORS[0]);
  const [logo, setLogo] = useState<MediaItem | null>(null);
  const [niche, setNiche] = useState('');
  const [audience, setAudience] = useState('');
  const [tone, setTone] = useState('');
  const [language, setLanguage] = useState(settings.language === 'en' ? 'English' : 'Español (España)');
  const [fill, setFill] = useState<'idle' | 'running' | 'done' | 'error'>('idle');

  const saveProject = () => {
    updateProject(project.id, (p): Project => ({
      ...p, name: name.trim() || p.name, color, niche: niche.trim(), audience: audience.trim(), tone, language,
      profile: { ...p.profile, name: name.trim() || p.profile.name, avatar: logo ?? p.profile.avatar },
    }));
    setStep(3);
  };

  const autofill = () => {
    setFill('running');
    const draft: Project = { ...project, name: name.trim() || project.name, niche, audience, tone, language };
    askClaude(brandFillPrompt(draft), { model: 'sonnet', web: false, noContext: true }).promise
      .then((txt) => { updateProject(project.id, (p) => applyBrandFill(p, txt)); setFill('done'); })
      .catch(() => setFill('error'));
  };

  const go = (fn: () => void) => { finishOnboarding(); fn(); };

  return (
    <div className="welcome" role="dialog" aria-modal="true" aria-label="Bienvenida">
      <div className="welcome-card">
        <div className="welcome-progress" aria-hidden>
          {STEPS.map((s, i) => <span key={s} className={i <= step ? 'on' : ''} />)}
        </div>

        {step === 0 && (
          <div className="welcome-step">
            <div className="welcome-logo">M</div>
            <h1>Te damos la bienvenida a <span translate="no">MaSSive Upload</span></h1>
            <p className="muted">Publica en todas tus redes desde un sitio, planifica con IA y mide lo que funciona. Gratis y en tu equipo.</p>
            <ul className="welcome-feats">
              <li><Megaphone size={18} /> <span><b>Una publicación, todas las redes</b><br /><span className="muted small">Instagram, TikTok, X, YouTube, LinkedIn y más, con el texto adaptado a cada una.</span></span></li>
              <li><CalendarClock size={18} /> <span><b>Calendario y publicación automática</b><br /><span className="muted small">Programa, recicla tu mejor contenido y recibe avisos a la hora justa.</span></span></li>
              <li><Radar size={18} /> <span><b>Resultados, competencia y menciones</b><br /><span className="muted small">Qué funciona, quién habla de ti y cómo vas frente a la competencia.</span></span></li>
            </ul>
            <div className="row gap wrap welcome-prefs">
              <div className="field">
                <label>Idioma</label>
                <select value={settings.language ?? 'es'} onChange={(e) => setSettings({ ...settings, language: e.target.value })}>
                  {BUILT_IN.map((c) => <option key={c} value={c}>{langOf(c).name}</option>)}
                </select>
              </div>
              <div className="field">
                <label>Apariencia</label>
                <div className="seg">
                  {(['dark', 'light', 'system'] as const).map((t) => (
                    <button key={t} className={settings.theme === t ? 'on' : ''} onClick={() => setSettings({ ...settings, theme: t })}>{t === 'dark' ? 'Oscuro' : t === 'light' ? 'Claro' : 'Sistema'}</button>
                  ))}
                </div>
              </div>
            </div>
            <p className="muted small">Más idiomas (francés, alemán, italiano, portugués, catalán…) en Ajustes.</p>
          </div>
        )}

        {step === 1 && (
          <div className="welcome-step">
            <h2><Sparkles size={20} /> ¿Qué IA quieres usar?</h2>
            <p className="muted">Escribe textos, propone ideas, analiza resultados y resume menciones. Elige la que tengas: todas son gratis o usan un plan que ya pagas. Puedes cambiarla cuando quieras en Ajustes.</p>
            <AiPanel compact />
          </div>
        )}

        {step === 2 && (
          <div className="welcome-step">
            <h2>Crea tu primer proyecto</h2>
            <p className="muted">Un proyecto es una marca, cliente o cuenta: sus redes, sesiones, publicaciones y resultados van por separado.</p>
            <div className="welcome-ident">
              <label className="welcome-logo-pick" style={{ background: logo ? undefined : color }} title="Logo (opcional)">
                {logo ? <img src={logo.url} alt="" /> : name.trim() ? name.trim()[0].toUpperCase() : <ImagePlus size={22} />}
                <input type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setLogo(await fileToMedia(f)); }} />
              </label>
              <div className="grow welcome-ident-fields">
                <div className="field">
                  <label>Nombre</label>
                  <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej.: Café Lumen, Estudio Norte, tu nombre…" maxLength={60} />
                </div>
                <div className="row gap-xs wrap" role="radiogroup" aria-label="Color">
                  {PROJECT_COLORS.map((c) => (
                    <button key={c} role="radio" aria-checked={c === color} aria-label={c} className={'color-dot' + (c === color ? ' on' : '')} style={{ background: c }} onClick={() => setColor(c)} />
                  ))}
                </div>
              </div>
            </div>
            <div className="field">
              <label>¿De qué va? <span className="muted">(cuanto más concreto, mejores ideas)</span></label>
              <textarea rows={2} value={niche} onChange={(e) => setNiche(e.target.value)} placeholder="Ej.: cafetería de especialidad en Valencia con tostado propio y talleres de barismo" />
            </div>
            <div className="field">
              <label>¿A quién te diriges? <span className="muted">(opcional)</span></label>
              <input value={audience} onChange={(e) => setAudience(e.target.value)} placeholder="Ej.: amantes del café de 25 a 40 años, teletrabajadores del barrio" />
            </div>
            <div className="row gap wrap">
              <div className="field grow">
                <label>Tono</label>
                <div className="chips">
                  {TONES.map((t) => <button key={t} className={'chip' + (tone === t ? ' on' : '')} onClick={() => setTone(tone === t ? '' : t)}>{t}</button>)}
                </div>
              </div>
              <div className="field">
                <label>Idioma de las publicaciones</label>
                <select value={language} onChange={(e) => setLanguage(e.target.value)}>
                  {CONTENT_LANGS.map((l) => <option key={l}>{l}</option>)}
                </select>
              </div>
            </div>
            <div className="field">
              <label>Redes en las que publicas</label>
              <div className="chips">
                {PLATFORM_ORDER.map((pid) => {
                  const on = settings.defaultPlatforms.includes(pid);
                  return (
                    <button key={pid} className={'chip' + (on ? ' on' : '')} style={{ ['--pc' as string]: PLATFORMS[pid].color }}
                      onClick={() => setSettings({ ...settings, defaultPlatforms: on ? settings.defaultPlatforms.filter((x) => x !== pid) : PLATFORM_ORDER.filter((x) => x === pid || settings.defaultPlatforms.includes(x)) })}>
                      <PlatformIcon id={pid} size={16} /> {PLATFORMS[pid].name}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="welcome-step">
            <div className="welcome-done"><Check size={28} /></div>
            <h2>¡Todo listo, {project.name}!</h2>
            <p className="muted">Siguientes pasos recomendados:</p>
            {project.niche && (
              <div className="welcome-fill">
                <Sparkles size={18} />
                <span className="grow">
                  <b>Completar la estrategia con Claude</b><br />
                  <span className="muted small">Público, objetivos, palabras clave, hashtags y pilares de contenido a partir de lo que has contado.</span>
                </span>
                {fill === 'done' ? <span className="ok row gap-xs"><Check size={16} /> Hecho</span>
                  : <button className="btn sm primary" disabled={fill === 'running'} onClick={autofill}>{fill === 'running' ? <><Loader2 size={14} className="spin" /> Pensando…</> : fill === 'error' ? 'Reintentar' : 'Completar'}</button>}
              </div>
            )}
            {fill === 'error' && <p className="error small">No se pudo usar la IA ({ai?.label ?? 'Claude'}). Revisa su configuración en Ajustes; puedes hacerlo luego en Proyecto → Marca.</p>}
            <div className="welcome-next">
              <button className="welcome-action" onClick={() => go(() => setView('networks'))}>
                <Users size={20} /><b>Conectar mis redes</b><span className="muted small">Inicia sesión en cada red una vez; queda guardado en este proyecto.</span>
              </button>
              <button className="welcome-action" onClick={() => go(() => startNewPost())}>
                <PenSquare size={20} /><b>Crear mi primera publicación</b><span className="muted small">Escribe una vez y adáptala a cada red con ayuda de la IA.</span>
              </button>
              <button className="welcome-action" onClick={() => go(() => setView('planner'))}>
                <CalendarClock size={20} /><b>Planificar el mes</b><span className="muted small">Un calendario de ideas para tu proyecto en un minuto.</span>
              </button>
            </div>
          </div>
        )}

        <footer className="welcome-foot">
          {step > 0 && step < 3 ? <button className="btn ghost" onClick={() => setStep(step - 1)}><ArrowLeft size={15} /> Atrás</button> : <span />}
          <span className="grow" />
          {step < 2 && <button className="btn ghost" onClick={finishOnboarding}>Saltar</button>}
          {step === 0 && <button className="btn primary" onClick={() => setStep(1)}>Empezar <ArrowRight size={15} /></button>}
          {step === 1 && <button className="btn primary" onClick={() => setStep(2)}>Siguiente <ArrowRight size={15} /></button>}
          {step === 2 && <button className="btn primary" disabled={!name.trim()} onClick={saveProject}>Crear proyecto <ArrowRight size={15} /></button>}
          {step === 3 && <button className="btn primary" onClick={() => go(() => setView('home'))}>Ir al inicio</button>}
        </footer>
      </div>
    </div>
  );
}
