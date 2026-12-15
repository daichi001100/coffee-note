/* ==========================================================================
   記録グラフ: 今月のチャンピオン、評価の推移、世界地図の棒グラフ、キャラ図鑑
   ========================================================================== */
const GV = {
  gran: 'day', refY: null, refM: null, country: '', countryPeriod: 'all', sel: null, table: false,
  champY: null, champM: null,
  mapPeriod: 'all', region: 'world', mapSel: null,
};

function ensureRefs() {
  const now = new Date();
  if (!GV.refY) GV.refY = now.getFullYear();
  if (!GV.refM) GV.refM = now.getMonth() + 1;
  if (!GV.champY) GV.champY = now.getFullYear();
  if (!GV.champM) GV.champM = now.getMonth() + 1;
}

let _liveObs = null;
function observeLive(el) {
  if (!('IntersectionObserver' in window)) { el.classList.add('is-live'); return; }
  if (!_liveObs) {
    _liveObs = new IntersectionObserver(items => {
      items.forEach(i => i.target.classList.toggle('is-live', i.isIntersecting));
    }, {threshold:.15});
  }
  _liveObs.observe(el);
}

function renderGraph() {
  ensureRefs();
  const recs = activeRecords();
  const now = new Date();
  const y = now.getFullYear(), m = now.getMonth() + 1;
  const py = m === 1 ? y - 1 : y, pm = m === 1 ? 12 : m - 1;
  const cur = recs.filter(r => inMonth(r, y, m)), prev = recs.filter(r => inMonth(r, py, pm));
  const delta = prev.length ? Math.round((cur.length - prev.length) / prev.length * 100) : null;
  const avg = avgRating(cur);
  const countries = new Set(recs.map(countryKey).filter(Boolean)).size;
  const view = $('#view');
  if (_mapObs) { _mapObs.disconnect(); _mapObs = null; }
  if (_mapRO) { _mapRO.disconnect(); _mapRO = null; }
  if (_trendRO) { _trendRO.disconnect(); _trendRO = null; }
  view.innerHTML = `<div class="page graph-page">
    <header class="page-head"><h1>${esc(t('nav.graph'))}</h1></header>
    ${sampleBannerHTML()}
    <div class="kpis kpis-graph">
      <div class="kpi">
        <span>${esc(t('graph.monthCups'))}</span>
        <b>${cur.length}<small>${esc(t('unit.cups'))}</small></b>
        <em>${esc(t('graph.lastMonth', {n:prev.length}))}${delta !== null ? ` <i class="delta">${delta >= 0 ? '+' : ''}${delta}%</i>` : ''}</em>
      </div>
      <div class="kpi">
        <span>${esc(t('graph.monthAvg'))}</span>
        <b>${avg === null ? '–' : avg.toFixed(1)}</b>
        <em>${avg === null ? esc(t('graph.noRating')) : starsHTML(avg, 12)}</em>
      </div>
      <div class="kpi">
        <span>${esc(t('graph.countries'))}</span>
        <b>${countries}<small>${esc(t('unit.countries'))}</small></b>
        <em>${esc(t('graph.ofAll', {n:COUNTRIES.length}))}</em>
      </div>
    </div>
    <div class="graph-grid">
      <section class="panel champ" id="champPanel" aria-labelledby="champTitle"></section>
      <section class="panel trend" id="trendPanel" aria-labelledby="trendTitle"></section>
      <section class="panel mapcard" id="mapPanel" aria-labelledby="mapTitle"></section>
      <section class="panel zukan" id="zukanPanel" aria-labelledby="zukanTitle"></section>
    </div>
  </div>`;
  renderChamp();
  renderTrendPanel();
  renderMapPanel();
  renderZukan();
}

function shiftMonth(y, m, d) {
  let M = m + d, Y = y;
  while (M < 1) { M += 12; Y--; }
  while (M > 12) { M -= 12; Y++; }
  return [Y, M];
}
const isFutureMonth = (y, m) => {
  const n = new Date();
  return y > n.getFullYear() || (y === n.getFullYear() && m > n.getMonth() + 1);
};

/* --- チャンピオン --- */
function podHTML(g, place) {
  if (!g) {
    return `<div class="pod pod-${place} is-empty"><div class="pod-char"><span class="pod-ghost">?</span></div><div class="pod-block"><b>${place}</b></div></div>`;
  }
  const pose = place === 1 ? 'cheer' : 'wave';
  const c = COUNTRY[g.key];
  return `<div class="pod pod-${place}">
    ${place === 1 && c ? `<div class="bubble">${esc(c.hi)}</div>` : ''}
    <button type="button" class="pod-char" data-act="char-info" data-key="${esc(g.key)}" aria-label="${esc(countryName(g.key))}">${charSVG(charCode(g.key), {pose, crown:place === 1})}</button>
    <div class="pod-block"><b>${place}</b></div>
  </div>`;
}
function capHTML(g, place) {
  if (!g) return `<div class="pod-cap is-empty pod-cap-${place}"><span class="muted">${esc(t('champ.open'))}</span></div>`;
  return `<div class="pod-cap pod-cap-${place}">
    <strong>${countryFlag(g.key)} ${esc(countryName(g.key))}</strong>
    <span class="pod-score">${starsHTML(g.avg, 11)}<b>${g.avg.toFixed(1)}</b></span>
    <small>${esc(cupsText(g.n))}</small>
  </div>`;
}
function confettiHTML() {
  if (reduceMotion()) return '';
  const colors = ['#F2C94C', '#E7D2AE', '#C8342B', '#2E8B57', '#2B6CB0', '#F08A6B', '#FFF3D6'];
  let s = '';
  for (let i = 0; i < 34; i++) {
    const left = (i * 37 + 11) % 100;
    const delay = ((i * 53) % 40) / 10;
    const dur = 2.6 + ((i * 17) % 18) / 10;
    const w = 5 + (i % 3) * 2;
    s += `<i style="left:${left}%;background:${colors[i % colors.length]};animation-delay:${delay}s;animation-duration:${dur}s;width:${w}px;height:${w + 4}px"></i>`;
  }
  return `<div class="confetti" aria-hidden="true">${s}</div>`;
}

