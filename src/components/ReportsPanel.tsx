import { useRef, useState, type Ref } from 'react';
import { Brain, FileDown, FileText, Loader2, Sparkles, Trash2, X } from 'lucide-react';
import { api } from '../lib/api';
import { useApp } from '../lib/state';
import { useClaudeTask } from '../lib/claude';
import { memorySuggestions, stripMemory } from '../lib/json';
import { uid } from '../lib/media';
import { BANDS, DAYS, byFormat, byPillar, byPlatform, change, fmtNum, fmtPct, followerChange, hasData, heatmap, publishedRows, summarize, type MetricRow, type Period } from '../lib/metrics';
import { PLATFORMS } from '../data/platforms';
import { Markdown } from './Markdown';
import type { Post, Project, Report } from '../lib/types';
import { loc } from '../i18n';

const title = (r: MetricRow) => (r.post.title || r.post.text || 'Sin texto').replace(/\s+/g, ' ').slice(0, 80);
const delta = (now: number | null, before: number | null) => {
  const c = change(now, before);
  return c == null ? '' : ` (${c >= 0 ? '+' : ''}${Math.round(c)} % vs. periodo anterior)`;
};

/** Datos del periodo en texto, para que Claude escriba el informe sin inventar nada. */
function reportData(project: Project, posts: Post[], from: number, to: number) {
  const len = to - from;
  const rows = publishedRows(posts, from, to);
  const prev = publishedRows(posts, from - len, from);
  const s = summarize(rows), p = summarize(prev);
  const data = rows.filter((r) => hasData(r.m));
  const ranked = data.slice().sort((a, b) => b.views - a.views);
  const line = (r: MetricRow) => `- ${new Date(r.at).toLocaleDateString(loc())} [${PLATFORMS[r.pid].name}] "${title(r)}"${project.pillars.find((x) => x.id === r.post.pillarId) ? ` (pilar ${project.pillars.find((x) => x.id === r.post.pillarId)!.name})` : ''}: ${fmtNum(r.views)} vis., ${fmtNum(r.interactions)} interacciones, tasa ${fmtPct(r.er)}${r.m?.follows ? `, +${r.m.follows} seguidores` : ''}`;
  const hm = heatmap(rows);
  const best = hm.cells.flatMap((row, d) => row.map((c, b) => ({ d, b, ...c }))).filter((c) => c.n >= 2 && c.score != null).sort((a, b) => b.score! - a.score!).slice(0, 3);
  const planned = posts.filter((x) => x.scheduledAt && x.scheduledAt >= from && x.scheduledAt < to).length;
  const fol = followerChange(project, from, to);
  return [
    `Periodo: ${new Date(from).toLocaleDateString(loc())} – ${new Date(to - 1).toLocaleDateString(loc())}`,
    `Publicaciones publicadas: ${s.posts} (${s.rows} contando cada red)${delta(s.posts, p.posts)}; programadas en el periodo: ${planned}. Con cifras apuntadas: ${s.withData}.`,
    `Visualizaciones: ${fmtNum(s.views)}${delta(s.views, p.views)}`,
    `Interacciones: ${fmtNum(s.interactions)}${delta(s.interactions, p.interactions)}`,
    `Tasa de interacción: ${fmtPct(s.er)}${p.er != null ? ` (antes ${fmtPct(p.er)})` : ''}`,
    s.clicks ? `Clics: ${fmtNum(s.clicks)}` : '',
    fol.length ? `Seguidores: ${fol.map((f) => `${PLATFORMS[f.pid].name} ${fmtNum(f.end)}${f.delta != null ? ` (${f.delta >= 0 ? '+' : ''}${fmtNum(f.delta)})` : ''}`).join(', ')}` : '',
    `Por red: ${byPlatform(rows).map((g) => `${g.label}: ${g.rows.length} publ., ${fmtNum(g.s.views)} vis., media ${fmtNum(g.avgViews)}, tasa ${fmtPct(g.s.er)}`).join(' · ')}`,
    `Por pilar: ${byPillar(rows, project).map((g) => `${g.label}: ${g.rows.length} publ., tasa ${fmtPct(g.s.er)}, media ${fmtNum(g.avgViews)} vis.`).join(' · ')}`,
    `Por formato: ${byFormat(rows).map((g) => `${g.label}: ${g.rows.length} publ., media ${fmtNum(g.avgViews)} vis., tasa ${fmtPct(g.s.er)}`).join(' · ')}`,
    best.length ? `Mejores momentos: ${best.map((c) => `${DAYS[c.d]} ${BANDS[c.b].label}`).join(', ')}` : '',
    ranked.length ? `Mejores publicaciones:\n${ranked.slice(0, 5).map(line).join('\n')}` : '',
    ranked.length >= 6 ? `Peores publicaciones:\n${ranked.slice(-3).map(line).join('\n')}` : '',
  ].filter(Boolean).join('\n');
}

