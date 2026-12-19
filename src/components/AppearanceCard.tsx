// Ajustes → Apariencia y accesibilidad: tema, color, tamaño, densidad, movimiento, contraste y letra, con vista previa.
import { useEffect, useState } from 'react';
import { Accessibility, Check, Palette, RotateCcw } from 'lucide-react';
import { useApp } from '../lib/state';
import { ACCENTS, DEFAULT_APPEARANCE, SCALES, contrast, type Appearance } from '../lib/appearance';
import { loc } from '../i18n';

function Seg<T extends string | number>({ value, options, onChange, label }: { value: T; options: { v: T; t: string }[]; onChange(v: T): void; label: string }) {
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={String(o.v)} role="radio" aria-checked={value === o.v} className={value === o.v ? 'on' : ''} onClick={() => onChange(o.v)}>{o.t}</button>
      ))}
    </div>
  );
}

export function AppearanceCard() {
  const { settings, setSettings, project } = useApp();
  const a = { ...DEFAULT_APPEARANCE, ...(settings.appearance ?? {}) };
  const set = (patch: Partial<Appearance>) => setSettings({ ...settings, appearance: { ...(settings.appearance ?? {}), ...patch } });
  const custom = a.accent !== 'project' && !ACCENTS.some((x) => x.hex === a.accent);
  // Contraste real del color de acento sobre el panel (se lee de lo aplicado).
  const [ratio, setRatio] = useState<number | null>(null);
  useEffect(() => {
    const t = window.setTimeout(() => {
      const cs = getComputedStyle(document.documentElement);
      const panel = cs.getPropertyValue('--panel').trim(), text = cs.getPropertyValue('--accent-text').trim();
      setRatio(/^#/.test(panel) && /^#/.test(text) ? contrast(text, panel) : null);
    }, 60);
    return () => clearTimeout(t);
  }, [settings.theme, settings.appearance, project.color]);

  return (
    <section className="card appearance-card">
      <div className="card-head">
        <h2 className="card-title"><Palette size={15} /> Apariencia y accesibilidad</h2>
        {settings.appearance && Object.keys(settings.appearance).length > 0 && (
          <button className="btn sm ghost" onClick={() => setSettings({ ...settings, appearance: {} })}><RotateCcw size={13} /> Restablecer</button>
        )}
      </div>

      <div className="appear-grid">
        <div className="appear-controls">
          <div className="field">
            <label>Tema</label>
            <Seg label="Tema" value={settings.theme} onChange={(theme) => setSettings({ ...settings, theme })}
              options={[{ v: 'dark', t: 'Oscuro' }, { v: 'light', t: 'Claro' }, { v: 'system', t: 'Como Windows' }]} />
          </div>

          <div className="field">
            <label>Color de acento</label>
            <div className="accent-swatches" role="radiogroup" aria-label="Color de acento">
              {ACCENTS.map((c) => (
                <button key={c.id} role="radio" aria-checked={a.accent === c.hex} aria-label={c.name} title={c.name}
                  className={'accent-sw' + (a.accent === c.hex ? ' on' : '')} style={{ background: c.hex }} onClick={() => set({ accent: c.hex })}>
                  {a.accent === c.hex && <Check size={14} />}
                </button>
              ))}
              <button role="radio" aria-checked={a.accent === 'project'} title={`Color del proyecto activo (${project.name})`} aria-label="Color del proyecto"
                className={'accent-sw project' + (a.accent === 'project' ? ' on' : '')} style={{ background: project.color }} onClick={() => set({ accent: 'project' })}>
                {a.accent === 'project' ? <Check size={14} /> : <span aria-hidden>P</span>}
              </button>
              <label className={'accent-sw custom' + (custom ? ' on' : '')} title="Otro color" style={custom ? { background: a.accent } : undefined}>
                <input type="color" aria-label="Elegir otro color" value={custom ? a.accent : '#7c5cff'} onChange={(e) => set({ accent: e.target.value })} />
                {custom ? <Check size={14} /> : <span aria-hidden>+</span>}
              </label>
            </div>
            <p className="muted small">«P» usa el color de cada proyecto: así sabes en cuál estás de un vistazo. El tono se ajusta solo para que se lea bien.</p>
          </div>

          <div className="field">
            <label>Tamaño de la interfaz</label>
            <Seg label="Tamaño de la interfaz" value={a.scale} onChange={(scale) => set({ scale })}
              options={SCALES.map((v) => ({ v, t: `${Math.round(v * 100)} %` }))} />
          </div>

          <div className="appear-row">
            <div className="field">
              <label>Densidad</label>
              <Seg label="Densidad" value={a.density} onChange={(density) => set({ density })} options={[{ v: 'comfortable', t: 'Cómoda' }, { v: 'compact', t: 'Compacta' }]} />
            </div>
            <div className="field">
              <label>Letra</label>
              <Seg label="Letra" value={a.font} onChange={(font) => set({ font })} options={[{ v: 'system', t: 'Estándar' }, { v: 'legible', t: 'Muy legible' }]} />
            </div>
          </div>

          <div className="appear-row">
            <div className="field">
              <label>Animaciones</label>
              <Seg label="Animaciones" value={a.motion} onChange={(motion) => set({ motion })} options={[{ v: 'system', t: 'Como Windows' }, { v: 'reduce', t: 'Reducir' }]} />
            </div>
            <div className="field">
              <label>Contraste</label>
              <Seg label="Contraste" value={a.contrast} onChange={(c) => set({ contrast: c })} options={[{ v: 'normal', t: 'Normal' }, { v: 'more', t: 'Más contraste' }]} />
            </div>
          </div>
        </div>

        <div className="appear-preview" aria-hidden>
          <div className="ap-head"><span className="ap-dot" /> Vista previa</div>
          <div className="ap-card">
            <b>Lanzamiento de primavera</b>
            <span className="muted small">Programada · martes 10:00</span>
            <div className="chips"><span className="chip on">Instagram</span><span className="chip">TikTok</span></div>
            <div className="goal-track"><i style={{ width: '64%', background: 'var(--accent)' }} /></div>
            <div className="row gap">
              <span className="btn primary sm">Publicar</span>
              <span className="btn sm">Borrador</span>
              <span className="link-btn">Ver resultados</span>
            </div>
          </div>
          {ratio != null && (
            <p className={'small ' + (ratio >= 4.5 ? 'ok' : 'error')}>
              Contraste del texto de acento: {ratio.toLocaleString(loc(), { maximumFractionDigits: 1 })}:1 {ratio >= 7 ? '(AAA)' : ratio >= 4.5 ? '(AA)' : ''}
            </p>
          )}
        </div>
      </div>
      <p className="muted small"><Accessibility size={13} /> Si en Windows tienes activado «Contraste» o has quitado los efectos de animación, la app lo respeta sola. Atajos: <kbd>Ctrl</kbd>+<kbd>K</kbd> busca, <kbd>Tab</kbd> recorre los botones y <kbd>Esc</kbd> cierra las ventanas.</p>
    </section>
  );
}