function renderChamp() {
  const panel = $('#champPanel');
  if (!panel) return;
  const y = GV.champY, m = GV.champM;
  const rank = monthChampions(activeRecords(), y, m);
  const [a, b, c] = rank;
  const now = new Date();
  const isCur = y === now.getFullYear() && m === now.getMonth() + 1;
  const [ny, nm] = shiftMonth(y, m, 1);
  panel.innerHTML = `
    <div class="panel-head">
      <h2 id="champTitle">${esc(isCur ? t('champ.title') : t('champ.titlePast'))}</h2>
      <div class="monthnav">
        <button type="button" class="iconbtn iconbtn-sm" data-act="champ-move" data-d="-1" aria-label="${esc(t('common.prev'))}">${icon('back', 16)}</button>
        <span class="tnum">${esc(fmtMonth(y, m))}</span>
        <button type="button" class="iconbtn iconbtn-sm" data-act="champ-move" data-d="1" aria-label="${esc(t('common.next'))}" ${isFutureMonth(ny, nm) ? 'disabled' : ''}>${icon('next', 16)}</button>
      </div>
    </div>
    ${a ? `<div class="stage" id="stage">
      <div class="spot spot-l"></div><div class="spot spot-r"></div>
      ${confettiHTML()}
      <div class="pods">
        ${podHTML(b, 2)}${podHTML(a, 1)}${podHTML(c, 3)}
      </div>
    </div>
    <div class="pod-caps">${capHTML(b, 2)}${capHTML(a, 1)}${capHTML(c, 3)}</div>
    <p class="champ-line">${icon('trophy', 18)}<span>${esc(t('champ.line', {name:countryName(a.key), avg:a.avg.toFixed(1), cups:cupsText(a.n)}))}</span></p>
    ${a.best ? `<button type="button" class="champ-best" data-act="open-rec" data-id="${esc(a.best.id)}">
      <span class="champ-best-img">${coverHTML(a.best)}</span>
      <span class="champ-best-text"><small>${esc(t('champ.best'))}</small><strong>${nameHTML(a.best, {height:22, maxWidth:180})}</strong></span>
      <span class="champ-best-rate">${starsHTML(a.best.rating, 12)}</span>
    </button>` : ''}`
    : `<div class="champ-empty">${charSVG('__', {pose:'sleep'})}<p>${esc(t('champ.none'))}</p>${isCur ? `<a class="btn btn-primary" href="#new">${icon('plus', 18)}<span>${esc(t('nav.add'))}</span></a>` : ''}</div>`}`;
  const stage = $('#stage');
  if (stage) observeLive(stage);
}
ACTIONS['champ-move'] = el => {
  const [y, m] = shiftMonth(GV.champY, GV.champM, +el.dataset.d);
  if (isFutureMonth(y, m)) return;
  GV.champY = y; GV.champM = m;
  renderChamp();
};
ACTIONS['char-info'] = el => showCharInfo(el.dataset.key);

function showCharInfo(key) {
  const c = COUNTRY[key];
  const lang = S.settings.lang;
  const g = aggregateByCountry(activeRecords()).find(x => x.key === key);
  const body = `<div class="charinfo">
    <div class="charinfo-art">${charSVG(charCode(key), {pose:g ? 'cheer' : 'idle'})}</div>
    <div>
      ${c ? `<p class="charinfo-name">${esc(lang === 'ja' ? c.nj : c.ne)}</p><p class="charinfo-hi">${esc(c.hi)}</p><p>${esc(lang === 'ja' ? c.dj : c.de)}</p>` : `<p>${esc(t('char.custom'))}</p>`}
      <p class="charinfo-stat">${g ? esc(t('char.stat', {cups:cupsText(g.n), avg:g.avg === null ? '–' : g.avg.toFixed(1)})) : esc(t('char.notYet'))}</p>
    </div>
  </div>`;
  dialog({title:`${countryFlag(key)} ${countryName(key)}`, html:body, actions:[
    ...(g ? [{label:t('map.seeRecords'), value:'list'}] : []),
    {label:t('common.close'), value:false, kind:'primary'},
  ]}).then(v => { if (v === 'list') seeCountryRecords(key); });
}
function seeCountryRecords(key) {
  LV.q = countryName(key);
  LV.view = 'list';
  currentTab = null;
  go('records');
}

/* --- 推移 --- */
let _trendRO = null;

