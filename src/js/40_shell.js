/* ==========================================================================
   画面の骨組み: 端末ごとの形式、ナビ、ルーティング
   ========================================================================== */
const t = (key, vars) => {
  const dict = I18N[S.settings.lang] || I18N.ja;
  let s = dict[key] ?? I18N.ja[key] ?? key;
  if (vars) s = s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
  return s;
};

/* 「3杯」「1 cup」「3 cups」 */
const cupsText = n => S.settings.lang === 'ja' ? `${n}杯` : `${n} ${n === 1 ? 'cup' : 'cups'}`;

function effectiveFormat() {
  const f = S.settings.format, w = window.innerWidth;
  if (f === 'phone' || w < 640) return 'phone';
  if (f === 'tablet') return 'tablet';
  if (f === 'desktop') return 'desktop';
  const touch = matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints > 1;
  return touch || w < 900 ? 'tablet' : 'desktop';
}
function applyFormat() {
  const fmt = effectiveFormat();
  const root = document.documentElement;
  const changed = root.dataset.format !== fmt;
  root.dataset.format = fmt;
  root.lang = S.settings.lang;
  applyFingerMode();
  return changed;
}

/* #records #graph #config #r-<id> #new #e-<id> #dup-<id> */
function parseHash() {
  const h = decodeURIComponent(location.hash.slice(1));
  if (h === 'graph') return {tab:'graph'};
  if (h === 'config') return {tab:'config'};
  if (h === 'new') return {tab:'records', form:'new'};
  if (h.startsWith('e-')) return {tab:'records', form:'edit', id:h.slice(2)};
  if (h.startsWith('dup-')) return {tab:'records', form:'dup', id:h.slice(4)};
  if (h.startsWith('r-')) return {tab:'records', rec:h.slice(2)};
  return {tab:'records'};
}
function go(hash) {
  if (location.hash.slice(1) === hash) render();
  else location.hash = hash;
}

let currentTab = null;

function backupOverdue() {
  const days = +S.settings.remindDays;
  if (!days || !realRecords().length) return false;
  const last = S.meta.lastFileBackupAt || S.meta.firstRunAt || Date.now();
  return Date.now() - last > days * 864e5;
}

function renderNav(route) {
  const tabs = [
    ['records', 'cup', 'nav.records'],
    ['graph', 'chart', 'nav.graph'],
    ['config', 'sliders', 'nav.config'],
  ];
  const dot = backupOverdue();
  $('#nav').innerHTML = `
    <a class="nav-brand" href="#records" aria-label="${esc(t('app.name'))}">
      <span class="nav-mark">${icon('bean', 24)}</span>
      <span class="nav-name">${esc(t('app.name'))}</span>
    </a>
    <a class="nav-add" href="#new" aria-label="${esc(t('nav.add'))}">${icon('plus', 22)}<span>${esc(t('nav.add'))}</span></a>
    <div class="nav-tabs" role="navigation" aria-label="${esc(t('nav.label'))}">
      ${tabs.map(([k, ic, lab]) => `<a class="nav-tab" href="#${k}"${route.tab === k ? ' aria-current="page"' : ''}>${icon(ic, 22)}<span>${esc(t(lab))}</span>${k === 'config' && dot ? '<i class="nav-dot"></i>' : ''}</a>`).join('')}
    </div>
    <div class="nav-foot" id="navFoot">${cloudBadgeHTML()}</div>`;
}

function cloudBadgeHTML() {
  const st = Cloud.state;
  const key = st === 'on' ? 'cloud.on' : st === 'connecting' ? 'cloud.connecting' : st === 'error' ? 'cloud.error' : 'cloud.local';
  return `<span class="cloudbadge is-${st}">${icon(st === 'off' ? 'shield' : 'cloud', 15)}<span>${esc(t(key))}</span></span>`;
}

function onCloudState() {
  const foot = $('#navFoot');
  if (foot) foot.innerHTML = cloudBadgeHTML();
  const hello = $('#helloSync');
  if (hello) hello.innerHTML = cloudBadgeHTML();
  const pane = $('#cloudStatus');
  if (pane && typeof renderCloudStatus === 'function') renderCloudStatus(pane);
}

let _changeTimer = null;
function onDataChanged() {
  clearTimeout(_changeTimer);
  _changeTimer = setTimeout(() => {
    if (F) return;                 // 記入中は画面を差し替えない
    render({soft:true});
  }, 120);
}
function onSettingsPulled() {
  applyFormat();
  if (!F) render({soft:true});
}

function closeSheet() {
  const sh = $('#sheet');
  sh.hidden = true;
  sh.innerHTML = '';
  sh.className = 'sheet';
  document.documentElement.classList.remove('has-sheet');
}
function openSheet(html, cls = '') {
  const sh = $('#sheet');
  sh.hidden = false;
  sh.className = 'sheet ' + cls;
  sh.innerHTML = html;
  sh.scrollTop = 0;
  document.documentElement.classList.add('has-sheet');
  return sh;
}

function render(opts = {}) {
  const route = parseHash();
  applyFormat();
  renderNav(route);

  if (route.form) {
    openForm(route.form, route.id);
    if (currentTab !== 'records') { renderRecords(route); currentTab = 'records'; }
    return;
  }
  if (F) leaveFormSilently();

  if (route.tab === 'graph') {
    closeSheet();
    if (currentTab !== 'graph' || opts.soft || opts.force) renderGraph();
    currentTab = 'graph';
  } else if (route.tab === 'config') {
    closeSheet();
    if (currentTab !== 'config' || opts.soft || opts.force) renderSettings();
    currentTab = 'config';
  } else {
    renderRecords(route, opts);
    currentTab = 'records';
  }
}

/* --- 共通のクリック処理。data-act を持つ要素に振り分ける --- */
const ACTIONS = {};
document.addEventListener('click', e => {
  const el = e.target.closest && e.target.closest('[data-act]');
  if (!el) return;
  const fn = ACTIONS[el.dataset.act];
  if (fn) fn(el, e);
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const el = e.target;
  if (el && el.matches && el.matches('[role="button"][data-act]')) {
    e.preventDefault();
    el.click();
  }
});

window.addEventListener('hashchange', () => render());
let _resizeTimer = null;
window.addEventListener('resize', () => {
  clearTimeout(_resizeTimer);
  _resizeTimer = setTimeout(() => {
    if (applyFormat()) {
      currentTab = null;
      if (F) { const f = F; f.rendered = false; }
      render({force:true});
    }
  }, 150);
});
