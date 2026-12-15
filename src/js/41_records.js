/* ==========================================================================
   レシピ記録: 一覧・カレンダー・詳細
   ========================================================================== */
const LV = {q:'', fav:false, view:'list', calY:null, calM:null, calDay:null};

const FORM_LABEL = {bean:'form.bean', ground:'form.ground', cafe:'form.cafe', other:'form.other'};
const ROAST_LABEL = {light:'roast.light', medium:'roast.medium', dark:'roast.dark'};
const GRIND_LABEL = {fine:'grind.fine', mfine:'grind.mfine', medium:'grind.medium', mcoarse:'grind.mcoarse', coarse:'grind.coarse'};

function fmtDate(s) {
  if (!s) return '';
  const d = parseDate(s);
  if (S.settings.lang === 'ja') return `${d.getFullYear()}/${pad2(d.getMonth() + 1)}/${pad2(d.getDate())}`;
  return d.toLocaleDateString('en-US', {year:'numeric', month:'short', day:'numeric'});
}
function fmtMonth(y, m) {
  if (S.settings.lang === 'ja') return `${y}年${m}月`;
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', {year:'numeric', month:'long'});
}
function fmtMonthDay(s) {
  const d = parseDate(s);
  if (S.settings.lang === 'ja') return `${d.getMonth() + 1}月${d.getDate()}日`;
  return d.toLocaleDateString('en-US', {month:'short', day:'numeric'});
}

/* 手書きならインク、そうでなければ文字。どちらもなければ空文字 */
function fieldHTML(r, key, {unit = '', height = 26, maxWidth = 320, scale} = {}) {
  const ink = r.ink && r.ink[key];
  if (r.mode && r.mode[key] === 'ink' && inkHasStrokes(ink)) return inkSVG(ink, {height, maxWidth, scale});
  const v = r[key];
  if (v === '' || v === null || v === undefined) return inkHasStrokes(ink) ? inkSVG(ink, {height, maxWidth, scale}) : '';
  return esc(v) + (unit ? `<span class="unit">${esc(unit)}</span>` : '');
}
function nameHTML(r, opts) {
  return fieldHTML(r, 'name', opts) || esc(t('common.untitled'));
}
function roastLabel(r) { return r.roast ? t(ROAST_LABEL[r.roast] || '') : ''; }
function countryLabelHTML(r) {
  const key = countryKey(r);
  if (key) return `<span class="flag">${countryFlag(key)}</span>${esc(countryName(key))}`;
  if (inkHasStrokes(r.ink && r.ink.country)) return inkSVG(r.ink.country, {height:22, maxWidth:200});
  return '';
}

function coverHTML(r) {
  const p = (r.photos || [])[0];
  if (p && p.thumb) return `<img src="${esc(p.thumb)}" alt="" loading="lazy">`;
  return cupArt(r.id, r.roast, r.form);
}

function greeting() {
  const h = new Date().getHours();
  return h >= 5 && h < 11 ? 'Good Morning,' : h >= 11 && h < 17 ? 'Good Afternoon,' : 'Good Evening,';
}

function sampleBannerHTML() {
  if (!sampleMode()) return '';
  return `<div class="banner" role="status">
    <span class="banner-tag">${esc(t('sample.tag'))}</span>
    <p>${esc(t('sample.text'))}</p>
    <button type="button" class="linkbtn" data-act="hide-samples">${esc(t('sample.hide'))}</button>
  </div>`;
}
function missingBannerHTML() {
  if (!S.dataMissing || realRecords().length) return '';
  return `<div class="banner banner-warn" role="alert">
    <p>${esc(t('missing.text'))}</p>
    <a class="linkbtn" href="#config">${esc(t('missing.link'))}</a>
  </div>`;
}