function renderTrendPanel() {
  const panel = $('#trendPanel');
  if (!panel) return;
  const opts = aggregateByCountry(activeRecords()).sort((a, b) => b.n - a.n);
  const isC = GV.gran === 'country';
  panel.innerHTML = `
    <div class="panel-head">
      <h2 id="trendTitle">${esc(t('trend.title'))}</h2>
      ${isC ? '' : `<button type="button" class="iconbtn iconbtn-sm${GV.table ? ' on' : ''}" data-act="trend-table" aria-pressed="${GV.table}" aria-label="${esc(t('trend.table'))}" title="${esc(t('trend.table'))}">${icon('table', 17)}</button>`}
    </div>
    <div class="filters">
      <div class="seg" role="group" aria-label="${esc(t('trend.gran'))}">
        ${['day', 'month', 'year', 'country'].map(g => `<button type="button" data-act="trend-gran" data-g="${g}" aria-pressed="${GV.gran === g}">${esc(t('trend.' + g))}</button>`).join('')}
      </div>
      ${isC ? `<div class="seg seg-sm" role="group" aria-label="${esc(t('map.period'))}">
          ${['month', 'year', 'all'].map(p => `<button type="button" data-act="trend-cperiod" data-p="${p}" aria-pressed="${GV.countryPeriod === p}">${esc(t('period.' + p))}</button>`).join('')}
        </div>`
      : `<label class="selectpill"><span class="sr">${esc(t('trend.countryFilter'))}</span>
          <select id="trendCountry">
            <option value="">${esc(t('trend.allCountries'))}</option>
            ${opts.map(g => `<option value="${esc(g.key)}"${GV.country === g.key ? ' selected' : ''}>${esc(countryName(g.key))}</option>`).join('')}
          </select>
        </label>`}
    </div>
    ${GV.gran === 'day' || GV.gran === 'month' ? `<div class="monthnav monthnav-wide">
      <button type="button" class="iconbtn iconbtn-sm" data-act="trend-move" data-d="-1" aria-label="${esc(t('common.prev'))}">${icon('back', 16)}</button>
      <span class="tnum">${esc(GV.gran === 'day' ? fmtMonth(GV.refY, GV.refM) : t('trend.yearLabel', {y:GV.refY}))}</span>
      <button type="button" class="iconbtn iconbtn-sm" data-act="trend-move" data-d="1" aria-label="${esc(t('common.next'))}" ${trendNextDisabled() ? 'disabled' : ''}>${icon('next', 16)}</button>
    </div>` : ''}
    <div id="trendBody"></div>
    <div id="trendInfo"></div>`;
  const sel = $('#trendCountry');
  if (sel) sel.addEventListener('change', e => { GV.country = e.target.value; GV.sel = null; drawTrendBody(); });
  drawTrendBody();
}
function trendNextDisabled() {
  const n = new Date();
  if (GV.gran === 'day') { const [y, m] = shiftMonth(GV.refY, GV.refM, 1); return isFutureMonth(y, m); }
  return GV.refY + 1 > n.getFullYear();
}
ACTIONS['trend-gran'] = el => { GV.gran = el.dataset.g; GV.sel = null; renderTrendPanel(); };
ACTIONS['trend-cperiod'] = el => { GV.countryPeriod = el.dataset.p; renderTrendPanel(); };
ACTIONS['trend-table'] = () => { GV.table = !GV.table; renderTrendPanel(); };
ACTIONS['trend-move'] = el => {
  const d = +el.dataset.d;
  if (GV.gran === 'day') {
    const [y, m] = shiftMonth(GV.refY, GV.refM, d);
    if (isFutureMonth(y, m)) return;
    GV.refY = y; GV.refM = m;
  } else {
    if (d > 0 && GV.refY + 1 > new Date().getFullYear()) return;
    GV.refY += d;
  }
  GV.sel = null;
  renderTrendPanel();
};
ACTIONS['country-focus'] = el => {
  GV.country = el.dataset.key;
  GV.gran = 'month';
  GV.sel = null;
  renderTrendPanel();
};

function drawTrendBody() {
  const body = $('#trendBody');
  if (!body) return;
  if (_trendRO) { _trendRO.disconnect(); _trendRO = null; }
  if (GV.gran === 'country') {
    const recs = activeRecords().filter(periodFilter(GV.countryPeriod));
    const rank = rankCountries(recs);
    $('#trendInfo').innerHTML = '';
    if (!rank.length) { body.innerHTML = `<p class="muted pad">${esc(t('map.none'))}</p>`; return; }
    body.innerHTML = `<ol class="cbars">${rank.map(g => `<li>
      <button type="button" data-act="country-focus" data-key="${esc(g.key)}">
        <span class="cbars-name">${countryFlag(g.key)} ${esc(countryName(g.key))}</span>
        <span class="cbars-track"><i style="width:${g.avg / 5 * 100}%"></i></span>
        <span class="cbars-val tnum"><b>${g.avg.toFixed(1)}</b><small>${esc(cupsText(g.n))}</small></span>
      </button></li>`).join('')}</ol>`;
    return;
  }
  const pts = buildTrend(activeRecords(), GV.gran, {y:GV.refY, m:GV.refM}, GV.country);
  const withData = pts.filter(p => p.avg !== null);
  const all = pts.flatMap(p => p.recs);
  const avg = avgRating(all);
  const best = withData.length ? Math.max(...withData.map(p => p.avg)) : null;
  const summary = `<p class="trend-sum tnum">${esc(t('trend.avg'))} <b>${avg === null ? '–' : avg.toFixed(1)}</b><span class="sep"></span>${esc(cupsText(all.length))}<span class="sep"></span>${esc(t('trend.best'))} <b>${best === null ? '–' : best.toFixed(1)}</b></p>`;
  if (GV.table) {
    const rows = pts.filter(p => p.n);
    body.innerHTML = summary + (rows.length ? `<div class="tablewrap"><table class="dtable">
      <thead><tr><th>${esc(t('trend.when'))}</th><th>${esc(t('trend.count'))}</th><th>${esc(t('trend.avg'))}</th></tr></thead>
      <tbody>${rows.map(p => `<tr><td>${esc(pointTitle(p))}</td><td class="tnum">${p.n}</td><td class="tnum">${p.avg === null ? '–' : p.avg.toFixed(1)}</td></tr>`).join('')}</tbody>
    </table></div>` : `<p class="muted pad">${esc(t('trend.none'))}</p>`);
    $('#trendInfo').innerHTML = '';
    return;
  }
  body.innerHTML = summary + `<div class="chart" id="trendChart"><div class="chart-tip" id="trendTip" hidden></div></div>`;
  const chart = $('#trendChart');
  drawTrendSVG(chart, pts);
  let lastW = chart.clientWidth;
  _trendRO = new ResizeObserver(() => {
    if (Math.abs(chart.clientWidth - lastW) > 4) { lastW = chart.clientWidth; drawTrendSVG(chart, pts); }
  });
  _trendRO.observe(chart);
  showTrendInfo(pts.find(p => p.id === GV.sel) || null);
}

