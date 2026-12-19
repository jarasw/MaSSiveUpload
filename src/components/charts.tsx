// Gráficos ligeros en SVG para Resultados (sin librerías): columnas, barras, mapa de calor y minigráficos.
// Reglas: marcas finas, extremos redondeados, cuadrícula discreta, tooltip al pasar el ratón y valores en texto.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { loc } from '../i18n';

/** Ancho disponible de un contenedor (se adapta a cualquier pantalla). */
function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setW(el.clientWidth);
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** Tooltip que sigue al ratón dentro del gráfico. */
function useTip() {
  const [tip, setTip] = useState<{ x: number; y: number; body: ReactNode } | null>(null);
  const node = tip && (
    <div className="viz-tip" style={{ left: tip.x, top: tip.y }}>{tip.body}</div>
  );
  return { tip, setTip, node };
}

const niceMax = (v: number) => {
  if (v <= 0) return 1;
  const e = Math.pow(10, Math.floor(Math.log10(v)));
  const f = v / e;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * e;
};

// ---------- Columnas (evolución en el tiempo) ----------

export interface ColumnDatum { label: string; value: number; detail?: string }

/**
 * `format` da la cifra con su unidad (tooltip y media); el eje usa `axis` (solo el número) para que quepa.
 * `integer`: cuentas (menciones, publicaciones…): el eje solo muestra números enteros.
 * `empty`: texto en el centro cuando no hay ningún dato.
 */
export function ColumnChart({ data, format, axis, integer, empty, height = 200, avgLabel = 'Media', showAvg = true }: {
  data: ColumnDatum[]; format(v: number): string; axis?(v: number): string; integer?: boolean; empty?: string; height?: number; avgLabel?: string;
  /** Línea de la media con su texto dentro del gráfico (si no, muéstrala fuera, p. ej. en la cabecera). */
  showAvg?: boolean;
}) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const { setTip, node } = useTip();
  const [hover, setHover] = useState<number | null>(null);
  const top = Math.max(...data.map((d) => d.value), 0);
  let max = niceMax(top);
  // Con cuentas, la mitad del eje también tiene que ser un número entero (0 · 1 · 2, no 0 · 0,5 · 1).
  if (integer) max = Math.max(2, Math.ceil(max / 2) * 2);
  const ticks = [0, 0.5, 1].map((f) => f * max);
  const axisText = axis ?? format;
  // Margen izquierdo según la etiqueta más larga del eje (así nunca se sale).
  const padL = Math.max(28, Math.max(...ticks.map((t) => axisText(t).length)) * 6.6 + 12), padR = 8, padT = 10, padB = 24;
  const plotW = Math.max(0, w - padL - padR);
  const plotH = height - padT - padB;
  const band = data.length ? plotW / data.length : 0;
  const barW = Math.max(2, Math.min(24, band * 0.62));
  const y = (v: number) => padT + plotH - (v / max) * plotH;
  const nonZero = data.filter((d) => d.value > 0);
  const avg = nonZero.length ? nonZero.reduce((s, d) => s + d.value, 0) / data.length : 0;
  const every = Math.max(1, Math.ceil(data.length / Math.max(1, Math.floor(plotW / 64))));

  return (
    <div className="viz" ref={ref} onMouseLeave={() => { setTip(null); setHover(null); }}>
      {w > 0 && (
        <svg width={w} height={height} role="img" aria-label="Evolución en el tiempo">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={padL} x2={w - padR} y1={y(t)} y2={y(t)} className="viz-grid" />
              <text x={padL - 6} y={y(t) + 4} className="viz-axis" textAnchor="end">{axisText(t)}</text>
            </g>
          ))}
          {data.map((d, i) => {
            const cx = padL + band * i + band / 2;
            const h = Math.max(0, padT + plotH - y(d.value));
            const r = Math.min(4, barW / 2, h);
            const x0 = cx - barW / 2, y0 = padT + plotH - h;
            return (
              <g key={i}>
                {/* Zona sensible más grande que la barra. */}
                <rect x={padL + band * i} y={padT} width={band} height={plotH} fill="transparent"
                  onMouseMove={(e) => {
                    setHover(i);
                    const b = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
                    setTip({ x: Math.min(e.clientX - b.left + 12, w - 170), y: Math.max(0, y(d.value) - 10), body: <><b>{d.label}</b><span>{format(d.value)}</span>{d.detail && <span className="muted">{d.detail}</span>}</> });
                  }} />
                {h > 0 && (
                  <path className={'viz-bar' + (hover === i ? ' on' : '')} pointerEvents="none"
                    d={`M${x0},${y0 + h} V${y0 + r} Q${x0},${y0} ${x0 + r},${y0} H${x0 + barW - r} Q${x0 + barW},${y0} ${x0 + barW},${y0 + r} V${y0 + h} Z`} />
                )}
                {i % every === 0 && <text x={cx} y={height - 6} className="viz-axis" textAnchor="middle">{d.label}</text>}
              </g>
            );
          })}
          <line x1={padL} x2={w - padR} y1={padT + plotH} y2={padT + plotH} className="viz-base" />
          {top === 0 && empty && <text x={padL + plotW / 2} y={padT + plotH / 2} className="viz-empty" textAnchor="middle">{empty}</text>}
          {avg > 0 && showAvg && (
            <g pointerEvents="none">
              <line x1={padL} x2={w - padR} y1={y(avg)} y2={y(avg)} className="viz-ref" />
              <text x={w - padR} y={y(avg) - 5} className="viz-ref-label" textAnchor="end">{avgLabel} {format(avg)}</text>
            </g>
          )}
        </svg>
      )}
      {node}
    </div>
  );
}