function renderRecords(route, opts = {}) {
  const view = $('#view');
  const rebuild = currentTab !== 'records' || opts.soft || opts.force || !$('#recItems');
  if (rebuild) {
    const recs = activeRecords();
    const wk = weekStats(recs);
    view.innerHTML = `<div class="rec-layout">
      <div class="rec-pane" id="recPane">
        <div class="page rec-page">
          <header class="hello">
            <div class="hello-text">
              <p class="hello-1">${esc(greeting())}</p>
              <h1 class="hello-2">${esc(S.settings.name || t('app.name'))}</h1>
              <p class="hello-3">${esc(t('hello.sub'))}</p>
              <a class="hello-sync" id="helloSync" href="#config" aria-label="${esc(t('st.backup'))}">${cloudBadgeHTML()}</a>
            </div>
            <svg class="hello-cup" viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path class="steam" d="M26 6c-2 3 2 5 0 8s2 5 0 8"/><path class="steam s2" d="M34 4c-2 3 2 5 0 8s2 5 0 8"/><path class="steam s3" d="M42 6c-2 3 2 5 0 8s2 5 0 8"/><path d="M14 28h36v10a14 14 0 0 1-14 14h-8a14 14 0 0 1-14-14ZM50 31h3a6 6 0 0 1 0 12h-4M12 58h40"/></svg>
          </header>
          ${missingBannerHTML()}
          ${sampleBannerHTML()}
          <section aria-labelledby="wkTitle">
            <h2 class="sec-title" id="wkTitle">${esc(t('week.title'))}</h2>
            <div class="kpis">
              <div class="kpi">${icon('cup', 24)}<b>${wk.n}<small>${esc(t('unit.cups'))}</small></b><span>${esc(t('week.cups'))}</span></div>
              <div class="kpi">${icon('bean', 24)}<b>${Math.round(wk.grams)}<small>g</small></b><span>${esc(t('week.beans'))}</span></div>
              <div class="kpi">${icon('trophy', 24)}<b>${wk.avg === null ? '–' : wk.avg.toFixed(1)}</b><span>${esc(t('week.avg'))}</span></div>
            </div>
          </section>
          <section class="rec-section" aria-labelledby="listTitle">
            <div class="sec-head">
              <h2 class="sec-title" id="listTitle">${esc(t('list.title'))}</h2>
              <div class="seg seg-sm" role="group" aria-label="${esc(t('list.viewLabel'))}">
                <button type="button" data-act="list-view" data-v="list" aria-pressed="${LV.view === 'list'}" aria-label="${esc(t('list.viewList'))}">${icon('list', 17)}</button>
                <button type="button" data-act="list-view" data-v="cal" aria-pressed="${LV.view === 'cal'}" aria-label="${esc(t('list.viewCal'))}">${icon('calendar', 17)}</button>
              </div>
            </div>
            <div class="rec-tools" ${LV.view === 'cal' ? 'hidden' : ''} id="recTools">
              <label class="search">${icon('search', 18)}<input id="recSearch" type="search" placeholder="${esc(t('list.search'))}" value="${esc(LV.q)}" autocomplete="off" aria-label="${esc(t('list.search'))}"></label>
              <button type="button" class="iconbtn${LV.fav ? ' on' : ''}" data-act="toggle-fav-filter" aria-pressed="${LV.fav}" aria-label="${esc(t('list.favOnly'))}" title="${esc(t('list.favOnly'))}">${icon('heart', 20)}</button>
              <label class="iconbtn selectbtn" title="${esc(t('list.sort'))}">${icon('sort', 20)}
                <select id="recSort" aria-label="${esc(t('list.sort'))}">
                  ${['new', 'old', 'best', 'name'].map(k => `<option value="${k}"${S.settings.sort === k ? ' selected' : ''}>${esc(t('sort.' + k))}</option>`).join('')}
                </select>
              </label>
            </div>
            <div id="recItems"></div>
          </section>
        </div>
      </div>
      <div class="rec-detail" id="recDetail"></div>
    </div>`;
    const search = $('#recSearch');
    search.addEventListener('input', () => { LV.q = search.value; renderItems(); });
    $('#recSort').addEventListener('change', e => {
      S.settings.sort = e.target.value;
      Store.saveSettings(false).catch(() => {});
      renderItems();
    });
  }
  LV.open = route.rec || null;
  renderItems();

  const phone = effectiveFormat() === 'phone';
  const r = route.rec ? getRecord(route.rec) : null;
  if (phone) {
    if (r) openSheet(detailHTML(r), 'sheet-detail'), hydratePhotos($('#sheet'));
    else closeSheet();
  } else {
    closeSheet();
    const pane = $('#recDetail');
    if (r) {
      pane.innerHTML = detailHTML(r);
      pane.scrollTop = 0;
      hydratePhotos(pane);
    } else {
      pane.innerHTML = `<div class="detail-empty">${cupArt('empty', 'medium', 'cafe')}<p>${esc(t('detail.pick'))}</p></div>`;
    }
  }
}