function pointTitle(p) {
  if (GV.gran === 'day') return fmtMonthDay(p.id);
  if (GV.gran === 'month') return fmtMonth(GV.refY, p.x);
  return t('trend.yearLabel', {y:p.x});
}
function xTickLabel(p, W) {
  if (GV.gran === 'month') {
    if (S.settings.lang === 'ja') return W >= 420 ? `${p.x}月` : String(p.x);
    return W >= 520 ? new Date(2000, p.x - 1, 1).toLocaleDateString('en-US', {month:'short'}) : String(p.x);
  }
  return p.label;
}

function drawTrendSVG(box, pts) {
  const W = Math.max(260, box.clientWidth);
  const H = Math.round(clamp(W * .42, 200, 320));
  const pad = {l:28, r:22, t:26, b:26};
  const iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;
  const X = i => pad.l + (pts.length > 1 ? i * iw / (pts.length - 1) : iw / 2);
  const Y = v => pad.t + (5 - v) * ih / 5;
  let grid = '';
  for (let v = 0; v <= 5; v++) {
    grid += `<line class="ch-grid" x1="${pad.l}" x2="${W - pad.r}" y1="${Y(v)}" y2="${Y(v)}"/><text class="ch-tick" x="${pad.l - 8}" y="${Y(v) + 3.5}" text-anchor="end">${v}</text>`;
  }
  /* x 軸は重ならない間隔で */
  let ticks = '';
  const minGap = GV.gran === 'month' && W >= 420 ? 30 : 24;
  const stepPx = pts.length > 1 ? iw / (pts.length - 1) : iw;
  const every = GV.gran === 'day' ? (W >= 620 ? 2 : 5) : Math.max(1, Math.ceil(minGap / stepPx));
  pts.forEach((p, i) => {
    const show = GV.gran === 'day' ? (i === 0 || (i + 1) % every === 0) : i % every === 0;
    if (show) ticks += `<text class="ch-tick" x="${X(i).toFixed(1)}" y="${H - 8}" text-anchor="middle">${esc(xTickLabel(p, W))}</text>`;
  });
  const data = pts.map((p, i) => ({...p, i})).filter(p => p.avg !== null);
  let series = '', labels = '';
  if (data.length) {
    const line = data.map((p, n) => `${n ? 'L' : 'M'}${X(p.i).toFixed(1)} ${Y(p.avg).toFixed(1)}`).join('');
    const area = `${line}L${X(data[data.length - 1].i).toFixed(1)} ${Y(0)}L${X(data[0].i).toFixed(1)} ${Y(0)}Z`;
    series = `<path class="ch-area" d="${area}"/><path class="ch-line" d="${line}"/>`;
    series += data.map(p => `<circle class="ch-dot" cx="${X(p.i).toFixed(1)}" cy="${Y(p.avg).toFixed(1)}" r="${data.length > 18 ? 3.5 : 4.5}"/>`).join('');
    /* 数値は最新と最高だけに付ける */
    const last = data[data.length - 1];
    const top = data.reduce((a, b) => b.avg > a.avg ? b : a);
    const put = p => {
      const x = clamp(X(p.i), pad.l + 10, W - pad.r);
      labels += `<text class="ch-val" x="${x.toFixed(1)}" y="${(Y(p.avg) - 11).toFixed(1)}" text-anchor="middle">${p.avg.toFixed(1)}</text>`;
    };
    put(last);
    if (top.i !== last.i) put(top);
  }
  const tip = $('#trendTip', box);
  const old = $('svg', box);
  if (old) old.remove();
  const svgStr = `<svg class="ch" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" tabindex="0" role="img" aria-label="${esc(t('trend.a11y', {n:data.length}))}">
    ${grid}${ticks}${series}${labels}
    ${data.length ? '' : `<text class="ch-empty" x="${W / 2}" y="${H / 2}" text-anchor="middle">${esc(t('trend.none'))}</text>`}
    <line class="ch-cross" id="trendCross" x1="0" x2="0" y1="${pad.t}" y2="${Y(0)}" visibility="hidden"/>
    <circle class="ch-ring" id="trendRing" r="7" visibility="hidden"/>
  </svg>`;
  box.insertAdjacentHTML('afterbegin', svgStr);
  const svg = $('svg', box);
  const cross = $('#trendCross', svg), ring = $('#trendRing', svg);

  const select = (p, keepInfo) => {
    if (!p) return;
    const x = X(p.i), y = Y(p.avg);
    cross.setAttribute('x1', x); cross.setAttribute('x2', x); cross.setAttribute('visibility', 'visible');
    ring.setAttribute('cx', x); ring.setAttribute('cy', y); ring.setAttribute('visibility', 'visible');
    tip.hidden = false;
    tip.innerHTML = '';
    const v = document.createElement('b');
    v.textContent = p.avg.toFixed(1);
    const s = document.createElement('span');
    s.textContent = `${pointTitle(p)} ・ ${cupsText(p.n)}`;
    tip.append(v, s);
    const tw = tip.offsetWidth;
    tip.style.left = clamp(x - tw / 2, 2, W - tw - 2) + 'px';
    tip.style.top = Math.max(0, y - 58) + 'px';
    GV.sel = p.id;
    if (!keepInfo) showTrendInfo(p);
  };
  const nearest = clientX => {
    if (!data.length) return null;
    const r = svg.getBoundingClientRect();
    const px = clientX - r.left;
    return data.reduce((a, b) => Math.abs(X(b.i) - px) < Math.abs(X(a.i) - px) ? b : a);
  };
  svg.addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse' || e.buttons) select(nearest(e.clientX), true);
  });
  svg.addEventListener('click', e => select(nearest(e.clientX)));
  svg.addEventListener('pointerleave', () => {
    const cur = data.find(p => p.id === GV.sel);
    if (cur) select(cur, true);
    else { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); ring.setAttribute('visibility', 'hidden'); }
  });
  svg.addEventListener('keydown', e => {
    if (!data.length || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    e.preventDefault();
    const idx = data.findIndex(p => p.id === GV.sel);
    const next = idx < 0 ? data.length - 1 : clamp(idx + (e.key === 'ArrowRight' ? 1 : -1), 0, data.length - 1);
    select(data[next]);
  });
  const current = data.find(p => p.id === GV.sel);
  if (current) select(current, true);
}

