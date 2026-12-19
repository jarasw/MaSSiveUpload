import { useState } from 'react';
import { Camera, ChevronDown, Download, Image as ImageIcon, ImagePlus, Loader2, Palette, Plus, Sparkles, Trash2, UserRoundCheck, Users, Wand2 } from 'lucide-react';
import { CoverStudio } from '../components/CoverStudio';
import { projectLogo } from '../components/ProjectSwitcher';
import { ViewTabs } from '../components/ViewTabs';
import { fileToMedia } from '../lib/media';
import { applyBrandFill, brandFillPrompt } from '../lib/brand';
import { useApp, PROJECT_COLORS } from '../lib/state';
import { PLATFORMS, PLATFORM_ORDER } from '../data/platforms';
import { PlatformIcon } from '../components/PlatformIcon';
import { TagInput } from '../components/TagInput';
import { useClaudeTask } from '../lib/claude';
import { uid } from '../lib/media';
import { ProfileView } from './ProfileView';
import { AccountsTab } from '../components/AccountsTab';
import { ClientTab } from '../components/ClientTab';
import type { MediaItem, Project } from '../lib/types';

/** Proyecto: Marca, Redes y cuentas, y Cliente. La portada es la cabecera ancha; el logo, el círculo de encima. */
export function ProjectView() {
  const { view } = useApp();
  return (
    <div className="page">
      <ProjectHero />
      <ViewTabs tabs={[
        { id: 'brand', label: 'Marca', icon: Palette },
        { id: 'networks', label: 'Redes y cuentas', icon: Users },
        { id: 'client', label: 'Cliente', icon: UserRoundCheck },
      ]} />
      {view === 'brand' && <BrandTab />}
      {view === 'networks' && (
        <div className="stack">
          <AccountsTab />
          <section className="sub-section">
            <h2 className="section-title">Perfil público</h2>
            <ProfileView embedded />
          </section>
        </div>
      )}
      {view === 'client' && <ClientTab />}
    </div>
  );
}

