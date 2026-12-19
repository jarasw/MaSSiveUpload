import { useMemo, useState } from 'react';
import { BookOpen, Check, ChevronDown, ChevronRight, CircleAlert, ExternalLink, Eye, Loader2, RefreshCw, Sparkles, Square, Target, TriangleAlert, X } from 'lucide-react';
import { useApp } from '../lib/state';
import { useClaudeTask } from '../lib/claude';
import { api } from '../lib/api';
import { extractJson } from '../lib/json';
import { PLATFORMS, type PlatformId } from '../data/platforms';
import { EVIDENCE_LABEL, SEO_BASE, SEO_UPDATED, type Evidence } from '../data/seo';
import { gain, seoLevel, seoScore, SEO_LEVEL_LABEL, type SeoCheck, type SeoResult } from '../lib/seo';
import { seoReviewPrompt, seoUpdatePrompt } from '../lib/seoPrompts';
import type { SeoNote } from '../lib/types';
import { PlatformIcon } from './PlatformIcon';
import { Markdown } from './Markdown';
import { loc } from '../i18n';

/** Nota SEO de cada red elegida (con las palabras clave del proyecto). */
export function useSeoScores() {
  const { current, project } = useApp();
  return useMemo(
    () => Object.fromEntries(current.platforms.map((pid) => [pid, seoScore(pid, current, project.keywords)])) as Record<PlatformId, SeoResult>,
    [current, project.keywords],
  );
}

export function SeoBadge({ score }: { score: number }) {
  const lv = seoLevel(score);
  return <span className={'seo-badge ' + lv} title={`SEO ${score}/100 · ${SEO_LEVEL_LABEL[lv]}`}>{score}</span>;
}

const ICON = (v: number) => (v >= 1 ? <Check size={14} /> : v >= 0.5 ? <TriangleAlert size={14} /> : <CircleAlert size={14} />);

