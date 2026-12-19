import { useEffect, useRef, useState } from 'react';
import { ArchiveRestore, Languages, Loader2, Radar, SlidersHorizontal, Sparkles, Square, Users, Wrench } from 'lucide-react';
import { askClaude } from '../lib/claude';
import { BUILT_IN, coverage, LANGUAGES, langOf, savedDict, translateCatalog } from '../i18n';
import { useApp } from '../lib/state';
import { api } from '../lib/api';
import { AiPanel } from '../components/AiPanel';
import { AppearanceCard } from '../components/AppearanceCard';
import { UpdatesCard } from '../components/Updates';
import { TIERS, tierLabel, useAiConfig } from '../lib/ai';
import { PLATFORMS, PLATFORM_ORDER } from '../data/platforms';
import { PlatformIcon } from '../components/PlatformIcon';
import { AccountsPanel } from '../components/AccountsPanel';
import { BackupPanel } from '../components/BackupPanel';
import { TrashPanel } from '../components/TrashPanel';

type Tab = 'general' | 'data' | 'advanced';
const TABS: { id: Tab; label: string; icon: typeof Wrench }[] = [
  { id: 'general', label: 'General', icon: SlidersHorizontal },
  { id: 'data', label: 'Copias y papelera', icon: ArchiveRestore },
  { id: 'advanced', label: 'Avanzado', icon: Wrench },
];
/** Pestaña con la que se abre Ajustes (p. ej. «Ver copias» abre Copias y papelera). */
export const SETTINGS_TAB_KEY = 'msu-ui:settingsTab';

export function SettingsView() {
  const { settings, setSettings, setView, project } = useApp();
  const [tab, setTabState] = useState<Tab>(() => (sessionStorage.getItem(SETTINGS_TAB_KEY) as Tab) || 'general');
  const setTab = (t: Tab) => { sessionStorage.setItem(SETTINGS_TAB_KEY, t); setTabState(t); };
  const ai = useAiConfig();

  return (
    <div className="page settings">
      <header className="page-head"><div><h1>Ajustes</h1></div></header>
      <div className="view-tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}><t.icon size={15} /> {t.label}</button>
        ))}
      </div>
      {tab === 'general' && (<>
      <LanguageCard />

      <section className="card">
        <h2 className="card-title"><Sparkles size={15} /> Inteligencia artificial</h2>
        <p className="muted small">Elige qué IA escribe textos, ideas, análisis y resúmenes en toda la app. Todas son gratis o usan un plan que ya tienes; nunca se usa una API de pago sin que tú pongas la clave.</p>
        <AiPanel />
        <div className="row gap wrap ai-defaults">
          <div className="field grow">
            <label>Nivel por defecto del asistente</label>
            <select value={settings.claudeModel} onChange={(e) => setSettings({ ...settings, claudeModel: e.target.value as typeof settings.claudeModel })}>
              {TIERS.map((t) => <option key={t.id} value={t.id}>{tierLabel(t.id, ai?.provider)} — {t.hint}</option>)}
            </select>
          </div>
          <label className="check grow"><input type="checkbox" checked={settings.claudeWeb} onChange={(e) => setSettings({ ...settings, claudeWeb: e.target.checked })} /> Permitir búsqueda web (si la IA puede)</label>
        </div>
      </section>

      <section className="card">
        <h2 className="card-title">Redes por defecto en cada publicación nueva</h2>
        <div className="chips">
          {PLATFORM_ORDER.map((pid) => {
            const on = settings.defaultPlatforms.includes(pid);
            return (
              <button key={pid} className={'chip' + (on ? ' on' : '')} style={{ ['--pc' as string]: PLATFORMS[pid].color }}
                onClick={() => setSettings({ ...settings, defaultPlatforms: on ? settings.defaultPlatforms.filter((x) => x !== pid) : PLATFORM_ORDER.filter((x) => x === pid || settings.defaultPlatforms.includes(x)) })}>
                <PlatformIcon id={pid} size={18} /> {PLATFORMS[pid].name}
              </button>
            );
          })}
        </div>
      </section>

      <AppearanceCard />

      <section className="card">
        <h2 className="card-title">Avisos y segundo plano</h2>
        <label className="check">
          <input type="checkbox" checked={settings.runInBackground} onChange={(e) => setSettings({ ...settings, runInBackground: e.target.checked })} />
          Al cerrar la ventana, seguir en la bandeja para avisarte (y publicar en las cuentas API) a la hora programada
        </label>
        <AutoStart />
      </section>

      <section className="card">
        <h2 className="card-title"><Radar size={15} /> Escucha social (Análisis → Menciones)</h2>
        <div className="row gap wrap">
          <div className="field">
            <label>Buscar menciones solas</label>
            <select value={settings.listenEvery ?? 0} onChange={(e) => setSettings({ ...settings, listenEvery: Number(e.target.value) })}>
              <option value={0}>Solo cuando pulse «Buscar ahora»</option>
              <option value={3}>Cada 3 horas</option>
              <option value={6}>Cada 6 horas</option>
              <option value={12}>Cada 12 horas</option>
              <option value={24}>Una vez al día</option>
            </select>
          </div>
        </div>
        <label className="check"><input type="checkbox" checked={settings.listenSentiment !== false} onChange={(e) => setSettings({ ...settings, listenSentiment: e.target.checked })} /> Clasificar el sentimiento de las menciones nuevas con Claude (modelo rápido, gasta muy poco). Si no, se estima sin IA.</label>
        <label className="check"><input type="checkbox" checked={settings.listenAlerts !== false} onChange={(e) => setSettings({ ...settings, listenAlerts: e.target.checked })} /> Avisarme de picos de menciones y de menciones negativas con impacto</label>
      </section>

      <p className="muted small center">
        <Users size={13} /> Las sesiones de cada red (cuentas con las que subes) están en{' '}
        <button className="link-btn inline" onClick={() => setView('networks')}>Proyecto → Redes y cuentas de {project.name}</button>.
      </p>
      <UpdatesCard />
      <AppVersion />
      </>)}

      {tab === 'data' && (<>
        <BackupPanel />
        <TrashPanel />
      </>)}

      {tab === 'advanced' && (
      <section className="card advanced">
        <h2 className="card-title">Publicación 100 % automática por API (opcional)</h2>
        <p className="muted small">
          Todas las redes se pueden publicar con la sesión del proyecto. Además, YouTube y LinkedIn tienen API gratuita para publicarse solos sin abrir nada: requiere crear una app de desarrollador
          gratuita en cada red. Las claves se guardan cifradas en este equipo (Windows DPAPI) y solo se envían a la propia red.
          La cuenta conectada es de cada proyecto: aquí conectas la del proyecto activo.
        </p>
        <AccountsPanel />
      </section>
      )}
    </div>
  );
}

