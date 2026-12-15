/* ==========================================================================
   絵: 写真がない記録のカップ、星、味チャート
   ========================================================================== */
let _artSeq = 0;
const hashOf = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); };

const COFFEE_TONE = {light:['#B5824E', '#8F5F33'], medium:['#7E4F2A', '#5A351B'], dark:['#4A2A17', '#2C170B']};

function cupArt(seed, roast, form) {
  const id = 'art' + (++_artSeq);
  const h = hashOf(seed);
  const [c1, c2] = COFFEE_TONE[roast] || COFFEE_TONE.medium;
  const rot = h % 360;
  const handle = (h >> 3) % 70 - 35;
  const milk = form === 'cafe' || form === 'other' ? true : (h % 3 !== 0);
  const kind = h % 2;
  const art = !milk
    ? `<circle cx="100" cy="100" r="40" fill="none" stroke="#D9B98A" stroke-opacity=".45" stroke-width="3"/>`
    : kind
      ? `<g transform="rotate(${rot} 100 100)" fill="#F3E5CC"><path d="M100 68C90 56 70 62 72 82C74 98 92 108 100 122C108 108 126 98 128 82C130 62 110 56 100 68Z"/><path d="M100 80C94 73 83 76 84 87C85 96 95 102 100 110C105 102 115 96 116 87C117 76 106 73 100 80Z" fill="${c1}"/><path d="M100 90C97 86 91 88 92 94C93 99 98 102 100 106C102 102 107 99 108 94C109 88 103 86 100 90Z" fill="#F3E5CC"/></g>`
      : `<g transform="rotate(${rot} 100 100)" fill="none" stroke="#F3E5CC" stroke-linecap="round"><path d="M100 62V136" stroke-width="3"/><path d="M100 72C84 72 80 82 84 88C92 86 98 80 100 72C102 80 108 86 116 88C120 82 116 72 100 72Z" fill="#F3E5CC" stroke="none"/><path d="M100 88C80 88 72 100 76 108C88 106 96 98 100 88C104 98 112 106 124 108C128 100 120 88 100 88Z" fill="#F3E5CC" stroke="none"/><path d="M100 106C86 106 80 116 84 122C92 120 98 114 100 106C102 114 108 120 116 122C120 116 114 106 100 106Z" fill="#F3E5CC" stroke="none"/></g>`;
  return `<svg class="cupart" viewBox="0 0 200 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="${id}w" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4A3020"/><stop offset="1" stop-color="#21140C"/></linearGradient><radialGradient id="${id}c" cx=".42" cy=".38" r=".7"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></radialGradient></defs><rect width="200" height="200" fill="url(#${id}w)"/><path d="M0 34Q60 26 200 44M0 88Q90 78 200 96M0 150Q70 142 200 160M0 186Q110 176 200 190" fill="none" stroke="#1A0F08" stroke-opacity=".5"/><g transform="rotate(${handle} 100 104)"><circle cx="100" cy="108" r="78" fill="#000" opacity=".28"/><circle cx="100" cy="104" r="76" fill="#DDD3C2"/><circle cx="100" cy="104" r="60" fill="#CFC3AF"/><rect x="150" y="93" width="30" height="16" rx="8" fill="#F4EFE4"/></g><circle cx="100" cy="104" r="54" fill="#F4EFE4"/><g transform="translate(0 4)"><circle cx="100" cy="100" r="47" fill="url(#${id}c)"/>${art}</g><ellipse cx="82" cy="78" rx="26" ry="12" fill="#fff" opacity=".07"/></svg>`;
}

/* --- 星 --- */
const STAR_D = 'M12 2.8l2.800 5.9 6.5.800-4.8 4.4 1.3 6.4L12 17.1l-5.8 3.2 1.3-6.4-4.8-4.4 6.5-.8Z';
const starRow = () => Array(5).fill(`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${STAR_D}"/></svg>`).join('');

function starsHTML(v, size = 14) {
  const val = +v || 0;
  return `<span class="stars" style="--s:${size}px" role="img" aria-label="${esc(t('a11y.rating', {v:val}))}"><span class="stars-bg">${starRow()}</span><span class="stars-on" style="width:${val / 5 * 100}%">${starRow()}</span></span>`;
}