function showTrendInfo(p) {
  const box = $('#trendInfo');
  if (!box) return;
  if (!p || !p.recs || !p.recs.length) {
    box.innerHTML = `<p class="chart-note">${esc(t('trend.tapHint'))}</p>`;
    return;
  }
  const list = sortRecords(p.recs);
  box.innerHTML = `<h3 class="month-sep">${esc(pointTitle(p))}</h3>${list.slice(0, 6).map(cardHTML).join('')}${list.length > 6 ? `<p class="muted pad">${esc(t('trend.more', {n:list.length - 6}))}</p>` : ''}`;
}

/* --- 世界地図 --- */
let _mapObs = null, _mapRO = null;
const MapV = {vb:null, cw:0, ch:0, raf:0, bars:[], played:false};

function mapXY(lat, lon) {
  let l = lon;
  while (l < MAP_DATA.L0) l += 360;
  while (l >= MAP_DATA.L0 + 360) l -= 360;
  const y = 1.25 * Math.log(Math.tan(Math.PI / 4 + .4 * lat * Math.PI / 180)) * 180 / Math.PI;
  return [(l - MAP_DATA.L0) * MAP_DATA.S, (MAP_DATA.Y_TOP - y) * MAP_DATA.S];
}
function regionFrame(region) {
  const box = {
    africa: [[47, 12], [-30, 66]],
    asia: [[54, 66], [-30, 214]],
    americas: [[52, -124], [-30, -30]],
  }[region];
  if (!box) return {x:0, y:0, w:MAP_DATA.W, h:MAP_DATA.H};
  const [x0, y0] = mapXY(box[0][0], box[0][1]);
  const [x1, y1] = mapXY(box[1][0], box[1][1]);
  return {x:x0, y:y0, w:x1 - x0, h:y1 - y0};
}
function fitFrame(f, cw, ch) {
  const k = Math.min(cw / f.w, ch / f.h);
  const w = cw / k, h = ch / k;
  return {x:f.x - (w - f.w) / 2, y:f.y - (h - f.h) / 2, w, h, k};
}

