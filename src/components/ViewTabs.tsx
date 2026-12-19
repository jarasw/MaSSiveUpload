import { useApp, type View } from '../lib/state';
import type { NavItem } from '../lib/nav';

export interface ViewTab extends Pick<NavItem, 'id' | 'label' | 'icon'> { count?: number }

/** Pestañas que unen pantallas parecidas (Ideas y plan, Chat y memoria…). Cada una es su propia pantalla. */
export function ViewTabs({ tabs }: { tabs: ViewTab[] }) {
  const { view, setView } = useApp();
  return (
    <div className="view-tabs" role="tablist">
      {tabs.map((t) => (
        <button key={t.id} role="tab" aria-selected={view === t.id} className={view === t.id ? 'on' : ''} onClick={() => setView(t.id as View)}>
          <t.icon size={15} /> {t.label}
          {t.count != null && <span className="tab-count">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}