const reportPrompt = (data: string, project: Project) => `Eres el responsable de marketing de «${project.name}». Escribe el informe de resultados de este periodo para presentarlo (al cliente o al equipo), en español y en Markdown.
Usa SOLO estos datos reales; no inventes cifras. Si faltan datos, dilo y explica qué apuntar.

${data}

Objetivos del proyecto: ${project.goals || 'no definidos'}.

Estructura:
## Resumen
3–4 frases con lo más importante y la tendencia.
## Lo que funcionó
Por qué crees que funcionó (tema, formato, gancho, red, hora).
## Lo que no funcionó
Y la causa probable.
## Recomendaciones para el próximo periodo
5 acciones concretas y medibles (qué publicar, en qué red, formato, frecuencia y hora).
## Objetivos propuestos
2–3 cifras objetivo realistas para el próximo periodo.

Al final, en líneas sueltas, de 2 a 4 aprendizajes para recordar en el futuro, cada uno empezando por "MEMORIA: ".`;

/** Estilos del informe (en pantalla y en el PDF). */
const REPORT_CSS = `
.report-doc { background: #fff; color: #1b1d24; border-radius: 10px; padding: 34px 38px; font: 13px/1.55 'Segoe UI', system-ui, sans-serif; }
.report-doc .rd-band { height: 6px; border-radius: 4px; margin-bottom: 18px; }
.report-doc h1 { font-size: 22px; margin: 0; }
.report-doc h2 { font-size: 16px; margin: 22px 0 8px; }
.report-doc h3 { font-size: 14px; margin: 16px 0 6px; }
.report-doc .rd-sub { color: #5d6474; margin: 2px 0 18px; }
.report-doc .rd-kpis { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; margin-bottom: 8px; }
.report-doc .rd-kpi { border: 1px solid #e2e5ec; border-radius: 8px; padding: 9px 10px; }
.report-doc .rd-kpi span { display: block; color: #5d6474; font-size: 11px; }
.report-doc .rd-kpi b { display: block; font-size: 18px; }
.report-doc .rd-kpi i { font-style: normal; font-size: 11px; color: #5d6474; }
.report-doc table { width: 100%; border-collapse: collapse; margin: 6px 0 4px; font-size: 12px; }
.report-doc th, .report-doc td { text-align: left; padding: 6px 8px; border-bottom: 1px solid #e8eaf0; }
.report-doc th { color: #5d6474; font-weight: 600; font-size: 11px; }
.report-doc td.n, .report-doc th.n { text-align: right; font-variant-numeric: tabular-nums; }
.report-doc ul { padding-left: 20px; }
.report-doc .md p { margin: 6px 0; }
.report-doc .rd-foot { margin-top: 26px; color: #8a90a0; font-size: 11px; }
@media print { .report-doc { border-radius: 0; padding: 0; } }
`;