function starInput(id, value, {half = false, size = 30, label = ''} = {}) {
  return `<div class="starin" id="${id}" data-star="${id}" data-half="${half ? 1 : 0}" data-val="${+value || 0}" tabindex="0" role="slider" aria-label="${esc(label)}" aria-valuemin="0" aria-valuemax="5" aria-valuenow="${+value || 0}" style="--s:${size}px"><span class="stars-bg">${starRow()}</span><span class="stars-on" style="width:${(+value || 0) / 5 * 100}%">${starRow()}</span></div>`;
}
function setStarValue(el, v, silent) {
  const val = clamp(v, 0, 5);
  el.dataset.val = val;
  el.setAttribute('aria-valuenow', val);
  $('.stars-on', el).style.width = val / 5 * 100 + '%';
  if (!silent) el.dispatchEvent(new CustomEvent('starchange', {bubbles:true, detail:{value:val, key:el.dataset.star}}));
}
function starValueAt(el, clientX) {
  const r = el.getBoundingClientRect();
  const x = clamp((clientX - r.left) / r.width, 0, 1) * 5;
  const step = el.dataset.half === '1' ? 2 : 1;
  return clamp(Math.ceil(x * step) / step, step === 2 ? .5 : 1, 5);
}
/* ペンでも指でも、なぞって選べる。同じ星をもう一度タップすると 0 に戻る */
document.addEventListener('pointerdown', e => {
  const el = e.target.closest && e.target.closest('.starin');
  if (!el) return;
  const before = +el.dataset.val;
  let moved = false;
  const first = starValueAt(el, e.clientX);
  setStarValue(el, first);
  const mv = ev => {
    const v = starValueAt(el, ev.clientX);
    if (v !== +el.dataset.val) { moved = true; setStarValue(el, v); }
  };
  const up = () => {
    window.removeEventListener('pointermove', mv);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', up);
    if (!moved && before === first) setStarValue(el, 0);
  };
  window.addEventListener('pointermove', mv);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
});
document.addEventListener('keydown', e => {
  const el = e.target.closest && e.target.closest('.starin');
  if (!el) return;
  const step = el.dataset.half === '1' ? .5 : 1;
  const v = +el.dataset.val;
  if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { setStarValue(el, v + step); e.preventDefault(); }
  if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { setStarValue(el, v - step); e.preventDefault(); }
});

/* --- 味チャート(レーダー) --- */
const TASTES = ['bitter', 'acid', 'body', 'aroma', 'sweet'];

function radarSVG(taste, {values = true} = {}) {
  const c = 130, R = 78, N = 5;
  const pt = (i, r) => {
    const a = (-90 + i * 360 / N) * Math.PI / 180;
    return [c + r * Math.cos(a), c + r * Math.sin(a)];
  };
  const poly = r => Array.from({length:N}, (_, i) => pt(i, r).map(n => n.toFixed(1)).join(',')).join(' ');
  let grid = '';
  for (let l = 1; l <= 5; l++) grid += `<polygon class="rd-grid" points="${poly(R * l / 5)}"/>`;
  for (let i = 0; i < N; i++) {
    const [x, y] = pt(i, R);
    grid += `<line class="rd-grid" x1="${c}" y1="${c}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`;
  }
  const vals = TASTES.map(k => +((taste || {})[k]) || 0);
  const pts = vals.map((v, i) => pt(i, R * v / 5).map(n => n.toFixed(1)).join(',')).join(' ');
  const dots = vals.map((v, i) => {
    if (!v) return '';
    const [x, y] = pt(i, R * v / 5);
    return `<circle class="rd-dot" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4"/>`;
  }).join('');
  const labels = TASTES.map((k, i) => {
    const [x, y] = pt(i, R + 24);
    const anchor = Math.abs(x - c) < 6 ? 'middle' : x > c ? 'start' : 'end';
    const dx = anchor === 'start' ? -8 : anchor === 'end' ? 8 : 0;
    return `<text class="rd-label" x="${(x + dx).toFixed(1)}" y="${(y + 3).toFixed(1)}" text-anchor="${anchor}">${esc(t('taste.' + k))}${values && vals[i] ? ` <tspan class="rd-val">${vals[i]}</tspan>` : ''}</text>`;
  }).join('');
  const any = vals.some(Boolean);
  const label = TASTES.map((k, i) => `${t('taste.' + k)} ${vals[i]}`).join(', ');
  return `<svg class="radar" viewBox="0 0 260 260" role="img" aria-label="${esc(label)}">${grid}${any ? `<polygon class="rd-fill" points="${pts}"/>${dots}` : ''}${labels}</svg>`;
}