/** SEO: nota 0/100 por red, al momento y sin tokens. Claude solo si se le pide (revisión o novedades). */
export function SeoPanel({ active, onActive }: { active?: PlatformId; onActive(p: PlatformId): void }) {
  const { current, settings, setSettings } = useApp();
  const scores = useSeoScores();
  const pid = active && current.platforms.includes(active) ? active : current.platforms[0];
  const [showOk, setShowOk] = useState(false);
  const [showBase, setShowBase] = useState(false);
  const review = useClaudeTask();
  const update = useClaudeTask();
  const [updateMsg, setUpdateMsg] = useState('');
  if (!pid) return null;

  const r = scores[pid];
  const lv = seoLevel(r.score);
  const notes = settings.seoNotes?.[pid] ?? [];
  const todo = r.checks.filter((c) => c.value < 1).sort((a, b) => gain(r, b) - gain(r, a));
  const ok = r.checks.filter((c) => c.value >= 1);
  const name = PLATFORMS[pid].name;

  const findNews = async () => {
    setUpdateMsg('');
    const txt = await update.run(seoUpdatePrompt(pid, notes), { model: 'sonnet', web: true, noContext: true }).catch(() => '');
    const list = extractJson<SeoNote[]>(txt);
    if (!Array.isArray(list)) { if (txt) setUpdateMsg('Claude no devolvió el formato esperado. Prueba otra vez.'); return; }
    const valid = list.filter((n) => n?.text && n.source?.url && /^https?:\/\//.test(n.source.url) && ['oficial', 'estudio', 'consenso', 'debatido'].includes(n.evidence))
      .map((n) => ({ at: Date.now(), text: String(n.text), evidence: n.evidence, source: { title: String(n.source.title || n.source.url), url: n.source.url } }));
    if (!valid.length) { setUpdateMsg(`No hay novedades fiables de ${name} que no estén ya en las bases.`); return; }
    setSettings({ ...settings, seoNotes: { ...(settings.seoNotes ?? {}), [pid]: [...notes, ...valid] } });
    setUpdateMsg(`Añadidas ${valid.length} novedad${valid.length === 1 ? '' : 'es'} a las bases de ${name}.`);
    setShowBase(true);
  };
  const dropNote = (i: number) => setSettings({ ...settings, seoNotes: { ...(settings.seoNotes ?? {}), [pid]: notes.filter((_, k) => k !== i) } });

  return (
    <section className="card seo-panel">
      <header className="card-head">
        <h2 className="card-title"><Target size={16} /> SEO</h2>
        <div className="seo-nets">
          {current.platforms.map((p) => (
            <button key={p} className={'seo-net' + (p === pid ? ' on' : '')} onClick={() => onActive(p)} title={`${PLATFORMS[p].name}: ${scores[p].score}/100`}>
              <PlatformIcon id={p} size={14} /> <SeoBadge score={scores[p].score} />
            </button>
          ))}
        </div>
      </header>

      <div className="seo-head">
        <div className={'seo-ring ' + lv} style={{ ['--v' as string]: r.score }}>
          <b>{r.score}</b><span>/100</span>
        </div>
        <div className="grow">
          <div className="seo-title"><PlatformIcon id={pid} size={15} /> {name} · <span className={'seo-level ' + lv}>{SEO_LEVEL_LABEL[lv]}</span></div>
          <div className="muted small">
            {r.keyword
              ? <>Palabra clave: <b>«{r.keyword}»</b>{r.keywordFrom === 'project' && ' (detectada de las del proyecto)'}</>
              : 'Sin palabra clave: escríbela arriba para comprobar si la usas donde cuenta.'}
          </div>
          {todo.length > 0 && <div className="muted small">Arreglando lo de abajo puedes llegar a 100.</div>}
        </div>
      </div>

      {todo.length > 0 && (
        <ul className="seo-checks">
          {todo.map((c) => <CheckRow key={c.id} c={c} plus={gain(r, c)} />)}
        </ul>
      )}
      {ok.length > 0 && (
        <>
          <button className="link-btn" onClick={() => setShowOk((v) => !v)}>{showOk ? <ChevronDown size={13} /> : <ChevronRight size={13} />} Ya está bien ({ok.length})</button>
          {showOk && <ul className="seo-checks">{ok.map((c) => <CheckRow key={c.id} c={c} plus={0} />)}</ul>}
        </>
      )}
      {r.manual.length > 0 && (
        <div className="seo-manual">
          <div className="small"><Eye size={13} /> <b>Revísalo tú</b> <span className="muted">(la app no puede verlo)</span></div>
          <ul>{r.manual.map((m) => <li key={m}>{m}</li>)}</ul>
        </div>
      )}

      <div className="row gap-xs wrap">
        {review.status === 'running'
          ? <button className="btn sm" onClick={review.cancel}><Square size={14} /> Detener</button>
          : <button className="btn sm primary" disabled={!api.isDesktop || !(current.text + current.title).trim()} onClick={() => review.run(seoReviewPrompt(pid, current, r, notes), { model: 'sonnet', web: false, noContext: true })}
              title="Claude te propone los arreglos ya reescritos, con las bases de esta red (sin buscar en internet)"><Sparkles size={14} /> Arreglos con Claude</button>}
        <button className="btn sm ghost" onClick={() => setShowBase((v) => !v)}><BookOpen size={14} /> Bases de {name}</button>
      </div>
      {review.activity && <p className="activity small"><Loader2 size={13} className="spin" /> {review.activity}</p>}
      {review.error && <p className="hint error">{review.error}</p>}
      {review.text && <div className="seo-review"><Markdown text={review.text} /></div>}

      {showBase && (
        <div className="seo-base">
          <p className="small">{SEO_BASE[pid].how}</p>
          <ul>
            {SEO_BASE[pid].facts.map((f) => <Fact key={f.text} text={f.text} evidence={f.evidence} url={f.source.url} title={f.source.title} />)}
            {notes.map((n, i) => <Fact key={i} text={n.text} evidence={n.evidence} url={n.source.url} title={n.source.title} added={n.at} onRemove={() => dropNote(i)} />)}
          </ul>
          <div className="row gap-xs wrap">
            <span className="muted small grow">Revisadas el {new Date(SEO_UPDATED).toLocaleDateString(loc(), { day: 'numeric', month: 'long', year: 'numeric' })}. Las novedades se añaden aquí, sin volver a investigar todo.</span>
            {update.status === 'running'
              ? <button className="btn sm" onClick={update.cancel}><Square size={14} /> Detener</button>
              : <button className="btn sm" disabled={!api.isDesktop} onClick={findNews} title="Claude busca en internet solo lo que haya cambiado y lo añade con su fuente"><RefreshCw size={14} /> Buscar novedades</button>}
          </div>
          {update.activity && <p className="activity small"><Loader2 size={13} className="spin" /> {update.activity}</p>}
          {(update.error || updateMsg) && <p className={'hint ' + (update.error ? 'error' : 'ok')}>{update.error || updateMsg}</p>}
        </div>
      )}
    </section>
  );
}

function CheckRow({ c, plus }: { c: SeoCheck; plus: number }) {
  const st = c.value >= 1 ? 'ok' : c.value >= 0.5 ? 'part' : 'fail';
  return (
    <li className={'seo-check ' + st}>
      <span className="seo-ico">{ICON(c.value)}</span>
      <div className="grow">
        <div className="seo-check-head"><b>{c.label}</b>{plus > 0 && <span className="seo-plus">+{plus}</span>}</div>
        <div className="small">{c.detail}</div>
        <EvidenceTag evidence={c.evidence} url={c.source?.url} title={c.source?.title} />
      </div>
    </li>
  );
}

function EvidenceTag({ evidence, url, title }: { evidence: Evidence; url?: string; title?: string }) {
  return url
    ? <button className={'ev ' + evidence} onClick={() => api.sys.openExternal(url)} title={title}>{EVIDENCE_LABEL[evidence]} <ExternalLink size={10} /></button>
    : <span className={'ev ' + evidence}>{evidence === 'oficial' ? 'Requisito de la red' : EVIDENCE_LABEL[evidence]}</span>;
}

function Fact({ text, evidence, url, title, added, onRemove }: { text: string; evidence: Evidence; url: string; title: string; added?: number; onRemove?(): void }) {
  return (
    <li>
      {text} <EvidenceTag evidence={evidence} url={url} title={title} />
      {added && <span className="muted small"> · añadido el {new Date(added).toLocaleDateString(loc())}</span>}
      {onRemove && <button className="icon-btn" title="Quitar esta novedad" onClick={onRemove}><X size={12} /></button>}
    </li>
  );
}