function AutoStart() {
  const [auto, setAuto] = useState(false);
  useEffect(() => { api.sys.getAutoStart().then(setAuto); }, []);
  if (!api.isDesktop) return null;
  return <label className="check"><input type="checkbox" checked={auto} onChange={async (e) => setAuto(await api.sys.setAutoStart(e.target.checked))} /> Iniciar con Windows (en la bandeja) para no perder publicaciones programadas</label>;
}

/** Idioma de la interfaz: español e inglés incluidos; el resto lo traduce Claude una vez y se guarda en este equipo. */
function LanguageCard() {
  const { settings, setSettings, notify } = useApp();
  const current = langOf(settings.language);
  const [pick, setPick] = useState(current.code);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState('');
  const signal = useRef({ cancelled: false });
  const lang = langOf(pick);
  const ready = BUILT_IN.includes(lang.code) ? 1 : coverage(savedDict(lang.code));
  useEffect(() => setPick(current.code), [current.code]);

  const choose = (code: string) => {
    setPick(code);
    setError('');
    if (BUILT_IN.includes(code) || coverage(savedDict(code)) > 0.9) setSettings({ ...settings, language: code });
  };
  const translateNow = async () => {
    setError('');
    signal.current = { cancelled: false };
    setProgress({ done: 0, total: 1 });
    try {
      const cov = await translateCatalog(lang.code, (p) => askClaude(p, { model: 'haiku', web: false, noContext: true }).promise, (done, total) => setProgress({ done, total }), signal.current);
      if (cov > 0.9) { setSettings({ ...settings, language: lang.code }); notify(`Interfaz en ${lang.name}`); }
      else if (!signal.current.cancelled) setError(`Se ha traducido el ${Math.round(cov * 100)} %. Pulsa de nuevo para completar lo que falta.`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setProgress(null);
    }
  };

  return (
    <section className="card">
      <h2 className="card-title"><Languages size={15} /> Idioma</h2>
      <div className="row gap wrap">
        <div className="field">
          <label>Idioma de la interfaz</label>
          <select value={pick} onChange={(e) => choose(e.target.value)} translate="no">
            {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
          </select>
        </div>
        {!BUILT_IN.includes(lang.code) && ready < 1 && (
          <div className="field grow">
            <label>&nbsp;</label>
            {progress ? (
              <div className="row gap">
                <Loader2 size={15} className="spin" /> <span className="small">Traduciendo con Claude… {progress.done}/{progress.total}</span>
                <button className="btn sm" onClick={() => { signal.current.cancelled = true; }}><Square size={13} /> Detener</button>
              </div>
            ) : (
              <div className="row gap wrap">
                <button className="btn sm primary" disabled={!api.isDesktop} onClick={translateNow}><Languages size={14} /> {ready > 0 ? `Completar la traducción (${Math.round(ready * 100)} %)` : `Traducir a ${lang.name} con Claude`}</button>
                <span className="muted small">Una sola vez (unos minutos, con el modelo rápido); se guarda en este equipo.</span>
              </div>
            )}
          </div>
        )}
      </div>
      {error && <p className="hint error">{error}</p>}
      <p className="muted small">Cambia los menús, botones y avisos, el formato de fechas y cifras, y el idioma en que te responde Claude. Tu contenido (publicaciones, ideas, menciones) no se traduce; el idioma de cada proyecto está en Proyecto → Marca.</p>
    </section>
  );
}

function AppVersion() {
  const [v, setV] = useState<{ version: string; packaged: boolean } | null>(null);
  useEffect(() => { api.sys.version?.().then(setV).catch(() => {}); }, []);
  if (!v) return null;
  const beta = /beta/i.test(v.version);
  return (
    <p className="muted small center" translate="no">
      MaSSive Upload {v.version.replace(/-beta\.?/i, ' beta ')}{beta && <span className="beta-tag">BETA</span>}{!v.packaged && ' · desarrollo'}
    </p>
  );
}