function ReportDoc({ project, posts, report, docRef }: { project: Project; posts: Post[]; report: Report; docRef?: Ref<HTMLDivElement> }) {
  const len = report.to - report.from;
  const rows = publishedRows(posts, report.from, report.to);
  const s = summarize(rows), p = summarize(publishedRows(posts, report.from - len, report.from));
  const fol = followerChange(project, report.from, report.to).reduce((n, f) => n + (f.delta ?? 0), 0);
  const kpi = (label: string, v: string, c: number | null) => (
    <div className="rd-kpi"><span>{label}</span><b>{v}</b>{c != null && <i>{c >= 0 ? '▲' : '▼'} {Math.abs(Math.round(c))} % vs. anterior</i>}</div>
  );
  const top = rows.filter((r) => hasData(r.m)).sort((a, b) => b.views - a.views).slice(0, 8);
  return (
    <div className="report-doc" ref={docRef}>
      <div className="rd-band" style={{ background: project.color }} />
      <h1>Informe de resultados · {project.name}</h1>
      <p className="rd-sub">{report.label} · {new Date(report.from).toLocaleDateString(loc())} – {new Date(report.to - 1).toLocaleDateString(loc())}</p>
      <div className="rd-kpis">
        {kpi('Publicaciones', String(s.posts), change(s.posts, p.posts))}
        {kpi('Visualizaciones', fmtNum(s.views), change(s.views, p.views))}
        {kpi('Interacciones', fmtNum(s.interactions), change(s.interactions, p.interactions))}
        {kpi('Tasa de interacción', fmtPct(s.er), change(s.er, p.er))}
        {kpi('Seguidores', (fol >= 0 ? '+' : '') + fmtNum(fol || s.follows), null)}
      </div>
      <h2>Por red</h2>
      <table>
        <thead><tr><th>Red</th><th className="n">Publicaciones</th><th className="n">Visualizaciones</th><th className="n">Media</th><th className="n">Interacciones</th><th className="n">Tasa</th></tr></thead>
        <tbody>{byPlatform(rows).map((g) => <tr key={g.key}><td>{g.label}</td><td className="n">{g.rows.length}</td><td className="n">{fmtNum(g.s.views)}</td><td className="n">{fmtNum(g.avgViews)}</td><td className="n">{fmtNum(g.s.interactions)}</td><td className="n">{fmtPct(g.s.er)}</td></tr>)}</tbody>
      </table>
      {top.length > 0 && (
        <>
          <h2>Publicaciones destacadas</h2>
          <table>
            <thead><tr><th>Publicación</th><th>Red</th><th>Fecha</th><th className="n">Vis.</th><th className="n">Interacc.</th><th className="n">Tasa</th></tr></thead>
            <tbody>{top.map((r) => <tr key={r.post.id + r.pid}><td>{title(r)}</td><td>{PLATFORMS[r.pid].name}</td><td>{new Date(r.at).toLocaleDateString(loc())}</td><td className="n">{fmtNum(r.views)}</td><td className="n">{fmtNum(r.interactions)}</td><td className="n">{fmtPct(r.er)}</td></tr>)}</tbody>
          </table>
        </>
      )}
      <div className="md"><Markdown text={stripMemory(report.markdown)} /></div>
      <p className="rd-foot">Generado con MaSSive Upload el {new Date(report.at).toLocaleDateString(loc(), { day: 'numeric', month: 'long', year: 'numeric' })}.</p>
    </div>
  );
}

