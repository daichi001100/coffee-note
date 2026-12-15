'use strict';
/* ==========================================================================
   珈琲手帖 (Coffee Journal)
   データを守るためのルール(今後の更新でも必ず守ること):
   - IndexedDB の名前 coffee_techo とストア名は変更しない。ストアは足すだけ。
   - クラウド上のパス data/users/<id>/ と kind / doc id の形式は変更しない。
   - 記録の形を変えるときは SCHEMA を上げて MIGRATIONS に変換を足す。
     未知のフィールドは消さない(normalizeRecord は元の値を残す)。
   - 更新で版が変わると起動時に「更新前の控え」を自動で作る。
   ========================================================================== */
const APP_VERSION = '1.0.1';
const SCHEMA = 1;

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = (p = '') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pad2 = n => String(n).padStart(2, '0');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/* 日付は端末の現地時刻の YYYY-MM-DD で持つ */
const dateStr = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const todayStr = () => dateStr(new Date());
const nowTime = () => { const d = new Date(); return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
const parseDate = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
const daysInMonth = (y, m) => new Date(y, m, 0).getDate();
const sameDay = (a, b) => dateStr(new Date(a)) === dateStr(new Date(b));

const parseSec = s => {
  const m = String(s || '').trim().match(/^(\d{1,3}):(\d{1,2})$/);
  if (m) return +m[1] * 60 + +m[2];
  const n = String(s || '').trim().match(/^\d+$/);
  return n ? +n[0] : null;
};
const fmtSec = sec => `${pad2(Math.floor(sec / 60))}:${pad2(Math.floor(sec % 60))}`;
const num = v => { const n = parseFloat(String(v ?? '').replace(/,/g, '')); return Number.isFinite(n) ? n : null; };

const ICON_PATHS = {
  cup:'M5 9h12v6a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5ZM17 11h1.500a2.500 2.5 0 0 1 0 5H17M8.500 3c0 2 1 2 1 4M12.500 3c0 2 1 2 1 4',
  chart:'M4 20h16M7 17v-6M12 17V6M17 17v-9',
  sliders:'M4 7h9M18 7h2M4 17h3M12 17h8M15.500 4.5a2.500 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5ZM9.500 14.5a2.500 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z',
  plus:'M12 5v14M5 12h14',
  back:'M15 5l-7 7 7 7',
  next:'M9 5l7 7-7 7',
  check:'M5 12.5l4.500 4.5L19 7',
  close:'M6 6l12 12M18 6 6 18',
  heart:'M12 20s-7.5-4.7-7.5-10.2A4.300 4.3 0 0 1 12 7.4a4.300 4.3 0 0 1 7.5 2.4C19.500 15.3 12 20 12 20Z',
  share:'M12 15V4M8 7.5 12 4l4 3.5M6 11v9h12v-9',
  edit:'M4 20l1-4L16 5l3 3L8 19ZM14 7l3 3',
  trash:'M5 7h14M10 7V4.500h4V7M7 7l1 13h8l1-13M10.500 11v5M13.500 11v5',
  camera:'M4 8h3.500L9 5.5h6L16.500 8H20v11H4ZM12 9.5a3.500 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z',
  image:'M4 5h16v14H4ZM4 16l4.500-4.5 4 4 2.5-2.5L20 18M15.500 8a1.500 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z',
  pen:'M15 4.5l4.500 4.5L9 19.5l-5 .5.500-5ZM13 6.5l4.500 4.5',
  keyboard:'M3 7h18v10H3ZM7 10.5h.01M10.500 10.5h.01M14 10.5h.01M17.500 10.5h.01M8 14h8',
  undo:'M8 6 4 10l4 4M4 10h10a5 5 0 0 1 0 10h-3',
  eraser:'M8.500 19.5 4 15 13.5 5.5l6.500 6.5-7.5 7.5ZM8.500 19.5H20M9 10l6.500 6.5',
  expand:'M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7',
  search:'M20 20l-4.8-4.8M10.500 4a6.500 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13Z',
  sort:'M8 4v15M8 19l-3.5-3.5M8 19l3.500-3.5M16 20V5M16 5l-3.5 3.5M16 5l3.500 3.5',
  calendar:'M5 6h14v14H5ZM5 10h14M9 3.5V8M15 3.5V8',
  list:'M8.500 6H20M8.500 12H20M8.500 18H20M4.500 6h.01M4.500 12h.01M4.500 18h.01',
  timer:'M12 6a7.500 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15ZM12 9.5v4l2.500 2M10 3h4',
  play:'M8 5l11 7-11 7Z',
  stop:'M7 7h10v10H7Z',
  bean:'M16.500 4.5c-4-1.5-9 1-11 5s-1.5 8 2 9.5 9-1 11-5 1.5-8-2-9.5ZM17.500 5c-2 3-2.5 4.5-5.5 7s-4 3.5-5.5 6.5',
  drop:'M12 3.5c3.500 4.5 6 7.5 6 10.5a6 6 0 0 1-12 0c0-3 2.5-6 6-10.5Z',
  note:'M6 3.5h9l3.500 3.5v13.500H6ZM9 11h6M9 15h6',
  copy:'M8 8h11v12H8ZM5 16V4h11',
  cloud:'M7 18.5h10a4 4 0 0 0 .7-7.9A6 6 0 0 0 6.3 9.5 4.5 4.5 0 0 0 7 18.5Z',
  download:'M12 4v11M7.500 11 12 15.5 16.5 11M5 20h14',
  upload:'M12 16V5M7.500 9 12 4.5 16.5 9M5 20h14',
  globe:'M12 3.5a8.500 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17ZM3.500 12h17M12 3.5c3 3 3 14 0 17M12 3.5c-3 3-3 14 0 17',
  phone:'M8 3h8v18H8ZM11 18h2',
  tablet:'M5 3h14v18H5ZM11 18h2',
  desktop:'M3 5h18v11H3ZM9 20h6M12 16v4',
  auto:'M12 3.5v3M12 17.5v3M3.500 12h3M17.500 12h3M6 6l2 2M16 16l2 2M18 6l-2 2M8 16l-2 2',
  shield:'M12 3.5 19 6v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6ZM9 12l2 2 4-4',
  replay:'M4.500 12a7.500 7.5 0 1 0 2.3-5.4M4.500 4v4.500H9',
  trophy:'M8 4h8v6a4 4 0 0 1-8 0ZM8 6H4.500c0 3 1.5 5 4 5.5M16 6h3.500c0 3-1.5 5-4 5.5M12 14v4M8.500 20h7',
  dots:'M5 12h.01M12 12h.01M19 12h.01',
  table:'M4 5h16v14H4ZM4 10h16M4 15h16M10 5v14',
  user:'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM4.500 20c1-4 4-5.5 7.5-5.5s6.500 1.5 7.5 5.5',
  flip:'M4 8h13l-3-3M20 16H7l3 3',
};
function icon(name, size) {
  const s = size ? ` style="width:${size}px;height:${size}px"` : '';
  const fill = name === 'play' || name === 'stop' ? 'currentColor' : 'none';
  return `<svg class="ic" viewBox="0 0 24 24" fill="${fill}" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${s}><path d="${ICON_PATHS[name] || ''}"/></svg>`;
}

/* --- トースト --- */
function toast(msg, opts = {}) {
  const box = $('#toasts');
  if (!box) return;
  const el = document.createElement('div');
  el.className = 'toast' + (opts.kind ? ' toast-' + opts.kind : '');
  const span = document.createElement('span');
  span.textContent = msg;
  el.append(span);
  if (opts.action) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = opts.action.label;
    b.onclick = () => { el.remove(); opts.action.fn(); };
    el.append(b);
  }
  box.append(el);
  setTimeout(() => el.remove(), opts.ms || (opts.action ? 6500 : 2800));
}

