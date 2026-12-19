import { useEffect, useRef, useState } from 'react';
import { ChevronRight, PanelLeftClose, PanelLeftOpen, Search } from 'lucide-react';
import { useApp } from '../lib/state';
import { AGENCY, CREATE, groupOf, isActive, NAV_FOOT, NAV_GROUPS, NAV_TOP, shortcutOf, type NavGroup, type NavItem } from '../lib/nav';
import { ProjectSwitcher } from './ProjectSwitcher';
import { AiLogo } from './AiPanel';
import { displayName, useAiConfig } from '../lib/ai';
import { api } from '../lib/api';

const KEY = 'msu-ui:navGroups';
const readOpen = (): Record<string, boolean> => {
  try { return { content: true, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { content: true }; }
};

function useNarrow() {
  const [narrow, setNarrow] = useState(() => window.matchMedia('(max-width: 860px)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 860px)');
    const on = () => setNarrow(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return narrow;
}

/** Barra lateral: lo diario arriba y el resto en apartados que se despliegan. Contraída, cada apartado abre un menú al lado. */
export function Sidebar({ collapsed, onToggle, onSearch, due }: { collapsed: boolean; onToggle(): void; onSearch(): void; due: number }) {
  const { view, setView, projects } = useApp();
  const narrow = useNarrow();
  const icons = collapsed || narrow;
  const [open, setOpen] = useState(readOpen);
  const [fly, setFly] = useState<{ id: string; top: number; left: number } | null>(null);
  const flyRef = useRef<HTMLDivElement>(null);

  const toggle = (id: string, value?: boolean) => setOpen((o) => {
    const next = { ...o, [id]: value ?? !o[id] };
    localStorage.setItem(KEY, JSON.stringify(next));
    return next;
  });
  // Si llegas a una pantalla desde otro sitio, se despliega su apartado.
  useEffect(() => {
    const g = groupOf(view);
    if (g && !open[g.id]) toggle(g.id, true);
    setFly(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);
  useEffect(() => {
    if (!fly) return;
    const close = (e: MouseEvent) => { if (!flyRef.current?.contains(e.target as Node) && !(e.target as HTMLElement).closest?.('.nav-group-icon')) setFly(null); };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setFly(null);
    window.addEventListener('mousedown', close);
    window.addEventListener('keydown', esc);
    return () => { window.removeEventListener('mousedown', close); window.removeEventListener('keydown', esc); };
  }, [fly]);

  const badge = (item: NavItem) => (item.id === 'calendar' && due > 0 ? due : 0);
  const renderItem = (item: NavItem, sub = false) => {
    const n = badge(item);
    const sc = shortcutOf(item.id);
    return (
      <button key={item.id} className={'nav-item' + (sub ? ' sub' : '') + (isActive(item, view) ? ' active' : '')} onClick={() => setView(item.id)}
        title={icons || sc ? `${item.label}${sc ? `  (${sc})` : ''}` : undefined} aria-current={isActive(item, view) ? 'page' : undefined}>
        <item.icon size={18} />
        <span>{item.label}</span>
        {n > 0 && <em className="badge" aria-label={`${n} pendientes`}>{n}</em>}
      </button>
    );
  };
  const renderGroup = (g: NavGroup) => {
    const active = g.items.some((i) => isActive(i, view));
    const n = g.items.reduce((a, i) => a + badge(i), 0);
    if (icons) {
      return (
        <button key={g.id} className={'nav-item nav-group-icon' + (active ? ' active' : '') + (fly?.id === g.id ? ' open' : '')} title={g.label} aria-haspopup="menu" aria-expanded={fly?.id === g.id}
          onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setFly((f) => (f?.id === g.id ? null : { id: g.id, top: r.top, left: r.right + 8 })); }}>
          <g.icon size={18} />
          {n > 0 && <em className="badge">{n}</em>}
        </button>
      );
    }
    const isOpen = !!open[g.id];
    return (
      <div key={g.id} className={'nav-group' + (isOpen ? ' open' : '')}>
        <button className={'nav-group-head' + (active && !isOpen ? ' has-active' : '')} onClick={() => toggle(g.id)} aria-expanded={isOpen}>
          <ChevronRight size={13} className="nav-chev" />
          <span>{g.label}</span>
          {!isOpen && n > 0 && <em className="badge">{n}</em>}
        </button>
        <div className="nav-group-body">
          <div>{g.items.map((i) => renderItem(i, true))}</div>
        </div>
      </div>
    );
  };
  const flyGroup = fly && NAV_GROUPS.find((g) => g.id === fly.id);

  return (
    <nav className={'sidebar' + (icons ? ' icons' : '')} aria-label="Navegación">
      <div className="brand">
        <div className="brand-mark">M</div>
        <div className="brand-name">MaSSive <span>Upload</span></div>
      </div>
      <ProjectSwitcher />
      <div className="nav-actions">
        <button className={'nav-create' + (view === 'composer' ? ' active' : '')} onClick={() => setView('composer')} title={`${CREATE.label}  (Ctrl+2)`}>
          <CREATE.icon size={17} /><span>Crear</span>
        </button>
        <button className="nav-search" onClick={onSearch} title="Buscar en todos los proyectos  (Ctrl+K)" aria-label="Buscar"><Search size={17} /></button>
      </div>
      <div className="nav">
        {NAV_TOP.slice(0, 1).map((i) => renderItem(i))}
        {(projects.length > 1 || view === 'agency') && renderItem(AGENCY)}
        {NAV_TOP.slice(1).map((i) => renderItem(i))}
        <div className="nav-sep" />
        {NAV_GROUPS.map((g) => renderGroup(g))}
      </div>
      <div className="nav-foot">
        <AiStatus onOpen={() => { sessionStorage.setItem('msu-ui:settingsTab', 'general'); setView('settings'); }} />
        {NAV_FOOT.map((i) => renderItem(i))}
        <button className="nav-item collapse-btn" onClick={onToggle} title={collapsed ? 'Expandir menú' : 'Contraer menú'}>
          {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          <span>Contraer</span>
        </button>
      </div>
      {flyGroup && fly && (
        <div className="nav-fly" ref={flyRef} role="menu" style={{ top: Math.min(fly.top, window.innerHeight - 60 - flyGroup.items.length * 40), left: fly.left }}>
          <div className="nav-fly-title">{flyGroup.label}</div>
          {flyGroup.items.map((i) => (
            <button key={i.id} role="menuitem" className={'nav-item' + (isActive(i, view) ? ' active' : '')} onClick={() => setView(i.id)}>
              <i.icon size={17} /><span>{i.label}</span>{badge(i) > 0 && <em className="badge">{badge(i)}</em>}
            </button>
          ))}
        </div>
      )}
    </nav>
  );
}

/** IA en uso y si responde (abre Ajustes). */
function AiStatus({ onOpen }: { onOpen(): void }) {
  const ai = useAiConfig();
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => {
    if (!api.isDesktop) return;
    setOk(null);
    api.claude.status().then((st) => setOk(st.ok)).catch(() => setOk(false));
  }, [ai?.provider, ai?.gemini.hasKey, ai?.local.baseUrl]);
  if (!api.isDesktop || !ai) return null;
  const name = displayName(ai);
  return (
    <button className="nav-item ai-status" onClick={onOpen} title={`IA: ${name}${ok === false ? ' (no responde: revisa Ajustes)' : ''}`}>
      <span className="ai-status-logo"><AiLogo id={ai.provider} size={20} /><i className={ok == null ? 'wait' : ok ? 'ok' : 'bad'} /></span>
      <span data-keep-brand>{name[0].toUpperCase() + name.slice(1)}</span>
    </button>
  );
}
