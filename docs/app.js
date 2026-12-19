// MaSSive Upload: página de descarga.
// 1) Enlace directo al instalador de la última versión publicada (con su número y tamaño).
// 2) Pestañas de capturas accesibles (flechas, Inicio y Fin).
const REPO = 'jarasw/MaSSiveUpload';

async function latestRelease() {
  try {
    const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' } });
    if (!r.ok) return;
    const rel = await r.json();
    const exe = rel.assets.find((a) => /Setup.*\.exe$/i.test(a.name) && /\d/.test(a.name)) || rel.assets.find((a) => /\.exe$/i.test(a.name));
    if (!exe) return;
    const mb = Math.round(exe.size / 1048576);
    const date = new Date(rel.published_at).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
    for (const a of document.querySelectorAll('[data-download]')) a.href = exe.browser_download_url;
    for (const s of document.querySelectorAll('[data-version]')) s.textContent = `Versión ${rel.tag_name.replace(/^v/, '')}`;
    for (const s of document.querySelectorAll('[data-size]')) s.textContent = `${mb} MB`;
    for (const s of document.querySelectorAll('[data-date]')) s.textContent = `publicada el ${date}.`;
  } catch {
    // Sin conexión con la API: el enlace por defecto ya lleva a la última versión.
  }
}

function tabs() {
  const list = document.querySelector('[role="tablist"]');
  if (!list) return;
  const all = [...list.querySelectorAll('[role="tab"]')];
  const select = (tab, focus = true) => {
    for (const t of all) {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
    }
    if (focus) tab.focus();
  };
  list.addEventListener('click', (e) => { const t = e.target.closest('[role="tab"]'); if (t) select(t); });
  list.addEventListener('keydown', (e) => {
    const i = all.indexOf(document.activeElement);
    if (i < 0) return;
    const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: all.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    select(all[(next + all.length) % all.length]);
  });
}

const header = document.querySelector('.top');
addEventListener('scroll', () => header.classList.toggle('scrolled', scrollY > 8), { passive: true });
tabs();
latestRelease();