/* --- 確認ダイアログ。confirm() は Artifact の枠内では動かないので自前で作る --- */
function dialog({title, body = '', html = '', actions = [{label:'OK', value:true, kind:'primary'}], dismiss = false}) {
  return new Promise(res => {
    const wrap = document.createElement('div');
    wrap.className = 'dlg-wrap';
    wrap.innerHTML = `<div class="dlg" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <h2 class="dlg-title">${esc(title)}</h2>
      ${body ? `<p class="dlg-body">${esc(body)}</p>` : ''}${html}
      <div class="dlg-actions">${actions.map((a, i) => `<button type="button" class="btn ${a.kind === 'primary' ? 'btn-primary' : a.kind === 'danger' ? 'btn-danger' : ''}" data-i="${i}">${esc(a.label)}</button>`).join('')}</div>
    </div>`;
    const close = v => { wrap.remove(); document.removeEventListener('keydown', onKey); res(v); };
    const onKey = e => { if (e.key === 'Escape') close(dismiss); };
    wrap.addEventListener('click', e => {
      const b = e.target.closest('.dlg-actions button');
      if (b) close(actions[+b.dataset.i].value);
      else if (e.target === wrap) close(dismiss);
    });
    document.addEventListener('keydown', onKey);
    document.body.append(wrap);
    const first = wrap.querySelector('.btn-primary') || wrap.querySelector('button');
    if (first) first.focus();
  });
}

/* --- capability の取得。viewer の外(GitHub Pages など)では常に null --- */
function cap(name) {
  try {
    if (window.claude && typeof window.claude.use === 'function') return window.claude.use(name).catch(() => null);
  } catch (e) { /* 何もしない */ }
  return Promise.resolve(null);
}