// ---------- Barras horizontales con sus cifras (comparativas) ----------

export interface BarRow { key: string; label: ReactNode; value: number; display: string; extra?: ReactNode[]; onClick?(): void }

/** Tabla con barra: la barra muestra la cifra principal y las columnas el resto (sirve también como vista de tabla). */
export function BarTable({ rows, columns }: { rows: BarRow[]; columns: string[] }) {
  const max = Math.max(...rows.map((r) => r.value), 0) || 1;
  return (
    <div className="bar-table" role="table">
      <div className="bt-row head" role="row">
        {columns.map((c, i) => <span key={i} role="columnheader" className={i ? 'num' : ''}>{c}</span>)}
      </div>
      {rows.map((r) => (
        <div key={r.key} className={'bt-row' + (r.onClick ? ' click' : '')} role="row" onClick={r.onClick} title={`${r.display}`}>
          <span className="bt-label" role="cell">{r.label}</span>
          <span className="bt-bar" role="cell">
            <i style={{ width: `${Math.max(r.value > 0 ? 1.5 : 0, (r.value / max) * 100)}%` }} />
            <b>{r.display}</b>
          </span>
          {r.extra?.map((x, i) => <span key={i} className="num" role="cell">{x}</span>)}
        </div>
      ))}
    </div>
  );
}

// ---------- Mapa de calor (día × franja horaria) ----------

export function Heatmap({ rows, cols, cells, format, empty = 'Sin datos' }: {
  rows: string[]; cols: string[]; cells: { avg: number | null; n: number; score?: number | null }[][]; format(v: number): string; empty?: string;
}) {
  // El color sigue la media ajustada (score) si la hay: una franja con una sola publicación no sale como la mejor.
  const col = (c: { avg: number | null; score?: number | null }) => c.score ?? c.avg;
  const vals = cells.flat().map(col).filter((v): v is number => v != null);
  const min = Math.min(...vals), max = Math.max(...vals);
  const step = (v: number) => (max === min ? 3 : 1 + Math.round(((v - min) / (max - min)) * 4));
  const { setTip, node } = useTip();
  return (
    <div className="viz heat" onMouseLeave={() => setTip(null)}>
      <div className="heat-grid" style={{ gridTemplateColumns: `44px repeat(${cols.length}, minmax(0, 1fr))` }}>
        <span />
        {cols.map((c) => <span key={c} className="viz-axis center">{c}</span>)}
        {rows.map((r, i) => (
          <div key={r} className="heat-row" style={{ display: 'contents' }}>
            <span className="viz-axis">{r}</span>
            {cells[i].map((c, j) => (
              <span key={j} className={'heat-cell' + (col(c) == null ? ' none' : ` s${step(col(c)!)}`) + (c.n === 1 ? ' thin' : '')}
                onMouseMove={(e) => {
                  const host = (e.currentTarget.closest('.heat') as HTMLElement).getBoundingClientRect();
                  setTip({ x: Math.min(e.clientX - host.left + 12, host.width - 170), y: e.clientY - host.top - 40,
                    body: <><b>{r} · {cols[j]}</b><span>{c.avg == null ? empty : format(c.avg)}</span>{c.n > 0 && <span className="muted">{c.n} publicación{c.n > 1 ? 'es' : ''}{c.n < 3 ? ' · pocos datos' : ''}</span>}</> });
                }} />
            ))}
          </div>
        ))}
      </div>
      <div className="heat-legend viz-axis"><span>Menos</span>{[1, 2, 3, 4, 5].map((s) => <i key={s} className={`heat-cell s${s}`} />)}<span>Más</span></div>
      {node}
    </div>
  );
}

// ---------- Minigráfico de línea (seguidores) ----------

export function Sparkline({ points, width = 120, height = 32, format }: { points: { at: number; v: number }[]; width?: number; height?: number; format(v: number): string }) {
  const [hover, setHover] = useState<number | null>(null);
  useEffect(() => setHover(null), [points.length]);
  if (points.length < 2) return <span className="muted small">Lee la cuenta otro día para ver su evolución</span>;
  const t0 = points[0].at, t1 = points[points.length - 1].at;
  const vs = points.map((p) => p.v);
  const lo = Math.min(...vs), hi = Math.max(...vs);
  const x = (t: number) => 4 + ((t - t0) / (t1 - t0 || 1)) * (width - 8);
  const y = (v: number) => height - 4 - ((v - lo) / (hi - lo || 1)) * (height - 8);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.at).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const h = hover != null ? points[hover] : null;
  return (
    <span className="spark" onMouseLeave={() => setHover(null)}>
      <svg width={width} height={height} role="img" aria-label="Evolución de seguidores"
        onMouseMove={(e) => {
          const b = e.currentTarget.getBoundingClientRect();
          const t = t0 + ((e.clientX - b.left - 4) / (width - 8)) * (t1 - t0);
          let best = 0;
          points.forEach((p, i) => { if (Math.abs(p.at - t) < Math.abs(points[best].at - t)) best = i; });
          setHover(best);
        }}>
        <path d={d} className="viz-line" />
        {h ? <circle cx={x(h.at)} cy={y(h.v)} r={4} className="viz-dot" /> : <circle cx={x(t1)} cy={y(points[points.length - 1].v)} r={4} className="viz-dot" />}
      </svg>
      {h && <span className="spark-tip">{new Date(h.at).toLocaleDateString(loc(), { day: 'numeric', month: 'short' })}: {format(h.v)}</span>}
    </span>
  );
}
