/* Küchen-App · cook.js – Mengen & Kochmodus */
import { $, $$, LS, esc, firstIndex, ico, setClass, store, toast, todayISO } from './util.js';
import { catLabel, cookedOn, household, isFav, state } from './state.js';
import { bi, renderBook, renderToday } from './views.js';
import { closeTimerPanel } from './timers.js';

/* =========================================================
   Mengen formatieren
   ========================================================= */
export function fmtNum(x, unit) {
  if (/^(g|kg|ml|l|cl)$/i.test(unit || '')) {
    const v = x >= 100 ? Math.round(x / 5) * 5 : x >= 10 ? Math.round(x) : Math.round(x * 10) / 10;
    return String(v).replace('.', ',');
  }
  const whole = Math.floor(x + 1e-9);
  const frac = x - whole;
  const opts = [[0, ''], [0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾'], [1, '']];
  let best = opts[0];
  opts.forEach(o => { if (Math.abs(frac - o[0]) < Math.abs(frac - best[0])) { best = o; } });
  const w = whole + (best[0] === 1 ? 1 : 0);
  const sym = best[0] === 1 ? '' : best[1];
  if (!w && !sym) { return String(Math.round(x * 10) / 10).replace('.', ','); }
  return (w ? String(w) : '') + sym;
}
export function fmtDec(x) { return String(Math.round(x * 10) / 10).replace('.', ','); }
function qtyText(ing, f) {
  if (ing.amount == null) { return ing.unit || ''; }
  const n = fmtNum(ing.amount * f, ing.unit);
  return ing.unit ? `${n} ${ing.unit}` : n;
}
/* „2 Portionen“, mit Faktor umgerechnet („3 Portionen“) */
export function servingsText(r, f) {
  if (!r || !r.servings) { return ''; }
  const n = r.servings * (f || 1);
  return fmtNum(n, '') + (Math.abs(n - 1) < 1e-9 ? ' Portion' : ' Portionen');
}
function fmtFactor(f) { return `${String(f).replace('.', ',')}×`; }
function shortTitle(t) { return t.length > 26 ? `${t.slice(0, 24).replace(/\s+$/, '')}…` : t; }

/* =========================================================
   Kochmodus
   ========================================================= */
const TIME_RE = /(\d+(?:[.,]\d+)?)(?:\s*(?:–|-|bis)\s*(\d+(?:[.,]\d+)?))?\s*(Minuten|Min\.?|Stunden|Stunde|Std\.?)(?![A-Za-zÄÖÜäöüß])/gi;
function linkTimes(text, r, i) {
  return esc(text).replace(TIME_RE, (m, a, b, u) => {
    let v = parseFloat(a.replace(',', '.'));
    if (/^(std|stunde)/i.test(u)) { v = v * 60; }
    const label = `${shortTitle(r.title)} · Schritt ${i + 1}`;
    return `<button class="time-link" data-action="step-timer" aria-label="Timer für ${m} starten" data-min="${v}" data-label="${esc(label)}">${ico('timer')}${m}</button>`;
  });
}

function getProgress(id) {
  const all = store.get(LS.progress, {}) || {};
  const p = all[id];
  if (p && p.date === todayISO()) { return p; }
  return { date: todayISO(), ing: [], steps: [], factor: (p && p.factor) || 1 };
}
function saveProgress(id, p) {
  const all = store.get(LS.progress, {}) || {};
  const t = todayISO();
  Object.keys(all).forEach(k => { if (!all[k] || all[k].date !== t) { delete all[k]; } });
  all[id] = p;
  store.set(LS.progress, all);
}
function cur() { return state.recipes[state.cookId]; }

export function openCook(id) {
  const r = state.recipes[id];
  if (!r) { toast('Rezept nicht gefunden'); return; }
  closeTimerPanel();
  state.cookId = id;
  const fav = isFav(id);
  const el = $('#cook');
  el.innerHTML =
    `<div class="cook-head">
      <button class="btn back" data-action="cook-close">${bi('chevL', 'Zurück')}</button>
      <div class="cook-title"><div class="eyebrow">${esc(catLabel(r.category))}${r.prepTime ? ` · ${ico('clock')} ${r.prepTime} Min.` : ''}${r.servings ? ` · ${ico('users')} ${servingsText(r)}` : ''}${!state.currentIds[id] ? ' · Archiv' : ''}</div><h2 title="${esc(r.title)}">${esc(r.title)}</h2></div>
      <div class="cook-actions">
        <button class="fav${fav ? ' on' : ''}" data-action="fav" data-id="${esc(id)}" aria-pressed="${fav}" aria-label="Favorit">${bi('star')}</button>
        <button class="btn soft" data-action="rec-edit" aria-label="Rezept bearbeiten" title="Rezept bearbeiten" data-id="${esc(id)}"><span class="bi">${ico('edit')}<span class="hide-sm">Bearbeiten</span></span></button>
        <button class="btn soft" data-action="cook-reset" aria-label="Häkchen zurücksetzen" title="Häkchen zurücksetzen"><span class="bi">${ico('undo')}<span class="hide-sm">Zurücksetzen</span></span></button>
        <button class="btn primary" id="cookDoneBtn" data-action="cook-done" aria-label="Heute gekocht" title="Heute gekocht"></button>
      </div>
    </div>
    <div class="cook-body"><div class="cook-col cook-ing"><div class="col-head"><h3>Zutaten</h3><div class="seg" role="group" aria-label="Portionen">${[1, 1.5, 2].map(f => `<button data-action="factor" data-f="${f}">${fmtFactor(f)}</button>`).join('')}</div></div><div class="factor-note" id="factorNote"></div><ul class="ing-list" id="ingList"></ul><div class="col-foot" id="ingCount"></div></div><div class="cook-col cook-steps"><div class="col-head"><h3>Zubereitung</h3><span class="muted" id="stepCount"></span></div><ol class="step-list" id="stepList"></ol><div id="stepFinish"></div></div></div>`;
  el.hidden = false;
  document.body.classList.add('cook-open');
  renderCookIngredients(); renderCookSteps(); updateCookDone();
  $$('.cook-col', el).forEach(c => { c.scrollTop = 0; });
  if (!(history.state && history.state.cook)) { history.pushState({ cook: true }, ''); }
}
export function hideCook() {
  state.cookId = null;
  const el = $('#cook');
  el.hidden = true; el.innerHTML = '';
  document.body.classList.remove('cook-open');
}
export function closeCook() {
  if (history.state && history.state.cook) { history.back(); } else { hideCook(); }
}

function renderCookIngredients() {
  const r = cur(); if (!r) { return; }
  const p = getProgress(r.id);
  $('#ingList').innerHTML = r.ingredients.map((ing, i) => {
    const q = qtyText(ing, p.factor);
    const on = p.ing.includes(i);
    return `<li><button class="ing${on ? ' done' : ''}" data-action="ing" data-i="${i}" aria-pressed="${on}"><span class="bi start"><span class="box">${ico('check')}</span><span class="ing-text">${q ? `<span class="qty">${esc(q)}</span>` : ''}${esc(ing.name)}${ing.note ? ` <span class="note">(${esc(ing.note)})</span>` : ''}</span></span></button></li>`;
  }).join('') || '<li class="muted">Keine Zutaten hinterlegt.</li>';
  $$('#cook .seg button').forEach(b => {
    const active = +b.dataset.f === p.factor;
    setClass(b, 'active', active);
    b.setAttribute('aria-pressed', String(active));
  });
  const sv = servingsText(r, p.factor);
  const hhl = r.scaledFrom && household() && household().label;
  $('#factorNote').textContent = sv
    ? `Mengen für ${sv}${p.factor !== 1 ? ` (${fmtFactor(p.factor)})` : (hhl ? ` · ${hhl}` : '')}`
    : (p.factor !== 1 ? `Mengen auf ${fmtFactor(p.factor)} umgerechnet` : '');
  $('#ingCount').textContent = r.ingredients.length ? `${p.ing.length} von ${r.ingredients.length} bereitgelegt` : '';
}

function renderCookSteps() {
  const r = cur(); if (!r) { return; }
  const p = getProgress(r.id);
  const first = firstIndex(r.steps, (s, i) => p.steps.indexOf(i) < 0);
  $('#stepList').innerHTML = r.steps.map((s, i) => {
    const on = p.steps.includes(i);
    return `<li class="step${on ? ' done' : ''}${i === first ? ' current' : ''}" data-action="step" data-i="${i}" role="button" tabindex="0" aria-pressed="${on}"><span class="num">${on ? ico('check') : (i + 1)}</span><p>${linkTimes(s, r, i)}</p></li>`;
  }).join('') || '<li class="muted">Keine Schritte hinterlegt.</li>';
  $('#stepCount').textContent = r.steps.length ? `${p.steps.length} von ${r.steps.length} erledigt` : '';
  const all = r.steps.length && p.steps.length >= r.steps.length;
  const cookedToday = cookedOn(r.id, todayISO());
  $('#stepFinish').innerHTML = all
    ? `<div class="finish">${ico('check')} Fertig – guten Appetit!${cookedToday ? '' : `<br><button class="btn primary" data-action="cook-done">${bi('check', 'Als gekocht markieren')}</button>`}</div>`
    : '';
}

function updateCookDone() {
  const b = $('#cookDoneBtn');
  if (!b || !state.cookId) { return; }
  const on = cookedOn(state.cookId, todayISO());
  b.className = `btn ${on ? 'cooked' : 'primary'}`;
  b.innerHTML = bi('check', on ? '<span class="hide-sm">Heute </span>gekocht' : 'Gekocht');
  b.setAttribute('aria-pressed', on ? 'true' : 'false');
}

function toggleInList(list, v) {
  const i = list.indexOf(v);
  if (i >= 0) { list.splice(i, 1); return false; }
  list.push(v); return true;
}
export function toggleIng(i) {
  const r = cur();
  const p = getProgress(r.id);
  toggleInList(p.ing, i);saveProgress(r.id, p);renderCookIngredients();
}
export function toggleStep(i) {
  const r = cur();
  const p = getProgress(r.id);
  const added = toggleInList(p.steps, i);
  saveProgress(r.id, p);renderCookSteps();
  if (added) {
    const c = $('#stepList .step.current');
    const col = $('#cook .cook-steps');
    if (c && col && col.scrollHeight > col.clientHeight) {
      const top = c.offsetTop - 70;
      if (top > col.scrollTop + col.clientHeight - c.offsetHeight - 40 || top < col.scrollTop) { col.scrollTop = Math.max(0, top); }
    }
  }
}
export function setFactor(f) {
  const r = cur();
  const p = getProgress(r.id);
  p.factor = f;saveProgress(r.id, p);renderCookIngredients();
}
export function resetCook() {
  const r = cur();
  const p = getProgress(r.id);
  p.ing = [];p.steps = [];saveProgress(r.id, p);
  renderCookIngredients();renderCookSteps();toast('Häkchen zurückgesetzt');
}
export function toggleCooked() {
  const id = state.cookId;if (!id) { return; }
  const all = store.get(LS.cooked, {}) || {};
  const t = todayISO();
  const arr = all[id] || [];
  if (arr.includes(t)) {
    all[id] = arr.filter(x => x !== t);
    toast('Markierung entfernt');
  } else {
    all[id] = arr.concat([t]).slice(-60);
    toast('Als gekocht gespeichert ✓');
    const arch = store.get(LS.archive, {}) || {};
    if (!arch[id]) { arch[id] = { recipe: cur(), firstSeen: t, lastSeen: t }; store.set(LS.archive, arch); state.archive = arch; }
  }
  store.set(LS.cooked, all);
  updateCookDone();renderCookSteps();renderToday();renderBook();
}