function sortRecords(list) {
  const k = S.settings.sort;
  const stamp = r => (r.date || '') + ' ' + (r.time || '');
  const copy = list.slice();
  if (k === 'old') copy.sort((a, b) => stamp(a).localeCompare(stamp(b)));
  else if (k === 'best') copy.sort((a, b) => b.rating - a.rating || stamp(b).localeCompare(stamp(a)));
  else if (k === 'name') copy.sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), S.settings.lang));
  else copy.sort((a, b) => stamp(b).localeCompare(stamp(a)));
  return copy;
}

function matchQuery(r, q) {
  if (!q) return true;
  const key = countryKey(r);
  const hay = [r.name, r.shop, r.memo, r.variety, r.farm, r.countryText, key ? countryName(key, 'ja') : '', key ? countryName(key, 'en') : ''].join(' ').toLowerCase();
  return q.toLowerCase().split(/\s+/).every(w => hay.includes(w));
}

function cardHTML(r) {
  const key = countryKey(r);
  return `<article class="card${LV.open === r.id ? ' is-open' : ''}" role="button" tabindex="0" data-act="open-rec" data-id="${esc(r.id)}">
    <div class="card-img">${coverHTML(r)}</div>
    <div class="card-main">
      <h3 class="card-name">${nameHTML(r, {height:26, maxWidth:190})}</h3>
      <p class="card-sub">${key ? `<span class="flag">${countryFlag(key)}</span>` : ''}${esc(fmtDate(r.date))}<span class="card-time">${esc(r.time || '')}</span></p>
      <p class="card-rate">${starsHTML(r.rating, 14)}${r.rating ? `<span>${r.rating.toFixed(1)}</span>` : ''}</p>
    </div>
    ${r._sample ? '' : `<button type="button" class="favbtn${r.fav ? ' on' : ''}" data-act="fav" data-id="${esc(r.id)}" aria-pressed="${!!r.fav}" aria-label="${esc(t('detail.fav'))}">${icon('heart', 20)}</button>`}
  </article>`;
}

function renderItems() {
  const box = $('#recItems');
  if (!box) return;
  if (LV.view === 'cal') { box.innerHTML = calendarHTML(); return; }
  if (!S.loaded) { box.innerHTML = `<p class="muted pad">${esc(t('common.loading'))}</p>`; return; }
  const all = activeRecords();
  let list = all.filter(r => matchQuery(r, LV.q));
  if (LV.fav) list = list.filter(r => r.fav);
  list = sortRecords(list);
  if (!all.length) {
    const checking = Cloud.state === 'connecting' && !Cloud.settled;
    box.innerHTML = `<div class="empty">${charSVG('__', {pose:'sleep'})}<h3>${esc(checking ? t('empty.checking') : t('empty.title'))}</h3><p>${esc(t('empty.text'))}</p><a class="btn btn-primary" href="#new">${icon('plus', 18)}<span>${esc(t('nav.add'))}</span></a></div>`;
    return;
  }
  if (!list.length) {
    box.innerHTML = `<p class="muted pad">${esc(t('list.noMatch'))}</p>`;
    return;
  }
  const byDate = S.settings.sort === 'new' || S.settings.sort === 'old';
  let html = '', lastMonth = '';
  for (const r of list) {
    const mk = (r.date || '').slice(0, 7);
    if (byDate && mk !== lastMonth) {
      const [y, m] = mk.split('-').map(Number);
      html += `<h4 class="month-sep">${esc(fmtMonth(y, m))}</h4>`;
      lastMonth = mk;
    }
    html += cardHTML(r);
  }
  box.innerHTML = html;
}