/** Informes de resultados escritos por Claude con tus datos, guardados en el proyecto y exportables a PDF. */
export function ReportsPanel({ period }: { period: Period }) {
  const { project, projectPosts, saveProject } = useApp();
  const ai = useClaudeTask();
  const [open, setOpen] = useState<string | null>(null);
  const [saved, setSaved] = useState<string[]>([]);
  const [msg, setMsg] = useState('');
  const docRef = useRef<HTMLDivElement>(null);
  const reports = project.reports ?? [];
  const current = reports.find((r) => r.id === open);
  const draft: Report | null = ai.status === 'running' || (ai.status === 'done' && !current) ? { id: 'draft', at: Date.now(), from: period.from, to: period.to, label: period.label, markdown: ai.text } : null;
  const shown = current ?? draft;

  const generate = async () => {
    setOpen(null);
    setSaved([]);
    setMsg('');
    const data = reportData(project, projectPosts, period.from, period.to);
    const md = await ai.run(reportPrompt(data, project), { model: 'sonnet', web: false }).catch(() => '');
    if (!md.trim()) return;
    const label = period.label.charAt(0).toUpperCase() + period.label.slice(1);
    const r: Report = { id: uid(), at: Date.now(), from: period.from, to: period.to, label, markdown: md };
    saveProject((p) => ({ ...p, reports: [r, ...(p.reports ?? [])].slice(0, 36) }));
    setOpen(r.id);
  };

  const exportPdf = async () => {
    if (!docRef.current || !shown) return;
    const html = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Informe ${project.name}</title><style>${REPORT_CSS} body { margin: 0; }</style></head><body>${docRef.current.outerHTML}</body></html>`;
    const name = `Informe ${project.name} - ${shown.label}`.replace(/[\\/:*?"<>|]+/g, '-');
    const r = await api.sys.exportPdf(html, name);
    setMsg(r ? `Guardado en ${r}` : '');
  };

  const learn = (text: string) => {
    saveProject((p) => (p.memory.some((m) => m.text === text) ? p : { ...p, memory: [...p.memory, { id: uid(), text, at: Date.now(), source: 'claude' }] }));
    setSaved((l) => [...l, text]);
  };

  const lessons = shown ? memorySuggestions(shown.markdown) : [];
  return (
    <section className="card">
      <style>{REPORT_CSS}</style>
      <div className="card-head">
        <h2 className="card-title"><FileText size={16} /> Informes</h2>
        <button className="btn sm primary" onClick={generate} disabled={ai.status === 'running'}>
          {ai.status === 'running' ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} />} Informe de {period.label} con Claude
        </button>
      </div>
      <p className="muted small">Claude analiza tus cifras reales del periodo y escribe qué funcionó, qué no y qué hacer después. Se guarda aquí y puedes exportarlo a PDF para tu cliente o tu equipo.</p>
      {reports.length > 0 && (
        <div className="report-list">
          {reports.map((r) => (
            <div key={r.id} className={'report-item' + (r.id === open ? ' on' : '')} onClick={() => setOpen(r.id === open ? null : r.id)}>
              <FileText size={14} /> <b className="grow">{r.label}</b>
              <span className="muted small">{new Date(r.at).toLocaleDateString(loc())}</span>
              <button className="icon-btn danger" title="Borrar informe" onClick={(e) => { e.stopPropagation(); if (confirm(`¿Borrar el informe «${r.label}»?`)) saveProject((p) => ({ ...p, reports: (p.reports ?? []).filter((x) => x.id !== r.id) })); }}><Trash2 size={14} /></button>
            </div>
          ))}
        </div>
      )}
      {ai.status === 'running' && <p className="activity small"><Loader2 size={13} className="spin" /> {ai.activity || 'Escribiendo el informe…'}</p>}
      {ai.error && <p className="hint error">{ai.error}</p>}
      {shown && (
        <div className="report-view">
          <div className="row gap-xs wrap report-actions">
            {current && <button className="btn sm" onClick={exportPdf}><FileDown size={14} /> Exportar PDF</button>}
            {current && <button className="btn sm ghost" onClick={() => setOpen(null)}><X size={14} /> Cerrar</button>}
            {msg && <span className="ok small">{msg}</span>}
          </div>
          {lessons.length > 0 && current && (
            <div className="hint lessons">
              <b className="row gap-xs"><Brain size={14} /> Aprendizajes para la memoria del proyecto</b>
              {lessons.map((l) => (
                <div key={l} className="row gap-xs">
                  <span className="grow small">{l}</span>
                  <button className="btn sm" disabled={saved.includes(l) || project.memory.some((m) => m.text === l)} onClick={() => learn(l)}>
                    {saved.includes(l) || project.memory.some((m) => m.text === l) ? 'Guardado' : 'Guardar'}
                  </button>
                </div>
              ))}
            </div>
          )}
          <ReportDoc project={project} posts={projectPosts} report={shown} docRef={docRef} />
        </div>
      )}
    </section>
  );
}

