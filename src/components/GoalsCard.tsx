// Objetivos del proyecto en Inicio: progreso real, previsión con tu ritmo y lo que falta por semana.
import { useMemo, useState } from 'react';
import { Flag, Plus, Trash2, X } from 'lucide-react';
import { useApp } from '../lib/state';
import { PLATFORMS, PLATFORM_ORDER, type PlatformId } from '../data/platforms';
import { PlatformIcon } from './PlatformIcon';
import { followersNow, GOAL_KINDS, goalKind, goalProgress, goalTitle, STATUS_LABEL, type Goal, type GoalKind } from '../lib/goals';
import { fmtNum, fmtPct } from '../lib/metrics';
import { uid } from '../lib/media';
import { loc } from '../i18n';

const DAY = 864e5;
const fmtVal = (g: Goal, v: number | null) => (v == null ? '—' : g.kind === 'er' ? fmtPct(v) : fmtNum(Math.round(v)));

export function GoalsCard() {
  const { project, projectPosts, updateProject } = useApp();
  const [adding, setAdding] = useState(false);
  const goals = project.targets ?? [];
  const now = Date.now();
  const list = useMemo(() => goals.map((g) => ({ g, p: goalProgress(g, project, projectPosts, now) })), [goals, project, projectPosts, now]);
  const remove = (id: string) => updateProject(project.id, (p) => ({ ...p, targets: (p.targets ?? []).filter((x) => x.id !== id) }));

  return (
    <section className="card goals-card">
      <div className="card-head">
        <h2 className="card-title"><Flag size={16} /> Objetivos</h2>
        <button className="btn sm ghost" onClick={() => setAdding(true)}><Plus size={14} /> Nuevo</button>
      </div>
      {!list.length ? (
        <p className="muted small">Ponte metas medibles con fecha (seguidores, publicaciones, visualizaciones, interacción o menciones) y la app te dirá si llegas a tiempo con tu ritmo actual.</p>
      ) : (
        <div className="goal-list">
          {list.map(({ g, p }) => (
            <div key={g.id} className={'goal-item st-' + p.status}>
              <div className="goal-top">
                {g.platform !== 'all' && <PlatformIcon id={g.platform} size={15} />}
                <b className="grow goal-name2">{goalTitle(g)}</b>
                <span className="goal-status">{STATUS_LABEL[p.status]}</span>
                <button className="icon-btn sm" title="Quitar objetivo" onClick={() => remove(g.id)}><Trash2 size={13} /></button>
              </div>
              <div className="goal-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p.pct * 100)}>
                <i style={{ width: `${Math.round(p.pct * 100)}%` }} />
                {p.forecast != null && g.kind !== 'er' && p.status !== 'done' && (
                  <span className="goal-forecast" title="Previsión a la fecha límite con tu ritmo" style={{ left: `${Math.min(100, Math.max(0, ((p.forecast - p.start) / Math.max(1, g.target - p.start)) * 100))}%` }} />
                )}
              </div>
              <div className="goal-meta muted small">
                <span><b>{fmtVal(g, p.current)}</b> de {fmtVal(g, g.target)}</span>
                <span>{p.daysLeft > 0 ? `${p.daysLeft} días · hasta el ${new Date(g.deadline).toLocaleDateString(loc(), { day: 'numeric', month: 'short' })}` : 'plazo cumplido'}</span>
              </div>
              {p.status !== 'done' && p.daysLeft > 0 && (
                <div className="goal-hint small">
                  {p.status === 'no-data'
                    ? g.kind === 'followers' ? 'Actualiza tus cuentas en Resultados para medir el ritmo.' : g.kind === 'er' ? 'Hacen falta al menos 3 publicaciones con resultados.' : 'En unos días habrá ritmo suficiente para prever.'
                    : <>Previsión: <b>{fmtVal(g, p.forecast)}</b>{p.perWeek != null && <> · necesitas <b>{fmtVal(g, p.perWeek)}</b> {goalKind(g.kind).unit} por semana</>}</>}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {adding && <GoalDialog onClose={() => setAdding(false)} onSave={(g) => { updateProject(project.id, (p) => ({ ...p, targets: [...(p.targets ?? []), g] })); setAdding(false); }} />}
    </section>
  );
}

function GoalDialog({ onClose, onSave }: { onClose(): void; onSave(g: Goal): void }) {
  const { project } = useApp();
  const [kind, setKind] = useState<GoalKind>('followers');
  const [platform, setPlatform] = useState<PlatformId | 'all'>('all');
  const [target, setTarget] = useState('');
  const [deadline, setDeadline] = useState(() => new Date(Date.now() + 90 * DAY).toISOString().slice(0, 10));
  const nowFollowers = kind === 'followers' ? followersNow(project, platform) : null;
  const value = Number(target.replace(',', '.'));
  const end = new Date(deadline + 'T23:59:59').getTime();
  const valid = value > 0 && end > Date.now() && (kind !== 'followers' || nowFollowers == null || value > nowFollowers);

  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal goal-modal">
        <div className="modal-head">
          <h2 className="row gap"><Flag size={18} /> Nuevo objetivo</h2>
          <button className="icon-btn" onClick={onClose} title="Cerrar"><X size={16} /></button>
        </div>
        <div className="field">
          <label>¿Qué quieres conseguir?</label>
          <div className="chips">
            {GOAL_KINDS.map((k) => <button key={k.id} className={'chip' + (kind === k.id ? ' on' : '')} onClick={() => setKind(k.id)}>{k.label}</button>)}
          </div>
          <p className="muted small">{goalKind(kind).hint}</p>
        </div>
        <div className="row gap wrap">
          <div className="field">
            <label>Red</label>
            <select value={platform} onChange={(e) => setPlatform(e.target.value as PlatformId | 'all')}>
              <option value="all">Todas</option>
              {PLATFORM_ORDER.map((pid) => <option key={pid} value={pid}>{PLATFORMS[pid].name}</option>)}
            </select>
          </div>
          <div className="field">
            <label>Meta ({goalKind(kind).unit})</label>
            <input inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value.replace(/[^\d.,]/g, ''))} placeholder={kind === 'er' ? '4' : kind === 'posts' ? '12' : '10000'} />
          </div>
          <div className="field">
            <label>Fecha límite</label>
            <input type="date" value={deadline} min={new Date(Date.now() + DAY).toISOString().slice(0, 10)} onChange={(e) => setDeadline(e.target.value)} />
          </div>
        </div>
        {kind === 'followers' && (
          <p className="muted small">{nowFollowers != null ? `Ahora tienes ${fmtNum(nowFollowers)} seguidores${platform === 'all' ? ' en total' : ''}: la meta tiene que ser mayor.` : 'Aún no hay lecturas de seguidores: actualiza tus cuentas en Resultados para poder medirlo.'}</p>
        )}
        <div className="modal-foot">
          <button className="btn ghost" onClick={onClose}>Cancelar</button>
          <button className="btn primary" disabled={!valid} onClick={() => onSave({ id: uid(), kind, platform, target: value, deadline: end, createdAt: Date.now(), start: nowFollowers })}>Crear objetivo</button>
        </div>
      </div>
    </div>
  );
}
