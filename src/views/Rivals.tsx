import { BarChart3, Radar, Telescope } from 'lucide-react';
import { useApp } from '../lib/state';
import { ViewTabs } from '../components/ViewTabs';
import { CompetitorsTab } from '../components/CompetitorsTab';

/** Resultados, Competencia y Menciones: las pestañas de Análisis. */
export function AnalysisTabs() {
  const { project } = useApp();
  return <ViewTabs tabs={[
    { id: 'results', label: 'Tus resultados', icon: BarChart3 }, { id: 'rivals', label: 'Competencia', icon: Telescope, count: project.competitors?.length ?? 0 },
    { id: 'listening', label: 'Menciones', icon: Radar, count: project.listening?.mentions.filter((m) => m.fetchedAt > (project.listening?.seenAt ?? 0)).length || undefined },
  ]} />;
}

export function RivalsView() {
  const { project } = useApp();
  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Competencia</h1>
          <p className="muted small">Cómo crecen y qué les funciona a las cuentas que compiten con <b>{project.name}</b>.</p>
        </div>
      </header>
      <AnalysisTabs />
      <CompetitorsTab />
    </div>
  );
}