function ProjectHero() {
  const { project, exportProject, saveProject } = useApp();
  const [studio, setStudio] = useState(false);
  const logo = projectLogo(project);
  const setCover = async (f?: File) => { if (f) { const cover = await fileToMedia(f); saveProject((p) => ({ ...p, cover })); } };
  const setLogo = async (f?: File) => { if (f) { const avatar = await fileToMedia(f); saveProject((p) => ({ ...p, profile: { ...p.profile, avatar } })); } };
  const download = () => {
    const blob = new Blob([JSON.stringify(exportProject(), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${project.name.replace(/[\\/:*?"<>|]/g, '')}.msu-project.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  return (
    <header className="phero">
      <div className={'phero-cover' + (project.cover ? '' : ' empty')}
        style={project.cover ? { backgroundImage: `url("${project.cover.url}")` } : { ['--c1' as string]: project.color, ['--c2' as string]: project.palette?.[1] ?? '#131D33' }}>
        <span className="phero-tag"><ImageIcon size={13} /> Portada</span>
        <div className="phero-actions">
          <label className="btn sm glass"><ImagePlus size={14} /> {project.cover ? 'Cambiar' : 'Subir portada'}<input type="file" accept="image/*" hidden onChange={(e) => { setCover(e.target.files?.[0]); e.target.value = ''; }} /></label>
          <button className="btn sm glass" onClick={() => setStudio(true)}><Wand2 size={14} /> Con Claude</button>
          {project.cover && <button className="btn sm glass" title="Quitar portada" onClick={() => saveProject((p) => ({ ...p, cover: null }))}><Trash2 size={14} /></button>}
        </div>
      </div>
      <div className="phero-body">
        <label className="phero-logo" title={logo ? 'Cambiar logo' : 'Subir logo'} style={{ background: project.color }}>
          {logo ? <img src={logo} alt="Logo" /> : <span>{project.name.slice(0, 1).toUpperCase()}</span>}
          <span className="phero-logo-edit"><Camera size={16} />{logo ? 'Cambiar' : 'Logo'}</span>
          <input type="file" accept="image/*" hidden onChange={(e) => { setLogo(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
        <div className="grow phero-name">
          <h1>{project.name}</h1>
          <p className="muted small">{project.niche || 'Todo lo que guardes aquí lo recuerda Claude en cada consulta.'}</p>
        </div>
        <button className="btn sm ghost" onClick={download} title="Copia de seguridad o para pasarlo a otro equipo"><Download size={14} /> Exportar</button>
      </div>
      {studio && (
        <CoverStudio title="Portada del proyecto" format="banner" texts={[{ label: 'Título', value: project.name }, { label: 'Lema', value: '' }]}
          brief={[project.niche, project.visualStyle].filter(Boolean).join('. ').slice(0, 400)} onClose={() => setStudio(false)}
          onDone={(items) => items[0] && saveProject((p) => ({ ...p, cover: items[0] }))} />
      )}
    </header>
  );
}

function BrandTab() {
  const { project, saveProject, projects, deleteProject } = useApp();
  const fill = useClaudeTask();
  const [confirmDel, setConfirmDel] = useState(false);
  const set = (patch: Partial<Project>) => saveProject((p) => ({ ...p, ...patch }));

  const autofill = async () => {
    const txt = await fill.run(brandFillPrompt(project), { model: 'sonnet', web: false }).catch(() => '');
    if (txt) saveProject((p) => applyBrandFill(p, txt));
  };

  return (
    <div className="project-grid">
      <div className="stack">
        <section className="card">
          <div className="card-head">
            <h2>Sobre el proyecto</h2>
            <button className="btn sm primary" onClick={autofill} disabled={!project.niche.trim() || fill.status === 'running'} title={project.niche ? 'Rellena lo que falte a partir del nicho' : 'Escribe primero el nicho'}>
              {fill.status === 'running' ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} />} Completar con Claude
            </button>
          </div>
          {fill.error && <p className="hint error">{fill.error}</p>}
          <div className="row gap wrap">
            <div className="field grow"><label>Nombre del proyecto</label><input value={project.name} onChange={(e) => set({ name: e.target.value })} /></div>
            <div className="field">
              <label>Color</label>
              <div className="colors">{PROJECT_COLORS.map((c) => <button key={c} className={'color' + (project.color === c ? ' on' : '')} style={{ background: c }} onClick={() => set({ color: c })} aria-label={c} />)}</div>
            </div>
          </div>
          <div className="field"><label>Nicho / temática</label><input value={project.niche} onChange={(e) => set({ niche: e.target.value })} placeholder="Ej.: recetas saludables en menos de 15 minutos para gente que trabaja" /></div>
          <div className="field"><label>Público objetivo</label><textarea rows={2} value={project.audience} onChange={(e) => set({ audience: e.target.value })} placeholder="Edad, situación, problemas, qué buscan…" /></div>
          <div className="row gap wrap">
            <div className="field grow"><label>Tono de voz</label><input value={project.tone} onChange={(e) => set({ tone: e.target.value })} placeholder="Ej.: cercano, con humor, sin tecnicismos" /></div>
            <div className="field grow"><label>Objetivos</label><input value={project.goals} onChange={(e) => set({ goals: e.target.value })} placeholder="Ej.: 10 mil seguidores en IG, 20 clientes al mes…" /></div>
          </div>
          <div className="field"><label>Palabras clave SEO <span className="muted small">· el indicador SEO las detecta en tus textos</span></label><TagInput tags={project.keywords} onChange={(keywords) => set({ keywords })} placeholder="Enter o coma para añadir" /></div>
        </section>

        <section className="card">
          <h2 className="card-title">Identidad visual</h2>
          <div className="ident-grid">
            <IdentSlot kind="logo" value={project.profile.avatar} color={project.color} name={project.name}
              onChange={(avatar) => saveProject((p) => ({ ...p, profile: { ...p.profile, avatar } }))} />
            <IdentSlot kind="cover" value={project.cover ?? null} color={project.color} name={project.name}
              onChange={(cover) => saveProject((p) => ({ ...p, cover }))} />
          </div>
          <div className="field">
            <label>Colores de marca <span className="muted small">· los usa Claude en las portadas</span></label>
            <div className="palette-edit">
              {(project.palette ?? []).map((c, i) => (
                <span key={i} className="swatch">
                  <input type="color" value={c} onChange={(e) => set({ palette: (project.palette ?? []).map((x, j) => (j === i ? e.target.value : x)) })} />
                  <button className="swatch-x" onClick={() => set({ palette: (project.palette ?? []).filter((_, j) => j !== i) })} aria-label="Quitar color">×</button>
                </span>
              ))}
              <button className="btn sm" onClick={() => set({ palette: [...(project.palette ?? []), '#ffffff'] })}><Plus size={13} /> Color</button>
            </div>
          </div>
          <div className="field"><label>Tipografías y estilo visual</label><textarea rows={2} value={project.visualStyle ?? ''} onChange={(e) => set({ visualStyle: e.target.value })} placeholder="Ej.: titulares en Archivo condensada en mayúsculas, texto en Lexend; semitonos; fondos oscuros…" /></div>
        </section>

        <details className="card more-card">
          <summary>
            <span className="grow"><b>Más detalles para Claude</b><span className="muted small"> · llamadas a la acción, idioma, qué evitar, referentes, contexto y hashtags</span></span>
            <ChevronDown size={16} className="more-chev" />
          </summary>
          <div className="row gap wrap">
            <div className="field grow"><label>Llamadas a la acción</label><input value={project.cta} onChange={(e) => set({ cta: e.target.value })} placeholder="Guárdalo, link en bio, comenta…" /></div>
            <div className="field grow"><label>Idioma</label><input value={project.language} onChange={(e) => set({ language: e.target.value })} /></div>
          </div>
          <div className="field"><label>Evitar</label><input value={project.avoid} onChange={(e) => set({ avoid: e.target.value })} placeholder="Temas, palabras o estilos que no encajan" /></div>
          <div className="field"><label>Referentes</label><input value={project.references} onChange={(e) => set({ references: e.target.value })} placeholder="@cuentas o marcas que te inspiran" /></div>
          <div className="field"><label>Hashtags de marca</label><TagInput tags={project.hashtags} onChange={(hashtags) => set({ hashtags })} placeholder="sin #" /></div>
          <div className="field"><label>Contexto editorial <span className="muted small">· pega aquí tu documento de marca o estrategia</span></label><textarea rows={6} value={project.brief ?? ''} onChange={(e) => set({ brief: e.target.value })} placeholder="Lo que Claude debe saber siempre: premisa, objetivos, canales, reglas…" /></div>
        </details>
      </div>

      <div>
        <section className="card">
          <h2 className="card-title">Pilares de contenido</h2>
          <p className="muted small">Los temas en los que se basa tu contenido. Cada publicación puede llevar uno y el calendario los colorea para ver si estás equilibrado.</p>
          <div className="pillars">
            {project.pillars.map((pl) => (
              <div className="pillar-row" key={pl.id}>
                <input type="color" aria-label={`Color de ${pl.name}`} value={pl.color} onChange={(e) => set({ pillars: project.pillars.map((x) => (x.id === pl.id ? { ...x, color: e.target.value } : x)) })} />
                <input aria-label="Nombre del pilar" value={pl.name} onChange={(e) => set({ pillars: project.pillars.map((x) => (x.id === pl.id ? { ...x, name: e.target.value } : x)) })} />
                <button className="icon-btn danger" title="Quitar pilar" aria-label="Quitar pilar" onClick={() => set({ pillars: project.pillars.filter((x) => x.id !== pl.id) })}><Trash2 size={14} /></button>
              </div>
            ))}
            <button className="btn sm" onClick={() => set({ pillars: [...project.pillars, { id: uid(), name: 'Nuevo pilar', color: PROJECT_COLORS[project.pillars.length % PROJECT_COLORS.length] }] })}><Plus size={14} /> Añadir pilar</button>
          </div>
        </section>

        <section className="card">
          <h2 className="card-title">Objetivo semanal</h2>
          <p className="muted small">Publicaciones por semana. Lo verás en Inicio y en el calendario.</p>
          <div className="freq">
            {PLATFORM_ORDER.map((pid) => (
              <label key={pid} className="freq-row">
                <PlatformIcon id={pid} size={18} /> {PLATFORMS[pid].name}
                <input type="number" min={0} max={30} value={project.frequency[pid] ?? 0} onChange={(e) => set({ frequency: { ...project.frequency, [pid]: Math.max(0, Number(e.target.value) || 0) } })} />
              </label>
            ))}
          </div>
        </section>

        {projects.length > 1 && (
          <section className="card">
            <h2 className="card-title">Eliminar proyecto</h2>
            <p className="muted small">El proyecto va a la papelera con sus publicaciones, ideas y sesiones de redes. Puedes recuperarlo durante 30 días desde Ajustes → Copias y papelera.</p>
            {confirmDel ? (
              <div className="row gap"><button className="btn danger sm" onClick={() => deleteProject(project.id)}>Sí, mover «{project.name}» a la papelera</button><button className="btn sm" onClick={() => setConfirmDel(false)}>Cancelar</button></div>
            ) : <button className="btn sm" onClick={() => setConfirmDel(true)}><Trash2 size={14} /> Eliminar…</button>}
          </section>
        )}
      </div>
    </div>
  );
}


const IDENT = {
  logo: { title: 'Logo', hint: 'Cuadrado, mín. 400×400. Es el icono del proyecto en la app y la foto de perfil en las vistas previas.' },
  cover: { title: 'Portada', hint: 'Horizontal, p. ej. 1600×500. Es la cabecera del proyecto en Inicio y aquí, y la cabecera en redes si no pones otra.' },
};

/** Logo y portada, cada uno con su forma real para que no se confundan. */
function IdentSlot({ kind, value, onChange, color, name }: { kind: 'logo' | 'cover'; value: MediaItem | null; onChange(m: MediaItem | null): void; color: string; name: string }) {
  const id = `ident-${kind}`;
  return (
    <div className={'ident ' + kind}>
      <label htmlFor={id} className="ident-img" style={kind === 'logo' ? { background: color } : { ['--c1' as string]: color }}>
        {value ? <img src={value.url} alt="" /> : kind === 'logo' ? <span>{name.slice(0, 1).toUpperCase()}</span> : <ImagePlus size={22} />}
      </label>
      <div className="ident-text">
        <b>{IDENT[kind].title}</b>
        <p className="muted small">{value ? `${value.width}×${value.height}` : IDENT[kind].hint}</p>
        <div className="row gap-xs">
          <label htmlFor={id} className="btn sm">{value ? 'Cambiar' : 'Subir'}</label>
          {value && <button className="icon-btn danger" title={`Quitar ${IDENT[kind].title.toLowerCase()}`} onClick={() => onChange(null)}><Trash2 size={14} /></button>}
        </div>
        <input id={id} type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onChange(await fileToMedia(f)); }} />
      </div>
    </div>
  );
}