function renderMapPanel() {
  const panel = $('#mapPanel');
  if (!panel) return;
  const [, y25n] = mapXY(25, 0);
  const [, y25s] = mapXY(-25, 0);
  const [, y0] = mapXY(0, 0);
  let grat = '';
  for (let lon = -10; lon < 360; lon += 30) {
    const x = (lon - MAP_DATA.L0) * MAP_DATA.S;
    grat += `M${x} -200V${MAP_DATA.H + 200}`;
  }
  for (let lat = -60; lat <= 75; lat += 30) {
    if (lat === 0) continue;
    const [, y] = mapXY(lat, 0);
    grat += `M-400 ${y.toFixed(1)}H${MAP_DATA.W + 400}`;
  }
  panel.innerHTML = `
    <div class="panel-head">
      <h2 id="mapTitle">${esc(t('map.title'))}</h2>
      <button type="button" class="btn btn-sm" data-act="map-replay">${icon('replay', 16)}<span>${esc(t('map.replay'))}</span></button>
    </div>
    <div class="filters">
      <div class="seg seg-sm" role="group" aria-label="${esc(t('map.period'))}">
        ${['month', 'year', 'all'].map(p => `<button type="button" data-act="map-period" data-p="${p}" aria-pressed="${GV.mapPeriod === p}">${esc(t('period.' + p))}</button>`).join('')}
      </div>
      <div class="seg seg-sm" role="group" aria-label="${esc(t('map.region'))}">
        ${['world', 'africa', 'asia', 'americas'].map(p => `<button type="button" data-act="map-region" data-p="${p}" aria-pressed="${GV.region === p}">${esc(t('region.' + p))}</button>`).join('')}
      </div>
    </div>
    <div class="mapwrap" id="mapWrap">
      <svg class="map-base" id="mapBase" preserveAspectRatio="none" aria-hidden="true">
        <path class="map-grat" d="${grat}"/>
        <rect class="map-belt" x="-400" y="${y25n.toFixed(1)}" width="${MAP_DATA.W + 800}" height="${(y25s - y25n).toFixed(1)}"/>
        <path class="map-land" d="${MAP_DATA.land}"/>
        ${Object.entries(MAP_DATA.coffee).map(([k, d]) => `<path class="map-coffee" data-code="${k}" d="${d}"/>`).join('')}
        <path class="map-borders" d="${MAP_DATA.borders}"/>
        <line class="map-eq" x1="-400" x2="${MAP_DATA.W + 400}" y1="${y0.toFixed(1)}" y2="${y0.toFixed(1)}"/>
      </svg>
      <svg class="map-bars" id="mapBars"></svg>
    </div>
    <p class="map-key">${esc(t('map.key'))}</p>
    <div id="mapInfo"></div>
    <div id="mapRank"></div>`;
  const wrap = $('#mapWrap');
  const r = wrap.getBoundingClientRect();
  MapV.cw = r.width; MapV.ch = r.height;
  MapV.vb = fitFrame(regionFrame(GV.region), MapV.cw, MapV.ch);
  applyMapVB();
  buildBars();
  drawBars(reduceMotion() ? 1 : 0);
  renderMapSide();

  _mapRO = new ResizeObserver(() => {
    const q = wrap.getBoundingClientRect();
    if (Math.abs(q.width - MapV.cw) < 2 && Math.abs(q.height - MapV.ch) < 2) return;
    MapV.cw = q.width; MapV.ch = q.height;
    MapV.vb = fitFrame(regionFrame(GV.region), MapV.cw, MapV.ch);
    applyMapVB();
    buildBars();
    drawBars(1);
  });
  _mapRO.observe(wrap);

  /* 棒が画面に入ったときに「ボーン」と出す */
  MapV.played = false;
  if ('IntersectionObserver' in window && !reduceMotion()) {
    _mapObs = new IntersectionObserver(items => {
      if (items.some(i => i.isIntersecting) && !MapV.played) {
        MapV.played = true;
        playBars();
      }
    }, {threshold:.3});
    _mapObs.observe(wrap);
  } else {
    drawBars(1);
  }
}

function applyMapVB() {
  const b = $('#mapBase');
  if (!b || !MapV.vb) return;
  const v = MapV.vb;
  b.setAttribute('viewBox', `${v.x.toFixed(2)} ${v.y.toFixed(2)} ${v.w.toFixed(2)} ${v.h.toFixed(2)}`);
  const o = $('#mapBars');
  o.setAttribute('viewBox', `0 0 ${MapV.cw} ${MapV.ch}`);
  o.setAttribute('width', MapV.cw);
  o.setAttribute('height', MapV.ch);
}

function mapGroups() {
  return rankCountries(activeRecords().filter(periodFilter(GV.mapPeriod)));
}

const BAR_LOW = [122, 88, 56], BAR_HIGH = [246, 222, 170];
function barColor(v) {
  const k = clamp((v - 1) / 4, 0, 1);
  const c = BAR_LOW.map((a, i) => Math.round(a + (BAR_HIGH[i] - a) * k));
  return '#' + c.map(n => n.toString(16).padStart(2, '0')).join('');
}

