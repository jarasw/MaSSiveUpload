// Capa de accesibilidad común a toda la app (sin tocar cada pantalla):
// - Une cada etiqueta de un campo (.field > label) con su control, para lectores de pantalla y clic en la etiqueta.
// - Convierte las ventanas (.modal-back > .modal) en diálogos reales: rol, título, foco dentro, Tab que no se escapa,
//   Esc para cerrar (con las mismas condiciones que un clic fuera) y vuelta del foco a donde estabas.
let seq = 0;
const newId = (p: string) => `${p}-${(++seq).toString(36)}`;
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

function labelFields(root: ParentNode) {
  root.querySelectorAll<HTMLElement>('.field').forEach((f) => {
    const label = f.querySelector<HTMLLabelElement>(':scope > label');
    if (!label || label.htmlFor || label.querySelector('input, select, textarea')) return;
    const ctl = f.querySelector<HTMLElement>('input:not([type="hidden"]), select, textarea');
    if (!ctl || ctl.getAttribute('aria-label')) return;
    if (!ctl.id) ctl.id = newId('fld');
    label.htmlFor = ctl.id;
  });
}

const opened = new Map<HTMLElement, Element | null>();
const visible = (el: HTMLElement) => el.offsetParent !== null || el === document.activeElement;
const focusables = (m: HTMLElement) => [...m.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(visible);
const topDialog = () => [...document.querySelectorAll<HTMLElement>('.modal-back')].pop() ?? null;

function setupDialogs() {
  document.querySelectorAll<HTMLElement>('.modal-back').forEach((back) => {
    const modal = back.querySelector<HTMLElement>(':scope > .modal, :scope > div');
    if (!modal || opened.has(back)) return;
    opened.set(back, document.activeElement);
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    const title = modal.querySelector<HTMLElement>('h1, h2, h3');
    if (title && !modal.hasAttribute('aria-labelledby')) {
      if (!title.id) title.id = newId('dlg');
      modal.setAttribute('aria-labelledby', title.id);
    }
    if (!modal.contains(document.activeElement)) {
      const first = modal.querySelector<HTMLElement>('[autofocus], input:not([type="hidden"]):not([disabled]), textarea, select') ?? focusables(modal)[0];
      if (!first) modal.tabIndex = -1;
      (first ?? modal).focus({ preventScroll: true });
    }
  });
  for (const [back, prev] of opened) {
    if (back.isConnected) continue;
    opened.delete(back);
    if (prev instanceof HTMLElement && prev.isConnected && !topDialog()) prev.focus({ preventScroll: true });
  }
}

function onKey(e: KeyboardEvent) {
  const back = topDialog();
  if (!back) return;
  if (e.key === 'Escape' && !e.defaultPrevented) {
    // El mismo camino que un clic en el fondo: respeta «no cerrar mientras trabaja».
    back.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    e.preventDefault();
  } else if (e.key === 'Tab') {
    const list = focusables(back);
    if (!list.length) return;
    const first = list[0], last = list[list.length - 1];
    const inside = back.contains(document.activeElement);
    if (e.shiftKey && (document.activeElement === first || !inside)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (document.activeElement === last || !inside)) { e.preventDefault(); first.focus(); }
  }
}

let started = false;
export function startA11y() {
  if (started || typeof document === 'undefined') return;
  started = true;
  let queued = false;
  const run = () => { queued = false; labelFields(document); setupDialogs(); };
  new MutationObserver(() => { if (!queued) { queued = true; setTimeout(run, 0); } })
    .observe(document.body, { childList: true, subtree: true });
  document.addEventListener('keydown', onKey);
  run();
}
