import { lazy, Suspense, useEffect, useState } from 'react';
import { RotateCcw, ShieldCheck, X } from 'lucide-react';
import { api, type BackupStatus } from './lib/api';
import { Sidebar } from './components/Sidebar';
import { ALL_VIEWS, SHORTCUTS } from './lib/nav';
import { CommandPalette } from './components/CommandPalette';
import { QueueDialog } from './components/QueueDialog';
import { useApp } from './lib/state';
import { useAutoPublisher } from './lib/scheduler';
import { useListeningScheduler } from './lib/listenRunner';
import { useAutolists } from './lib/autolistRunner';
import { startA11y } from './lib/a11y';
import { UpdateToast } from './components/Updates';
// El editor y la bienvenida se cargan al abrirlos: la app arranca antes.
const Composer = lazy(() => import('./views/Composer').then((m) => ({ default: m.Composer })));
const Welcome = lazy(() => import('./components/Welcome').then((m) => ({ default: m.Welcome })));
import { loadAi } from './lib/ai';
import { loc } from './i18n';

// Las pantallas secundarias se cargan bajo demanda: la app arranca más rápido.
const CalendarView = lazy(() => import('./views/Calendar').then((m) => ({ default: m.CalendarView })));
const ResultsView = lazy(() => import('./views/Results').then((m) => ({ default: m.ResultsView })));
const PostsView = lazy(() => import('./views/Posts').then((m) => ({ default: m.PostsView })));
const FormatsView = lazy(() => import('./views/Formats').then((m) => ({ default: m.FormatsView })));
const ProjectView = lazy(() => import('./views/ProjectView').then((m) => ({ default: m.ProjectView })));
const PlannerView = lazy(() => import('./views/Planner').then((m) => ({ default: m.PlannerView })));
const IdeasView = lazy(() => import('./views/Ideas').then((m) => ({ default: m.IdeasView })));
const HomeView = lazy(() => import('./views/Home').then((m) => ({ default: m.HomeView })));
const AssistantView = lazy(() => import('./views/Assistant').then((m) => ({ default: m.AssistantView })));
const AgencyView = lazy(() => import('./views/Agency').then((m) => ({ default: m.AgencyView })));
const RivalsView = lazy(() => import('./views/Rivals').then((m) => ({ default: m.RivalsView })));
const ListeningView = lazy(() => import('./views/Listening').then((m) => ({ default: m.ListeningView })));
const InboxView = lazy(() => import('./views/Inbox').then((m) => ({ default: m.InboxView })));
const SettingsView = lazy(() => import('./views/SettingsView').then((m) => ({ default: m.SettingsView })));


export function App() {
  const { ready, view, setView, undo, restoreTrash, dismissUndo, projects, notice, notify, uiLang, onboarding } = useApp();
  const multi = projects.length > 1;
  const [palette, setPalette] = useState(false);
  const [recovery, setRecovery] = useState<BackupStatus['recovery']>(null);
  useEffect(() => { api.backups.status().then((s) => setRecovery(s.recovery)); loadAi(); startA11y(); }, []);
  // El aviso de "Deshacer" desaparece solo a los 8 segundos.
  useEffect(() => {
    if (!undo) return;
    const t = window.setTimeout(dismissUndo, 8000);
    return () => clearTimeout(t);
  }, [undo, dismissUndo]);
  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => notify(null), 5000);
    return () => clearTimeout(t);
  }, [notice, notify]);
  const [collapsed, setCollapsed] = useState(() => window.innerWidth < 1100);
  // Publica sola a su hora en las redes conectadas y avisa del resto.
  const due = useAutoPublisher();
  useListeningScheduler();
  useAutolists();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.ctrlKey) return;
      if (e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette((v) => !v); return; }
      if (e.key === '0') { e.preventDefault(); setView('agency'); return; }
      const idx = Number(e.key) - 1;
      if (idx >= 0 && idx < SHORTCUTS.length) {
        e.preventDefault();
        setView(SHORTCUTS[idx]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setView]);

  if (!ready) return <div className="boot">MaSSive Upload</div>;

  return (
    <div className={'app' + (collapsed ? ' collapsed' : '')}>
      <Sidebar collapsed={collapsed} onToggle={() => setCollapsed((c) => !c)} onSearch={() => setPalette(true)} due={due} />
      <a className="skip-link" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>Saltar al contenido</a>
      <main className="main" id="main" tabIndex={-1} key={uiLang}>
        <Suspense fallback={<div className="loading" role="status">Cargando…</div>}>
        {view === 'composer' ? (
          <Composer />
        ) : (
          <>
            {view === 'calendar' && <CalendarView />}
            {view === 'posts' && <PostsView />}
            {view === 'results' && <ResultsView />}
            {view === 'formats' && <FormatsView />}
            {view === 'home' && <HomeView />}
            {view === 'planner' && <PlannerView />}
            {view === 'ideas' && <IdeasView />}
            {(view === 'brand' || view === 'networks' || view === 'client') && <ProjectView />}
            {(view === 'assistant' || view === 'memory') && <AssistantView />}
            {view === 'rivals' && <RivalsView />}
            {view === 'listening' && <ListeningView />}
            {view === 'inbox' && <InboxView />}
            {view === 'settings' && <SettingsView />}
            {view === 'agency' && <AgencyView />}
          </>
        )}
        </Suspense>
      </main>
      {palette && <CommandPalette nav={multi ? ALL_VIEWS : ALL_VIEWS.filter((v) => v.id !== 'agency')} onClose={() => setPalette(false)} />}
      <QueueDialog />
      {onboarding && <Suspense fallback={null}><Welcome /></Suspense>}
      <div className="toasts">
        <UpdateToast />
        {recovery && (
          <div className="toast2 warn">
            <ShieldCheck size={18} />
            <span className="grow">
              {recovery.restored
                ? <>Tus datos estaban dañados y he recuperado la copia del <b>{new Date(recovery.restored.at).toLocaleString(loc(), { dateStyle: 'medium', timeStyle: 'short' })}</b>. El archivo dañado se ha guardado aparte.</>
                : <>Tus datos estaban dañados y no había ninguna copia para recuperarlos. El archivo dañado se ha guardado aparte por si se puede reparar.</>}
            </span>
            <button className="btn sm" onClick={() => { sessionStorage.setItem('msu-ui:settingsTab', 'data'); setView('settings'); setRecovery(null); }}>Ver copias</button>
            <button className="icon-btn" title="Cerrar" onClick={() => setRecovery(null)}><X size={15} /></button>
          </div>
        )}
        {notice && (
          <div className="toast2">
            <span className="grow">{notice}</span>
            <button className="icon-btn" title="Cerrar" onClick={() => notify(null)}><X size={15} /></button>
          </div>
        )}
        {undo && (
          <div className="toast2">
            <span className="grow">«{undo.label.length > 50 ? undo.label.slice(0, 50) + '…' : undo.label}» se ha movido a la papelera</span>
            <button className="btn sm" onClick={() => restoreTrash(undo.id)}><RotateCcw size={14} /> Deshacer</button>
            <button className="icon-btn" title="Cerrar" onClick={dismissUndo}><X size={15} /></button>
          </div>
        )}
      </div>
    </div>
  );
}