function buildBars() {
  const overlay = $('#mapBars');
  if (!overlay || !MapV.vb) return;
  const v = MapV.vb, k = v.k;
  const groups = mapGroups();
  const world = GV.region === 'world';
  const bw = world ? clamp(MapV.cw / 74, 6.5, 15) : clamp(MapV.cw / 30, 11, 24);
  const maxH = world ? clamp(MapV.ch * .34, 46, 150) : clamp(MapV.ch * .36, 56, 170);
  const depth = bw * .42, rise = bw * .24;
  const bars = [];
  for (const g of groups) {
    const c = COUNTRY[g.key];
    if (!c) continue;
    const [X, Y] = mapXY(c.lat, c.lon);
    const sx = (X - v.x) * k, sy = (Y - v.y) * k;
    if (sx < -20 || sx > MapV.cw + 20 || sy < -20 || sy > MapV.ch + 40) continue;
    bars.push({key:g.key, g, sx, sy, h:g.avg / 5 * maxH, bw, depth, rise, color:barColor(g.avg)});
  }
  bars.sort((a, b) => a.sy - b.sy);
  const champion = groups[0] && groups[0].key;
  /* ラベルは評価の高い順に置き、重なるものは省く(値は下の一覧で読める) */
  const placed = [];
  [...bars].sort((a, b) => b.g.avg - a.g.avg).forEach(b => {
    const lw = 24, lh = 15;
    const box = {x:b.sx - lw / 2 + b.depth / 2, y:b.sy - b.h - b.rise - lh - 3, w:lw, h:lh};
    b.label = !placed.some(q => box.x < q.x + q.w && q.x < box.x + box.w && box.y < q.y + q.h && q.y < box.y + box.h);
    if (b.label) placed.push(box);
  });

  const [, y25n] = mapXY(25, 0), [, y25s] = mapXY(-25, 0), [, y0] = mapXY(0, 0);
  const [lx] = mapXY(0, 168);
  const labX = clamp((lx - v.x) * k, 8, MapV.cw - 8);
  const anchor = labX > MapV.cw - 60 ? 'end' : labX < 60 ? 'start' : 'middle';
  const guide = (yy, text) => {
    const sy = (yy - v.y) * k;
    return sy > 10 && sy < MapV.ch - 4 ? `<text class="map-guide" x="${labX.toFixed(1)}" y="${(sy - 4).toFixed(1)}" text-anchor="${anchor}">${esc(text)}</text>` : '';
  };
  let html = guide(y25n, t('map.n25')) + guide(y0, t('map.equator')) + guide(y25s, t('map.s25'));
  html += bars.map((b, i) => `<g class="bar${GV.mapSel === b.key ? ' is-sel' : ''}" data-i="${i}" data-act="map-bar" data-key="${esc(b.key)}" tabindex="0" role="button" aria-label="${esc(countryName(b.key))} ${b.g.avg.toFixed(1)}">
      <circle class="bar-ripple" cx="${b.sx.toFixed(1)}" cy="${b.sy.toFixed(1)}" r="0"/>
      <ellipse class="bar-shadow" cx="${(b.sx + b.depth * .5).toFixed(1)}" cy="${(b.sy + 1).toFixed(1)}" rx="${(b.bw * .95).toFixed(1)}" ry="${(b.bw * .36).toFixed(1)}"/>
      <polygon class="bar-side" fill="${mix(b.color, -.34)}"/>
      <polygon class="bar-front" fill="${b.color}"/>
      <polygon class="bar-top" fill="${mix(b.color, .3)}"/>
      <rect class="bar-hit" x="${(b.sx - Math.max(b.bw, 22) / 2).toFixed(1)}" y="${(b.sy - b.h - 24).toFixed(1)}" width="${Math.max(b.bw + b.depth, 22).toFixed(1)}" height="${(b.h + 34).toFixed(1)}"/>
    </g>`).join('');
  /* 数値と王冠は棒に隠れないよう最前面にまとめて描く */
  html += bars.map((b, i) => `${b.label || GV.mapSel === b.key ? `<text class="bar-label" data-i="${i}" x="${(b.sx + b.depth / 2).toFixed(1)}" text-anchor="middle">${b.g.avg.toFixed(1)}</text>` : ''}${b.key === champion ? `<path class="bar-crown" data-i="${i}" d="M-6 4L-7.5-3L-3-.5L0-5L3-.5L7.5-3L6 4Z"/>` : ''}`).join('');
  overlay.innerHTML = html;
  MapV.bars = bars;
  $$('.bar', overlay).forEach((el, i) => {
    bars[i].el = el;
    bars[i].side = $('.bar-side', el);
    bars[i].front = $('.bar-front', el);
    bars[i].top = $('.bar-top', el);
    bars[i].text = $(`.bar-label[data-i="${i}"]`, overlay);
    bars[i].crown = $(`.bar-crown[data-i="${i}"]`, overlay);
    bars[i].ripple = $('.bar-ripple', el);
    bars[i].shadow = $('.bar-shadow', el);
  });
  $$('.map-coffee').forEach(p => p.classList.toggle('has-data', groups.some(g => g.key === p.dataset.code)));
}

function setBar(b, f, age) {
  const h = Math.max(0, b.h * f);
  const {sx, sy, bw, depth, rise} = b;
  const l = sx - bw / 2, r = sx + bw / 2, top = sy - h;
  b.front.setAttribute('points', `${l},${sy} ${r},${sy} ${r},${top} ${l},${top}`);
  b.side.setAttribute('points', `${r},${sy} ${r + depth},${sy - rise} ${r + depth},${top - rise} ${r},${top}`);
  b.top.setAttribute('points', `${l},${top} ${r},${top} ${r + depth},${top - rise} ${l + depth},${top - rise}`);
  b.shadow.setAttribute('opacity', age > 0 ? .5 : 0);
  const labelO = clamp((age - .22) / .22, 0, 1);
  if (b.text) {
    b.text.setAttribute('y', (top - rise - 5).toFixed(1));
    b.text.setAttribute('opacity', labelO);
  }
  if (b.crown) {
    const cy = top - rise - (b.text ? 22 : 9);
    b.crown.setAttribute('transform', `translate(${(sx + depth / 2).toFixed(1)} ${cy.toFixed(1)})`);
    b.crown.setAttribute('opacity', labelO);
  }
  const rp = clamp(age / .55, 0, 1);
  b.ripple.setAttribute('r', (rp * bw * 2.2).toFixed(1));
  b.ripple.setAttribute('opacity', age > 0 && rp < 1 ? (1 - rp) * .8 : 0);
}
function drawBars(f) {
  for (const b of MapV.bars) setBar(b, f, f >= 1 ? 1.2 : 0);
}
/* 跳ねながら止まる。1 を少し超えてから戻るので「ボーン」と出て見える */
const boing = x => x >= 1 ? 1 : 1 - Math.pow(2, -7.5 * x) * Math.cos(x * Math.PI * 3.1);

function playBars() {
  cancelAnimationFrame(MapV.raf);
  const bars = MapV.bars;
  if (!bars.length) return;
  if (reduceMotion()) { drawBars(1); return; }
  /* 西から東へ順に立ち上がる */
  const order = [...bars].sort((a, b) => a.sx - b.sx);
  order.forEach((b, i) => { b.delay = i * 70; });
  const DUR = 950;
  const start = performance.now();
  const frame = now => {
    let live = false;
    for (const b of bars) {
      const age = (now - start - b.delay) / DUR;
      if (age < 1) live = true;
      setBar(b, age <= 0 ? 0 : boing(Math.min(age, 1)), Math.max(0, age));
    }
    if (live) MapV.raf = requestAnimationFrame(frame);
  };
  MapV.raf = requestAnimationFrame(frame);
}

