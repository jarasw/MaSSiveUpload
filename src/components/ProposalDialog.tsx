import { useMemo, useState } from 'react';
import { BrandIcon } from './BrandIcon';
import { Check, FileDown, Loader2, Send, X } from 'lucide-react';
import { useApp } from '../lib/state';
import { api } from '../lib/api';
import { approvalState, nextLetter, postTitle, proposalText, whenText, withApproval } from '../lib/approval';
import { uid } from '../lib/media';
import { PLATFORMS } from '../data/platforms';
import { PlatformIcon } from './PlatformIcon';
import { ApprovalBadge } from './ReviewCard';
import type { Post, Project, Proposal } from '../lib/types';
import { loc } from '../i18n';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Miniatura en data URL (el PDF se genera sin acceso a los archivos). */
async function thumbOf(p: Post): Promise<string | null> {
  const img = p.thumbnail ?? p.media.find((m) => m.kind === 'image');
  const poster = p.media.find((m) => m.kind === 'video')?.poster ?? null;
  if (!img) return poster;
  try {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.src = img.url;
    await el.decode();
    const k = Math.min(1, 520 / Math.max(el.naturalWidth, el.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(el.naturalWidth * k);
    c.height = Math.round(el.naturalHeight * k);
    c.getContext('2d')!.drawImage(el, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.82);
  } catch {
    return poster;
  }
}

const PDF_CSS = `
* { box-sizing: border-box; }
body { font-family: 'Segoe UI', system-ui, sans-serif; color: #1b1d24; margin: 0; font-size: 12.5px; line-height: 1.5; }
.head { display: flex; align-items: center; gap: 14px; border-bottom: 3px solid var(--c); padding-bottom: 12px; margin-bottom: 14px; }
.dot { width: 40px; height: 40px; border-radius: 11px; background: var(--c); color: #fff; display: grid; place-items: center; font-weight: 800; font-size: 20px; }
h1 { font-size: 21px; margin: 0; }
.sub { color: #5d6270; }
.intro { white-space: pre-wrap; margin: 0 0 16px; }
.item { display: grid; grid-template-columns: 170px 1fr; gap: 16px; border: 1px solid #dcdfe6; border-radius: 10px; padding: 12px; margin-bottom: 12px; page-break-inside: avoid; }
.item.noimg { grid-template-columns: 1fr; }
.thumb { width: 170px; max-height: 230px; object-fit: cover; border-radius: 6px; background: #f0f1f4; }
.code { display: inline-block; background: var(--c); color: #fff; font-weight: 800; border-radius: 6px; padding: 1px 8px; margin-right: 8px; }
.meta { color: #5d6270; font-size: 11.5px; margin: 4px 0 8px; }
.title { font-weight: 700; font-size: 14px; }
.text { white-space: pre-wrap; }
.answer { margin-top: 10px; border-top: 1px dashed #c4c8d2; padding-top: 8px; color: #5d6270; font-size: 11.5px; }
.box { display: inline-block; width: 11px; height: 11px; border: 1.5px solid #8a8f9c; border-radius: 2px; vertical-align: -1px; margin: 0 4px 0 12px; }
.box:first-child { margin-left: 0; }
.foot { margin-top: 18px; color: #5d6270; font-size: 11.5px; }
`;

function proposalHtml(project: Project, letter: string, intro: string, items: { code: string; post: Post; thumb: string | null }[]) {
  const date = new Date().toLocaleDateString(loc(), { day: 'numeric', month: 'long', year: 'numeric' });
  const blocks = items.map(({ code, post, thumb }) => {
    const nets = post.platforms.map((pid) => PLATFORMS[pid].name).join(' · ');
    const title = post.title && post.title !== post.text ? `<div class="title">${esc(post.title)}</div>` : '';
    return `<div class="item${thumb ? '' : ' noimg'}">${thumb ? `<img class="thumb" src="${thumb}">` : ''}<div>
      <div><span class="code">${code}</span><b>${esc(whenText(post.scheduledAt))}</b></div>
      <div class="meta">${esc(nets)}${post.media.length > 1 ? ` · ${post.media.length} archivos` : post.media[0]?.kind === 'video' ? ' · vídeo' : ''}</div>
      ${title}<div class="text">${esc(post.text.trim() || '(sin texto)')}</div>
      <div class="answer"><span class="box"></span>Aprobada <span class="box"></span>Cambios: ______________________________________</div>
    </div></div>`;
  }).join('');
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Propuesta ${esc(project.name)}</title><style>${PDF_CSS} :root { --c: ${project.color}; }</style></head><body>
    <div class="head"><div class="dot">${esc(project.name.slice(0, 1).toUpperCase())}</div><div><h1>Propuesta de publicaciones · ${esc(project.name)}</h1>
    <div class="sub">${project.client?.name ? `Para ${esc(project.client.name)} · ` : ''}${date} · Propuesta ${letter} · ${items.length} publicaci${items.length === 1 ? 'ón' : 'ones'}</div></div></div>
    ${intro.trim() ? `<p class="intro">${esc(intro.trim())}</p>` : ''}
    ${blocks}
    <p class="foot">Para responder, indica el código de cada publicación y si está aprobada o qué cambiarías. Por ejemplo: «${letter}1 OK, ${letter}2 cambiar la foto».</p>
  </body></html>`;
}

/** Publicaciones → Enviar al cliente: elige qué enviar y genera el PDF o el texto. */
export function ProposalDialog({ onClose }: { onClose(): void }) {
  const { projectPosts, project, saveProject, updatePost, notify } = useApp();
  const candidates = useMemo(
    () => projectPosts.filter((p) => p.status !== 'published').sort((a, b) => (a.scheduledAt ?? Infinity) - (b.scheduledAt ?? Infinity)),
    [projectPosts],
  );
  const [onlyPending, setOnlyPending] = useState(true);
  const shown = onlyPending ? candidates.filter((p) => approvalState(p) !== 'aprobada' && approvalState(p) !== 'enviada') : candidates;
  const [sel, setSel] = useState<string[]>(() => candidates.filter((p) => ['sin-enviar', 'cambios', 'cambiada'].includes(approvalState(p)) && p.scheduledAt).map((p) => p.id));
  const [intro, setIntro] = useState(() => `Hola${project.client?.name ? ` ${project.client.name.split(/[\s(]/)[0]}` : ''}, te paso las próximas publicaciones para que les eches un vistazo.`);
  const [busy, setBusy] = useState('');
  const [done, setDone] = useState<Proposal | null>(null);
  const [manual, setManual] = useState('');
  const letter = done ? done.title.slice(-1) : nextLetter(project.proposals);
  const chosen = candidates.filter((p) => sel.includes(p.id));

  /** La primera vez guarda la propuesta y marca las publicaciones como "esperando al cliente". */
  const commit = (): { code: string; post: Post }[] => {
    if (done) return done.items.map((x) => ({ code: x.code, post: candidates.find((p) => p.id === x.postId)! })).filter((x) => x.post);
    const items = chosen.map((post, i) => ({ code: `${letter}${i + 1}`, post }));
    const prop: Proposal = { id: uid(), at: Date.now(), title: `Propuesta ${letter}`, items: items.map((x) => ({ code: x.code, postId: x.post.id })) };
    saveProject((p) => ({ ...p, proposals: [prop, ...(p.proposals ?? [])].slice(0, 30) }));
    for (const { post } of items) updatePost(post.id, (p) => ({ approval: withApproval(p, 'enviada') }));
    setDone(prop);
    return items;
  };

  const pdf = async () => {
    setBusy('pdf');
    try {
      const items = commit();
      const withThumbs = await Promise.all(items.map(async (x) => ({ ...x, thumb: await thumbOf(x.post) })));
      await api.sys.exportPdf(proposalHtml(project, letter, intro, withThumbs), `Propuesta ${project.name} ${letter} ${new Date().toISOString().slice(0, 10)}.pdf`);
    } finally {
      setBusy('');
    }
  };
  const copy = async () => {
    const items = commit();
    const text = [intro.trim(), proposalText(project, items)].filter(Boolean).join('\n\n');
    try {
      await navigator.clipboard.writeText(text);
      setBusy('copied');
      notify('Texto copiado: pégalo en WhatsApp o en un correo');
      window.setTimeout(() => setBusy(''), 2000);
    } catch {
      setManual(text); // Sin acceso al portapapeles: se muestra para copiarlo a mano.
    }
  };

  return (
    <div className="modal-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal proposal-modal">
        <div className="modal-head">
          <h2 className="card-title"><Send size={16} /> Enviar al cliente · Propuesta {letter}</h2>
          <button className="icon-btn" onClick={onClose} title="Cerrar"><X size={16} /></button>
        </div>
        {done ? (
          <>
          <p className="hint ok"><Check size={14} /> Propuesta {letter} guardada: {done.items.length} publicaciones marcadas como «esperando al cliente». Cuando conteste, pulsa «Apuntar respuesta».</p>
          {manual && <div className="field"><label>Copia este texto (Ctrl+A, Ctrl+C)</label><textarea rows={10} readOnly value={manual} onFocus={(e) => e.target.select()} autoFocus /></div>}
          </>
        ) : (
          <>
            <div className="row between small">
              <span className="muted">Elige qué publicaciones enviar. Cada una llevará un código ({letter}1, {letter}2…) para que el cliente responda fácil.</span>
              <label className="check"><input type="checkbox" checked={onlyPending} onChange={(e) => setOnlyPending(e.target.checked)} /> Solo pendientes</label>
            </div>
            <div className="proposal-list">
              {shown.length === 0 && <p className="muted small">No hay publicaciones pendientes de aprobar. Quita «Solo pendientes» para ver todas.</p>}
              {shown.map((p) => (
                <label key={p.id} className="proposal-row">
                  <input type="checkbox" checked={sel.includes(p.id)} onChange={(e) => setSel((s) => (e.target.checked ? [...s, p.id] : s.filter((x) => x !== p.id)))} />
                  <span className="grow clamp1">{postTitle(p)}</span>
                  <span className="row gap-xs muted small nowrap">{p.platforms.map((pid) => <PlatformIcon key={pid} id={pid} size={12} />)} {whenText(p.scheduledAt)}</span>
                  <ApprovalBadge post={p} short />
                </label>
              ))}
            </div>
            <div className="field"><label>Mensaje para el cliente</label><textarea rows={2} value={intro} onChange={(e) => setIntro(e.target.value)} /></div>
          </>
        )}
        <div className="modal-foot">
          <span className="muted small">{chosen.length} seleccionada{chosen.length === 1 ? '' : 's'}</span>
          <div className="row gap-xs wrap">
            <button className="btn" disabled={!chosen.length && !done} onClick={copy}>{busy === 'copied' ? <Check size={15} /> : <BrandIcon id="whatsapp" size={16} />} Copiar texto (WhatsApp, correo)</button>
            <button className="btn primary" disabled={(!chosen.length && !done) || busy === 'pdf'} onClick={pdf}>{busy === 'pdf' ? <Loader2 size={15} className="spin" /> : <FileDown size={15} />} Guardar PDF</button>
          </div>
        </div>
      </div>
    </div>
  );
}
