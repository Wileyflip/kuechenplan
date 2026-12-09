/* Küchen-App · dialogs.js – gemeinsames Verhalten aller Fenster (.modal)
   - Zurück-Geste / Zurück-Taste (Android, Browser) schließt das oberste Fenster
   - Seite dahinter scrollt nicht mit
   - Handy-Tastatur: das Fenster bleibt im sichtbaren Bereich, das Eingabefeld wird sichtbar gescrollt
   Die Fenster selbst öffnen/schließen weiter über `hidden` – dieses Modul beobachtet das nur. */
import { $$ } from './util.js';

const stack = [];        // offene Fenster, oberstes zuletzt
let closeTopFn = null;

function syncHistory(opened, closed) {
  const st = history.state || {};
  if (opened.length && closed.length) {
    // Fenster gewechselt: Verlaufseintrag ersetzen statt zurück + neu (das würde sich überholen)
    history.replaceState({ ...st, modal: opened[opened.length - 1] }, '');
    return;
  }
  for (const id of opened) { history.pushState({ ...(history.state || {}), modal: id }, ''); }
  for (const id of closed) { if (history.state && history.state.modal === id) { history.back(); } }
}

function onChange(mutations) {
  const opened = [], closed = [];
  for (const m of mutations) {
    const el = m.target, id = el.id, i = stack.indexOf(id);
    if (!el.hidden && i < 0) { stack.push(id); opened.push(id); el.scrollTop = 0; }
    else if (el.hidden && i >= 0) { stack.splice(i, 1); closed.push(id); }
  }
  if (!opened.length && !closed.length) { return; }
  document.documentElement.classList.toggle('modal-open', stack.length > 0);
  syncHistory(opened, closed);
}

function fitToVisibleArea() {
  const vv = window.visualViewport;
  if (!vv) { return; }
  const root = document.documentElement.style;
  root.setProperty('--vv-h', `${Math.round(vv.height)}px`);
  root.setProperty('--vv-top', `${Math.round(vv.offsetTop)}px`);
}

export function initDialogs(closeTop) {
  closeTopFn = closeTop;
  const mo = new MutationObserver(onChange);
  for (const el of $$('.modal')) { mo.observe(el, { attributes: true, attributeFilter: ['hidden'] }); }
  window.addEventListener('popstate', () => {
    if (!stack.length) { return; }
    const top = stack[stack.length - 1];
    if (history.state && history.state.modal === top) { return; }
    closeTopFn();   // schließt wie die Esc-Taste (inkl. Aufräumen im jeweiligen Fenster)
  });
  if (window.visualViewport) {
    visualViewport.addEventListener('resize', fitToVisibleArea);
    visualViewport.addEventListener('scroll', fitToVisibleArea);
    fitToVisibleArea();
  }
  // Eingabefeld in einem Fenster antippen: nach dem Einblenden der Tastatur sichtbar scrollen
  document.addEventListener('focusin', (e) => {
    const t = e.target;
    if (!stack.length || !t.closest || !t.closest('.modal') || !t.matches('input, textarea, select')) { return; }
    setTimeout(() => { t.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 320);
  });
}