function zoomTo(region) {
  const target = fitFrame(regionFrame(region), MapV.cw, MapV.ch);
  const from = MapV.vb;
  cancelAnimationFrame(MapV.raf);
  const overlay = $('#mapBars');
  overlay.innerHTML = '';
  MapV.bars = [];
  if (reduceMotion()) {
    MapV.vb = target;
    applyMapVB();
    buildBars();
    drawBars(1);
    return;
  }
  const start = performance.now(), DUR = 520;
  const ease = x => x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
  const step = now => {
    const p = clamp((now - start) / DUR, 0, 1), e = ease(p);
    const lerp = key => from[key] + (target[key] - from[key]) * e;
    MapV.vb = {x:lerp('x'), y:lerp('y'), w:lerp('w'), h:lerp('h'), k:MapV.cw / lerp('w')};
    applyMapVB();
    if (p < 1) MapV.raf = requestAnimationFrame(step);
    else {
      MapV.vb = target;
      applyMapVB();
      buildBars();
      drawBars(0);
      playBars();
    }
  };
  MapV.raf = requestAnimationFrame(step);
}

ACTIONS['map-replay'] = () => { buildBars(); drawBars(0); playBars(); };
ACTIONS['map-period'] = el => {
  GV.mapPeriod = el.dataset.p;
  GV.mapSel = null;
  $$('[data-act="map-period"]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.p === GV.mapPeriod)));
  buildBars();
  drawBars(0);
  playBars();
  renderMapSide();
};
ACTIONS['map-region'] = el => {
  if (GV.region === el.dataset.p) return;
  GV.region = el.dataset.p;
  $$('[data-act="map-region"]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.p === GV.region)));
  zoomTo(GV.region);
};
ACTIONS['map-bar'] = el => selectMapCountry(el.dataset.key);
ACTIONS['map-row'] = el => selectMapCountry(el.dataset.key);
ACTIONS['map-see'] = el => seeCountryRecords(el.dataset.key);
function selectMapCountry(key) {
  GV.mapSel = GV.mapSel === key ? null : key;
  /* 省略していたラベルも選んだ棒には出す */
  buildBars();
  drawBars(1);
  renderMapSide();
}

function renderMapSide() {
  const info = $('#mapInfo'), rank = $('#mapRank');
  if (!info || !rank) return;
  const groups = mapGroups();
  const lang = S.settings.lang;
  const sel = groups.find(g => g.key === GV.mapSel);
  if (sel) {
    const c = COUNTRY[sel.key];
    info.innerHTML = `<div class="map-info">
      <button type="button" class="map-info-char" data-act="char-info" data-key="${esc(sel.key)}" aria-label="${esc(countryName(sel.key))}">${charSVG(charCode(sel.key), {pose:'wave'})}</button>
      <div class="map-info-text">
        <h3>${countryFlag(sel.key)} ${esc(countryName(sel.key))}</h3>
        <p class="map-info-num"><b>${sel.avg.toFixed(1)}</b>${starsHTML(sel.avg, 13)}<span>${esc(cupsText(sel.n))}</span></p>
        ${c ? `<p>${esc(lang === 'ja' ? c.dj : c.de)}</p>` : ''}
        <button type="button" class="linkbtn" data-act="map-see" data-key="${esc(sel.key)}">${esc(t('map.seeRecords'))}</button>
      </div>
    </div>`;
  } else {
    info.innerHTML = groups.length ? `<p class="chart-note">${esc(t('map.hint'))}</p>` : `<p class="muted pad">${esc(t('map.none'))}</p>`;
  }
  rank.innerHTML = groups.length ? `<ol class="map-rank">${groups.map((g, i) => `<li>
      <button type="button" data-act="map-row" data-key="${esc(g.key)}" aria-pressed="${GV.mapSel === g.key}">
        <span class="map-rank-no tnum">${i + 1}</span>
        <span class="map-rank-name">${countryFlag(g.key)} ${esc(countryName(g.key))}${COUNTRY[g.key] ? '' : `<small>${esc(t('map.offMap'))}</small>`}</span>
        <span class="map-rank-val tnum"><b>${g.avg.toFixed(1)}</b><small>${esc(cupsText(g.n))}</small></span>
      </button></li>`).join('')}</ol>` : '';
}

/* --- 図鑑 --- */
function renderZukan() {
  const panel = $('#zukanPanel');
  if (!panel) return;
  const have = new Set(activeRecords().map(countryKey));
  const lang = S.settings.lang;
  const got = COUNTRIES.filter(c => have.has(c.c)).length;
  panel.innerHTML = `
    <div class="panel-head">
      <h2 id="zukanTitle">${esc(t('zukan.title'))}</h2>
      <span class="zukan-count tnum">${got} / ${COUNTRIES.length}</span>
    </div>
    <p class="muted zukan-sub">${esc(t('zukan.sub'))}</p>
    ${Object.keys(REGIONS).map(rk => `<h3 class="pick-region">${esc(REGIONS[rk][lang])}</h3>
      <div class="zukan-grid">${COUNTRIES.filter(c => c.r === rk).map(c => `<button type="button" class="zukan-item${have.has(c.c) ? '' : ' is-locked'}" data-act="char-info" data-key="${c.c}">
        <span class="zukan-art">${charSVG(c.c)}</span>
        <span class="zukan-name">${esc(c[lang])}</span>
      </button>`).join('')}</div>`).join('')}`;
}