/* --- カレンダー --- */
function calendarHTML() {
  const now = new Date();
  const y = LV.calY || now.getFullYear(), m = LV.calM || now.getMonth() + 1;
  const recs = activeRecords().filter(r => inMonth(r, y, m));
  const dim = daysInMonth(y, m);
  const first = (new Date(y, m - 1, 1).getDay() + 6) % 7;   // 月曜始まり
  const prevDim = daysInMonth(m === 1 ? y - 1 : y, m === 1 ? 12 : m - 1);
  const today = todayStr();
  const sel = LV.calDay || (today.startsWith(`${y}-${pad2(m)}`) ? today : null);
  const weekdays = t('cal.weekdays').split(',');
  let cells = '';
  for (let i = 0; i < first; i++) cells += `<span class="cal-cell is-out">${prevDim - first + 1 + i}</span>`;
  for (let d = 1; d <= dim; d++) {
    const id = `${y}-${pad2(m)}-${pad2(d)}`;
    const n = recs.filter(r => r.date === id).length;
    cells += `<button type="button" class="cal-cell${id === sel ? ' is-sel' : ''}${id === today ? ' is-today' : ''}" data-act="cal-day" data-d="${id}" aria-pressed="${id === sel}" aria-label="${esc(fmtMonthDay(id))} ${esc(cupsText(n))}"><span class="cal-d">${d}</span>${n ? `<span class="cal-n">${icon('cup', 11)}${n}</span>` : ''}</button>`;
  }
  const rest = (7 - ((first + dim) % 7)) % 7;
  for (let i = 1; i <= rest; i++) cells += `<span class="cal-cell is-out">${i}</span>`;
  const dayRecs = sel ? sortRecords(activeRecords().filter(r => r.date === sel)) : [];
  return `<div class="cal">
    <div class="cal-head">
      <button type="button" class="iconbtn" data-act="cal-move" data-d="-1" aria-label="${esc(t('common.prev'))}">${icon('back', 18)}</button>
      <strong>${esc(fmtMonth(y, m))}</strong>
      <button type="button" class="iconbtn" data-act="cal-move" data-d="1" aria-label="${esc(t('common.next'))}">${icon('next', 18)}</button>
      <button type="button" class="btn btn-sm cal-today" data-act="cal-today">${esc(t('cal.today'))}</button>
    </div>
    <div class="cal-grid cal-week">${weekdays.map(w => `<span>${esc(w)}</span>`).join('')}</div>
    <div class="cal-grid">${cells}</div>
  </div>
  ${sel ? `<h4 class="month-sep">${esc(t('cal.dayTitle', {d:fmtMonthDay(sel)}))}</h4>${dayRecs.length ? dayRecs.map(cardHTML).join('') : `<p class="muted pad">${esc(t('cal.none'))}</p>`}` : ''}`;
}
ACTIONS['cal-day'] = el => { LV.calDay = el.dataset.d; renderItems(); };
ACTIONS['cal-move'] = el => {
  const now = new Date();
  let y = LV.calY || now.getFullYear(), m = (LV.calM || now.getMonth() + 1) + +el.dataset.d;
  if (m < 1) { m = 12; y--; }
  if (m > 12) { m = 1; y++; }
  LV.calY = y; LV.calM = m; LV.calDay = null;
  renderItems();
};
ACTIONS['cal-today'] = () => { LV.calY = LV.calM = LV.calDay = null; renderItems(); };
ACTIONS['list-view'] = el => {
  LV.view = el.dataset.v;
  $$('[data-act="list-view"]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === LV.view)));
  const tools = $('#recTools');
  if (tools) tools.hidden = LV.view === 'cal';
  renderItems();
};
ACTIONS['toggle-fav-filter'] = el => {
  LV.fav = !LV.fav;
  el.classList.toggle('on', LV.fav);
  el.setAttribute('aria-pressed', String(LV.fav));
  renderItems();
};
ACTIONS['open-rec'] = (el, e) => {
  if (e.target.closest('.favbtn')) return;
  go('r-' + el.dataset.id);
};
ACTIONS['fav'] = async (el, e) => {
  e.stopPropagation();
  const r = S.records.get(el.dataset.id);
  if (!r) return;
  r.fav = !r.fav;
  await Store.putRecord(r);
  $$(`.favbtn[data-id="${CSS.escape(r.id)}"]`).forEach(b => {
    b.classList.toggle('on', r.fav);
    b.setAttribute('aria-pressed', String(r.fav));
  });
};
ACTIONS['hide-samples'] = async () => {
  S.settings.hideSamples = true;
  await Store.saveSettings();
  render({force:true});
};

/* --- 詳細 --- */
function infoRow(label, value) {
  if (!value) return '';
  return `<div class="irow"><dt>${esc(label)}</dt><dd>${value}</dd></div>`;
}

function setsHTML(r) {
  const rows = (r.sets || []).filter(s => s.t || s.ml || inkHasStrokes(s.ink));
  if (!rows.length) return '';
  return `<ol class="setlist">${rows.map((s, i) => `<li><span class="setlist-no">${esc(t('sets.nth', {n:i + 1}))}</span><span class="setlist-t">${s.mode === 'ink' && inkHasStrokes(s.ink) ? inkSVG(s.ink, {height:24, maxWidth:150}) : esc(s.t || '–')}</span><span class="setlist-ml">${s.ml ? esc(s.ml) + ' ml' : ''}</span></li>`).join('')}</ol>`;
}

function detailHTML(r) {
  const key = countryKey(r);
  const phone = effectiveFormat() === 'phone';
  const photos = r.photos || [];
  const hero = photos.length
    ? `<div class="hero-scroll">${photos.map((p, i) => `<img src="${esc(p.thumb || '')}" alt="${esc(t('photo.alt', {n:i + 1}))}" data-photo-id="${esc(p.id)}" data-rec="${esc(r.id)}" data-act="lightbox">`).join('')}</div>${photos.length > 1 ? `<span class="hero-count">${photos.length} ${esc(t('photo.count'))}</span>` : ''}`
    : cupArt(r.id, r.roast, r.form);
  const total = totalBrewSec(r);
  const water = totalWater(r);
  const dose = num(r.dose);
  const ratio = water && dose ? `1 : ${(water / dose).toFixed(1)}` : '';
  const formText = r.form === 'other' ? (fieldHTML(r, 'formOther', {height:22}) || esc(t('form.other'))) : r.form ? esc(t(FORM_LABEL[r.form] || '')) : '';
  const c = key ? COUNTRY[key] : null;
  const memo = fieldHTML(r, 'memo', {scale:1, maxWidth:phone ? 330 : 560});
  const anyTaste = TASTES.some(k => (r.taste || {})[k]);
  return `<article class="detail">
    <div class="hero">
      ${hero}
      <div class="hero-shade"></div>
      <div class="hero-top">
        ${phone ? `<a class="iconbtn glass" href="#records" aria-label="${esc(t('common.back'))}">${icon('back', 22)}</a>` : '<span></span>'}
        <div class="hero-actions">
          ${r._sample
            ? `<a class="btn btn-glass" href="#dup-${esc(r.id)}">${icon('copy', 17)}<span>${esc(t('detail.useRecipe'))}</span></a>`
            : `<a class="btn btn-glass" href="#e-${esc(r.id)}">${icon('edit', 17)}<span>${esc(t('detail.edit'))}</span></a>
               <button type="button" class="iconbtn glass" data-act="detail-more" data-id="${esc(r.id)}" aria-label="${esc(t('detail.more'))}">${icon('dots', 22)}</button>`}
        </div>
      </div>
      <div class="hero-title">
        <h2>${nameHTML(r, {height:38, maxWidth:phone ? 300 : 460})}</h2>
        <p>${key ? `<span class="flag">${countryFlag(key)}</span>` : ''}${esc(t('detail.recordedOn'))} ${esc(fmtDate(r.date))}<span class="card-time">${esc(r.time || '')}</span></p>
      </div>
    </div>
    <div class="detail-body">
      ${r._sample ? `<div class="banner"><span class="banner-tag">${esc(t('sample.tag'))}</span><p>${esc(t('sample.detail'))}</p></div>` : ''}
      <div class="detail-rate">
        ${starsHTML(r.rating, 26)}
        <strong>${r.rating ? r.rating.toFixed(1) : esc(t('detail.unrated'))}</strong>
      </div>
      <div class="detail-grid">
        <dl class="itable">
          ${infoRow(t('field.roast'), r.roast ? esc(roastLabel(r)) : '')}
          ${infoRow(t('field.grind'), r.grind ? esc(t(GRIND_LABEL[r.grind] || '')) : '')}
          ${infoRow(t('field.dose'), fieldHTML(r, 'dose', {unit:' g', height:22}))}
          ${infoRow(t('field.temp'), fieldHTML(r, 'temp', {unit:' ℃', height:22}))}
          ${infoRow(t('field.sets'), total !== null ? `<span class="tnum">${fmtSec(total)}</span>` : setsHTML(r) ? esc(t('sets.handwritten')) : '')}
          ${setsHTML(r) ? `<div class="irow irow-full">${setsHTML(r)}</div>` : ''}
          ${water ? infoRow(t('field.water'), `<span class="tnum">${water} ml</span>${ratio ? `<small class="muted"> (${ratio})</small>` : ''}`) : ''}
          ${infoRow(t('field.country'), countryLabelHTML(r))}
          ${infoRow(t('field.variety'), fieldHTML(r, 'variety', {height:22}))}
          ${infoRow(t('field.farm'), fieldHTML(r, 'farm', {height:22}))}
          ${infoRow(t('field.shop'), fieldHTML(r, 'shop', {height:22}))}
          ${infoRow(t('field.price'), fieldHTML(r, 'price', {unit:' ' + t('unit.yen'), height:22}))}
          ${infoRow(t('field.form'), formText)}
        </dl>
        <div class="detail-side">
          <section class="panel">
            <h3 class="panel-title">${esc(t('taste.title'))}</h3>
            ${anyTaste ? radarSVG(r.taste) : `<p class="muted pad">${esc(t('taste.none'))}</p>`}
          </section>
          ${memo ? `<section class="panel"><h3 class="panel-title">${esc(t('field.memo'))}</h3><div class="memo">${memo}</div></section>` : ''}
        </div>
      </div>
      ${key ? `<section class="origin">
        <div class="origin-char">${charSVG(charCode(key), {pose:'idle'})}</div>
        <div class="origin-text">
          <h3>${esc(countryName(key))}${c ? `<small>${esc(S.settings.lang === 'ja' ? c.nj : c.ne)}</small>` : ''}</h3>
          ${c ? `<p>${esc(S.settings.lang === 'ja' ? c.dj : c.de)}</p>` : ''}
        </div>
      </section>` : ''}
      ${r._sample ? '' : `<div class="detail-actions">
        <button type="button" class="btn${r.fav ? ' on' : ''}" data-act="detail-fav" data-id="${esc(r.id)}" aria-pressed="${!!r.fav}">${icon('heart', 18)}<span>${esc(t('detail.fav'))}</span></button>
        <button type="button" class="btn" data-act="detail-share" data-id="${esc(r.id)}">${icon('share', 18)}<span>${esc(t('detail.share'))}</span></button>
      </div>`}
    </div>
  </article>`;
}

function shareText(r) {
  const key = countryKey(r);
  const lines = [];
  lines.push(r.name || t('common.untitled'));
  if (r.rating) lines.push('★'.repeat(Math.round(r.rating)) + ` ${r.rating.toFixed(1)}`);
  const facts = [
    key && countryName(key), r.variety, r.farm,
    r.roast && roastLabel(r), r.grind && t(GRIND_LABEL[r.grind] || ''),
    r.dose && `${r.dose} g`, r.temp && `${r.temp} ℃`,
  ].filter(Boolean);
  if (facts.length) lines.push(facts.join(' / '));
  const total = totalBrewSec(r);
  if (total !== null) lines.push(`${t('field.sets')} ${fmtSec(total)}`);
  if (r.memo) lines.push(r.memo);
  lines.push(fmtDate(r.date));
  return lines.join('\n');
}

ACTIONS['detail-fav'] = async el => {
  const r = S.records.get(el.dataset.id);
  if (!r) return;
  r.fav = !r.fav;
  await Store.putRecord(r);
  el.classList.toggle('on', r.fav);
  el.setAttribute('aria-pressed', String(r.fav));
  renderItems();
};
ACTIONS['detail-share'] = async el => {
  const r = S.records.get(el.dataset.id);
  if (!r) return;
  const text = shareText(r);
  try {
    if (navigator.share) {
      await navigator.share({text});
      return;
    }
  } catch (e) {
    if (e && e.name === 'AbortError') return;
  }
  try {
    await navigator.clipboard.writeText(text);
    toast(t('detail.copied'));
  } catch (e) {
    toast(t('detail.copyFail'), {kind:'warn'});
  }
};
ACTIONS['detail-more'] = async el => {
  const id = el.dataset.id;
  const choice = await dialog({
    title: t('detail.more'),
    actions: [
      {label:t('detail.duplicate'), value:'dup'},
      {label:t('detail.delete'), value:'del', kind:'danger'},
      {label:t('common.cancel'), value:false},
    ],
  });
  if (choice === 'dup') go('dup-' + id);
  if (choice === 'del') {
    await Store.trash(id);
    go('records');
    render({force:true});
    toast(t('detail.deleted'), {action:{label:t('detail.undo'), fn:async () => {
      await Store.restore(id);
      render({force:true});
    }}});
  }
};
ACTIONS['lightbox'] = el => {
  const wrap = document.createElement('div');
  wrap.className = 'lightbox';
  wrap.innerHTML = `<img src="${esc(el.src)}" alt=""><button type="button" class="iconbtn glass" aria-label="${esc(t('common.close'))}">${icon('close', 22)}</button>`;
  wrap.addEventListener('click', () => wrap.remove());
  document.body.append(wrap);
};
