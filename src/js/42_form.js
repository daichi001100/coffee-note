/* ==========================================================================
   記録フォーム。各項目で手書きとキーボードを選べる。
   入力は 0.8 秒ごとに下書きへ保存する(iOS がカメラ起動でページを再読み込みしても戻せる)。
   ========================================================================== */
let F = null;   // {kind, srcId, rec, dirty, pads:Map, timer}
let _formOpening = false;

const INK_FIELDS = ['name', 'shop', 'price', 'country', 'variety', 'farm', 'dose', 'temp', 'memo', 'formOther'];
const FIELD_DEFS = {
  name:     {label:'field.name', ph:'ph.name', required:true, minH:76, list:'name', wide:true},
  shop:     {label:'field.shop', ph:'ph.shop', minH:64, list:'shop'},
  price:    {label:'field.price', ph:'ph.price', minH:64, mode:'decimal', unit:'unit.yen'},
  variety:  {label:'field.variety', ph:'ph.variety', minH:64, list:'variety'},
  farm:     {label:'field.farm', ph:'ph.farm', minH:64, list:'farm'},
  dose:     {label:'field.dose', ph:'ph.dose', minH:64, mode:'decimal', unitRaw:'g'},
  temp:     {label:'field.temp', ph:'ph.temp', minH:64, mode:'decimal', unitRaw:'℃'},
  formOther:{label:'field.formOther', ph:'ph.formOther', minH:64},
};

function modeOf(key) {
  return F.rec.mode[key] || S.settings.inputPrefs[key] || S.settings.defaultInput || 'text';
}

function markDirty() {
  if (!F) return;
  F.dirty = true;
  clearTimeout(F.draftTimer);
  F.draftTimer = setTimeout(saveDraft, 800);
}
async function saveDraft() {
  if (!F) return;
  try { await Local.put('kv', {rec:F.rec, kind:F.kind, srcId:F.srcId, at:Date.now()}, 'draft'); }
  catch (e) { console.warn('draft', e); }
}
const clearDraft = () => Local.del('kv', 'draft').catch(() => {});

function leaveFormSilently() {
  if (!F) return;
  clearTimeout(F.draftTimer);
  if (F.dirty) saveDraft();
  stopTimer(true);
  destroyPads();
  F = null;
}
function destroyPads() {
  if (!F) return;
  for (const p of F.pads.values()) p.destroy();
  F.pads.clear();
}

async function openForm(kind, id) {
  if (F && F.kind === kind && F.srcId === (id || null)) {
    if (F.rendered === false) { renderForm(); F.rendered = true; }
    return;
  }
  if (_formOpening) return;
  _formOpening = true;
  try {
    if (F) leaveFormSilently();
    let rec = null, dirty = false;
    const draft = await Local.get('kv', 'draft').catch(() => null);
    const sameDraft = draft && draft.kind === kind && (kind === 'new' || draft.srcId === id);
    if (sameDraft) {
      const fresh = Date.now() - draft.at < 30 * 60000;
      const use = fresh || await dialog({
        title: t('draft.title'),
        body: t('draft.body', {when:new Date(draft.at).toLocaleString(S.settings.lang === 'ja' ? 'ja-JP' : 'en-US', {month:'short', day:'numeric', hour:'2-digit', minute:'2-digit'})}),
        actions: [{label:t('draft.resume'), value:true, kind:'primary'}, {label:t('draft.discard'), value:false}],
      });
      if (use) {
        rec = normalizeRecord(draft.rec);
        dirty = true;
        if (fresh) toast(t('draft.restored'));
      } else {
        await clearDraft();
      }
    }
    if (!rec) {
      if (kind === 'edit') {
        const src = S.records.get(id);
        if (!src) { go('records'); return; }
        rec = normalizeRecord(JSON.parse(JSON.stringify(src)));
      } else if (kind === 'dup') {
        const src = getRecord(id);
        const fresh = blankRecord();
        if (src) {
          const c = JSON.parse(JSON.stringify(src));
          rec = normalizeRecord({
            ...fresh, name:c.name, shop:c.shop, price:c.price, form:c.form, formOther:c.formOther,
            roast:c.roast, grind:c.grind, dose:c.dose, temp:c.temp, sets:c.sets,
            country:c.country, countryText:c.countryText, variety:c.variety, farm:c.farm,
            ink:c.ink, mode:c.mode,
          });
        } else rec = fresh;
      } else {
        rec = blankRecord();
      }
    }
    delete rec._sample;
    /* クエリの解決前に別の画面へ移っていたら開かない */
    const cur = parseHash();
    if (cur.form !== kind || (cur.id || null) !== (id || null)) return;
    F = {kind, srcId:id || null, rec, dirty, pads:new Map(), timer:null, rendered:true};
    renderForm();
  } finally {
    _formOpening = false;
  }
}

/* --- 部品 --- */
function modeToggle(field, cur, attrs = '') {
  return `<span class="modepick" role="group" aria-label="${esc(t('input.label'))}">
    <button type="button" data-act="mode" data-field="${field}" data-to="text" aria-pressed="${cur === 'text'}" aria-label="${esc(t('input.keyboard'))}" title="${esc(t('input.keyboard'))}" ${attrs}>${icon('keyboard', 16)}</button>
    <button type="button" data-act="mode" data-field="${field}" data-to="ink" aria-pressed="${cur === 'ink'}" aria-label="${esc(t('input.ink'))}" title="${esc(t('input.ink'))}" ${attrs}>${icon('pen', 16)}</button>
  </span>`;
}

function datalistFor(key) {
  const vals = new Set();
  for (const r of realRecords()) if (r[key]) vals.add(r[key]);
  if (!vals.size) return '';
  return `<datalist id="dl-${key}">${[...vals].slice(0, 40).map(v => `<option value="${esc(v)}"></option>`).join('')}</datalist>`;
}

function fieldRow(key) {
  const d = FIELD_DEFS[key];
  const mode = modeOf(key);
  const ink = mode === 'ink';
  const unit = d.unit ? t(d.unit) : d.unitRaw || '';
  return `<div class="frow${ink ? ' is-ink' : ''}${d.wide ? ' frow-wide' : ''}" data-row="${key}">
    <label class="flabel" for="f-${key}">${esc(t(d.label))}${d.required ? `<em aria-label="${esc(t('input.required'))}">*</em>` : ''}</label>
    ${modeToggle(key, mode)}
    <div class="fctl">
      ${ink
        ? `<div class="inkhost" id="f-${key}" data-ink-field="${key}" data-minh="${d.minH}"></div>`
        : `<div class="finput"><input id="f-${key}" data-bind="${key}" value="${esc(F.rec[key] ?? '')}" placeholder="${esc(t(d.ph))}" ${d.mode ? `inputmode="${d.mode}"` : ''} ${d.list ? `list="dl-${key}"` : ''} autocomplete="off">${unit ? `<span class="funit">${esc(unit)}</span>` : ''}</div>${d.list ? datalistFor(key) : ''}`}
    </div>
  </div>`;
}

function memoRow() {
  const mode = modeOf('memo');
  const ink = mode === 'ink';
  return `<div class="frow frow-memo${ink ? ' is-ink' : ''}" data-row="memo">
    <label class="flabel" for="f-memo">${esc(t('field.memo'))}</label>
    ${modeToggle('memo', mode)}
    <div class="fctl">
      ${ink
        ? `<div class="inkhost" id="f-memo" data-ink-field="memo" data-minh="220"></div>`
        : `<textarea id="f-memo" data-bind="memo" rows="5" placeholder="${esc(t('ph.memo'))}">${esc(F.rec.memo || '')}</textarea>`}
    </div>
  </div>`;
}

function chips(key, options, labels) {
  return `<div class="chips" role="radiogroup" aria-label="${esc(t('field.' + key))}" data-chips="${key}">
    ${options.map(v => `<button type="button" class="chip" role="radio" data-act="chip" data-field="${key}" data-val="${v}" aria-checked="${F.rec[key] === v}">${esc(t(labels[v]))}</button>`).join('')}
  </div>`;
}

function countryRow() {
  const mode = modeOf('country');
  const ink = mode === 'ink';
  const key = countryKey(F.rec);
  return `<div class="frow frow-country${ink ? ' is-ink' : ''}" data-row="country">
    <span class="flabel" id="lb-country">${esc(t('field.country'))}</span>
    ${modeToggle('country', mode)}
    <div class="fctl">
      ${ink ? `<div class="inkhost" id="f-country" data-ink-field="country" data-minh="64"></div>` : ''}
      <button type="button" class="countrybtn" data-act="pick-country" aria-labelledby="lb-country">
        ${key ? `<span class="countrybtn-char">${charSVG(charCode(key))}</span><span>${countryFlag(key)} ${esc(countryName(key))}</span>` : `<span class="muted">${esc(ink ? t('country.pickForGraph') : t('country.pick'))}</span>`}
        ${icon('next', 16)}
      </button>
      ${ink ? `<p class="fhelp">${esc(t('country.inkHelp'))}</p>` : ''}
    </div>
  </div>`;
}

function setsRows() {
  const sets = F.rec.sets;
  const total = totalBrewSec(F.rec);
  const water = totalWater(F.rec);
  return `<div class="sets" id="setsBox">
    ${sets.map((s, i) => {
      const mode = s.mode || S.settings.inputPrefs.sets || S.settings.defaultInput || 'text';
      const ink = mode === 'ink';
      return `<div class="setrow${ink ? ' is-ink' : ''}" data-set="${i}">
        <span class="setno">${esc(t('sets.nth', {n:i + 1}))}</span>
        ${ink
          ? `<div class="inkhost" data-ink-field="set:${i}" data-minh="56"></div>`
          : `<input class="settime tnum" id="set-t-${i}" data-set-t="${i}" value="${esc(s.t || '')}" inputmode="numeric" placeholder="00:30" aria-label="${esc(t('sets.time', {n:i + 1}))}" autocomplete="off">`}
        <div class="finput setml"><input id="set-ml-${i}" data-set-ml="${i}" value="${esc(s.ml || '')}" inputmode="decimal" placeholder="${esc(t('sets.mlPh'))}" aria-label="${esc(t('sets.ml', {n:i + 1}))}" autocomplete="off"><span class="funit">ml</span></div>
        <span class="modepick" role="group" aria-label="${esc(t('input.label'))}">
          <button type="button" data-act="set-mode" data-i="${i}" data-to="text" aria-pressed="${!ink}" aria-label="${esc(t('input.keyboard'))}">${icon('keyboard', 16)}</button>
          <button type="button" data-act="set-mode" data-i="${i}" data-to="ink" aria-pressed="${ink}" aria-label="${esc(t('input.ink'))}">${icon('pen', 16)}</button>
        </span>
        <button type="button" class="iconbtn iconbtn-sm" data-act="set-del" data-i="${i}" aria-label="${esc(t('sets.remove', {n:i + 1}))}" ${sets.length < 2 ? 'disabled' : ''}>${icon('close', 16)}</button>
      </div>`;
    }).join('')}
    <div class="sets-foot">
      <button type="button" class="btn btn-sm" data-act="set-add">${icon('plus', 16)}<span>${esc(t('sets.add'))}</span></button>
      <p class="sets-total tnum" id="setsTotal">${esc(t('sets.total'))} ${total !== null ? fmtSec(total) : '--:--'}${water ? ` ・ ${water} ml` : ''}</p>
    </div>
  </div>`;
}

function photosHTML() {
  const list = F.rec.photos;
  return `<div class="photos" id="photosBox">
    ${list.map((p, i) => `<figure class="ph">
      <img src="${esc(p.thumb || '')}" alt="${esc(t('photo.alt', {n:i + 1}))}" data-photo-id="${esc(p.id)}">
      ${i === 0 ? `<figcaption>${esc(t('photo.cover'))}</figcaption>` : `<button type="button" class="ph-cover" data-act="photo-cover" data-i="${i}">${esc(t('photo.makeCover'))}</button>`}
      <button type="button" class="ph-del" data-act="photo-del" data-i="${i}" aria-label="${esc(t('photo.remove', {n:i + 1}))}">${icon('close', 15)}</button>
    </figure>`).join('')}
    ${list.length < 6 ? `<button type="button" class="ph-add" data-act="photo-camera">${icon('camera', 26)}<span>${esc(t('photo.camera'))}</span></button>
    <button type="button" class="ph-add" data-act="photo-library">${icon('image', 26)}<span>${esc(t('photo.library'))}</span></button>` : ''}
  </div>`;
}

function renderForm() {
  const r = F.rec;
  const anyInk = INK_FIELDS.some(k => modeOf(k) === 'ink');
  const title = F.kind === 'edit' ? t('form.titleEdit') : t('form.titleNew');
  const sh = openSheet(`<div class="form" id="form">
    <header class="form-head">
      <button type="button" class="iconbtn" data-act="form-back" aria-label="${esc(t('common.back'))}">${icon('back', 22)}</button>
      <h1>${esc(title)}</h1>
      <button type="button" class="btn btn-primary form-save" data-act="form-save">${icon('check', 18)}<span>${esc(t('common.save'))}</span></button>
    </header>
    <div class="form-scroll" id="formScroll">
      <div class="form-inner">
        <div class="form-switch">
          <span>${esc(t('input.all'))}</span>
          <div class="seg seg-sm" role="group" aria-label="${esc(t('input.all'))}">
            <button type="button" data-act="mode-all" data-to="text" aria-pressed="${!anyInk}">${icon('keyboard', 16)}<span>${esc(t('input.keyboard'))}</span></button>
            <button type="button" data-act="mode-all" data-to="ink" aria-pressed="${anyInk}">${icon('pen', 16)}<span>${esc(t('input.ink'))}</span></button>
          </div>
        </div>

        <section class="fsec fsec-photo" id="sec-photo" aria-label="${esc(t('sec.photo'))}">
          <h2 class="fsec-title">${esc(t('sec.photo'))}</h2>
          ${photosHTML()}
          <p class="fhelp">${esc(t('photo.help'))}</p>
        </section>

        <section class="fsec fsec-rate" aria-label="${esc(t('field.rating'))}">
          <div class="rate-row">
            <div>
              <h2 class="fsec-title">${esc(t('field.rating'))}</h2>
              <p class="rate-val"><b id="rateVal">${r.rating ? r.rating.toFixed(1) : '–'}</b><span>/ 5</span></p>
            </div>
            ${starInput('rating', r.rating, {half:true, size:40, label:t('field.rating')})}
          </div>
          <div class="date-row">
            <label>${esc(t('field.date'))}<input type="date" id="f-date" data-bind="date" value="${esc(r.date)}"></label>
            <label>${esc(t('field.time'))}<input type="time" id="f-time" data-bind="time" value="${esc(r.time)}"></label>
          </div>
        </section>

        <section class="fsec" id="sec-coffee" aria-labelledby="h-coffee">
          <h2 class="fsec-title" id="h-coffee">${esc(t('sec.coffee'))}</h2>
          <div class="fgroup">
            ${fieldRow('name')}
            ${fieldRow('shop')}
            ${fieldRow('price')}
            <div class="frow frow-chips" data-row="form"><span class="flabel">${esc(t('field.form'))}</span>${chips('form', ['bean', 'ground', 'cafe', 'other'], FORM_LABEL)}</div>
            <div id="formOtherBox" ${r.form === 'other' ? '' : 'hidden'}>${r.form === 'other' ? fieldRow('formOther') : ''}</div>
            ${countryRow()}
            ${fieldRow('variety')}
            ${fieldRow('farm')}
          </div>
        </section>

        <section class="fsec" id="sec-brew" aria-labelledby="h-brew">
          <h2 class="fsec-title" id="h-brew">${esc(t('sec.brew'))}</h2>
          <div class="fgroup">
            <div class="frow frow-chips" data-row="roast"><span class="flabel">${esc(t('field.roast'))}</span>${chips('roast', ['light', 'medium', 'dark'], ROAST_LABEL)}</div>
            <div class="frow frow-chips" data-row="grind"><span class="flabel">${esc(t('field.grind'))}</span>${chips('grind', ['fine', 'mfine', 'medium', 'mcoarse', 'coarse'], GRIND_LABEL)}</div>
            ${fieldRow('dose')}
            ${fieldRow('temp')}
          </div>
          <div class="fgroup fgroup-sets">
            <div class="sets-head">
              <h3 class="flabel">${esc(t('field.sets'))}</h3>
              <div class="timer" id="brewTimer">
                <output class="timer-time tnum" id="timerTime">00:00</output>
                <button type="button" class="btn btn-sm" id="timerStart" data-act="timer-toggle">${icon('play', 14)}<span>${esc(t('timer.start'))}</span></button>
                <button type="button" class="btn btn-sm" id="timerLap" data-act="timer-lap" disabled>${esc(t('timer.lap'))}</button>
              </div>
            </div>
            ${setsRows()}
          </div>
        </section>

        <section class="fsec" id="sec-taste" aria-labelledby="h-taste">
          <h2 class="fsec-title" id="h-taste">${esc(t('taste.title'))}</h2>
          <div class="taste-wrap">
            <div class="taste-rows">
              ${TASTES.map(k => `<div class="taste-row"><span>${esc(t('taste.' + k))}</span>${starInput('taste.' + k, r.taste[k], {size:34, label:t('taste.' + k)})}</div>`).join('')}
            </div>
            <div class="taste-radar" id="tasteRadar">${radarSVG(r.taste)}</div>
          </div>
        </section>

        <section class="fsec" id="sec-memo" aria-label="${esc(t('field.memo'))}">
          <h2 class="fsec-title">${esc(t('field.memo'))}</h2>
          <div class="fgroup">${memoRow()}</div>
        </section>
      </div>
    </div>
    <nav class="form-jump" aria-label="${esc(t('jump.label'))}">
      <button type="button" data-act="jump" data-to="sec-coffee" aria-label="${esc(t('sec.coffee'))}">${icon('bean', 22)}</button>
      <button type="button" data-act="jump" data-to="sec-brew" aria-label="${esc(t('sec.brew'))}">${icon('drop', 22)}</button>
      <button type="button" data-act="jump" data-to="sec-taste" aria-label="${esc(t('taste.title'))}">${icon('cup', 22)}</button>
      <button type="button" data-act="jump" data-to="sec-memo" aria-label="${esc(t('field.memo'))}">${icon('note', 22)}</button>
    </nav>
  </div>`, 'sheet-form');
  mountPads(sh);
  hydrateFormPhotos();
  bindForm(sh);
}

function hydrateFormPhotos() {
  $$('#photosBox img[data-photo-id]').forEach(async img => {
    const p = F.rec.photos.find(x => x.id === img.dataset.photoId);
    if (!p) return;
    const u = await photoURL(p);
    if (u) img.src = u;
  });
}

/* --- 手書きの枠 --- */
function padGet(key) {
  if (key.startsWith('set:')) return F.rec.sets[+key.slice(4)]?.ink || null;
  return F.rec.ink[key] || null;
}
function padSet(key, v) {
  if (key.startsWith('set:')) {
    const s = F.rec.sets[+key.slice(4)];
    if (!s) return;
    if (v) s.ink = v; else delete s.ink;
    return;
  }
  if (v) F.rec.ink[key] = v; else delete F.rec.ink[key];
}
function mountPads(root) {
  $$('.inkhost', root).forEach(host => {
    if (host.dataset.mounted) return;
    host.dataset.mounted = '1';
    const key = host.dataset.inkField;
    const old = F.pads.get(key);
    if (old) old.destroy();
    const pad = new InkPad(host, {
      ink: padGet(key),
      minH: +host.dataset.minh || 64,
      label: t('input.ink'),
      onChange: v => { padSet(key, v); markDirty(); },
    });
    F.pads.set(key, pad);
  });
}

function rerenderRow(key) {
  const row = $(`[data-row="${key}"]`);
  if (!row) return;
  const old = F.pads.get(key);
  if (old) { old.destroy(); F.pads.delete(key); }
  const tmp = document.createElement('div');
  tmp.innerHTML = key === 'memo' ? memoRow() : key === 'country' ? countryRow() : fieldRow(key);
  row.replaceWith(tmp.firstElementChild);
  mountPads($('#form'));
}
function rerenderSets() {
  for (const k of [...F.pads.keys()]) {
    if (k.startsWith('set:')) { F.pads.get(k).destroy(); F.pads.delete(k); }
  }
  const box = $('#setsBox');
  const tmp = document.createElement('div');
  tmp.innerHTML = setsRows();
  box.replaceWith(tmp.firstElementChild);
  mountPads($('#form'));
}
function updateTotals() {
  const total = totalBrewSec(F.rec), water = totalWater(F.rec);
  const el = $('#setsTotal');
  if (el) el.textContent = `${t('sets.total')} ${total !== null ? fmtSec(total) : '--:--'}${water ? ` ・ ${water} ml` : ''}`;
}

/* 「130」→「1:30」、「0245」→「02:45」 */
function maskTime(v) {
  const d = String(v).replace(/[^\d:]/g, '');
  if (d.includes(':')) return d.slice(0, 6);
  if (d.length <= 2) return d;
  const sec = d.slice(-2), min = d.slice(0, -2);
  return `${min}:${sec}`;
}
function normTime(v) {
  const sec = parseSec(v);
  return sec === null ? String(v || '').trim() : fmtSec(sec);
}

function bindForm(sh) {
  const box = $('#form', sh);
  box.addEventListener('input', e => {
    const el = e.target;
    if (el.dataset.bind) {
      F.rec[el.dataset.bind] = el.value;
      markDirty();
    } else if (el.dataset.setT !== undefined) {
      const i = +el.dataset.setT;
      el.value = maskTime(el.value);
      F.rec.sets[i].t = el.value;
      updateTotals();
      markDirty();
    } else if (el.dataset.setMl !== undefined) {
      F.rec.sets[+el.dataset.setMl].ml = el.value;
      updateTotals();
      markDirty();
    }
  });
  box.addEventListener('focusout', e => {
    const el = e.target;
    if (el.dataset.setT !== undefined) {
      el.value = normTime(el.value);
      F.rec.sets[+el.dataset.setT].t = el.value;
      updateTotals();
    }
  });
  box.addEventListener('starchange', e => {
    const {key, value} = e.detail;
    if (key === 'rating') {
      F.rec.rating = value;
      $('#rateVal').textContent = value ? value.toFixed(1) : '–';
    } else if (key.startsWith('taste.')) {
      F.rec.taste[key.slice(6)] = value;
      $('#tasteRadar').innerHTML = radarSVG(F.rec.taste);
    }
    markDirty();
  });
}

ACTIONS['mode'] = el => {
  const key = el.dataset.field, to = el.dataset.to;
  if (!F || modeOf(key) === to) return;
  F.rec.mode[key] = to;
  S.settings.inputPrefs[key] = to;
  Store.saveSettings(false).catch(() => {});
  rerenderRow(key);
  syncModeAll();
  markDirty();
};
function syncModeAll() {
  const anyInk = INK_FIELDS.some(k => modeOf(k) === 'ink');
  $$('[data-act="mode-all"]').forEach(b => b.setAttribute('aria-pressed', String((b.dataset.to === 'ink') === anyInk)));
}
ACTIONS['mode-all'] = el => {
  if (!F) return;
  const to = el.dataset.to;
  INK_FIELDS.forEach(k => {
    F.rec.mode[k] = to;
    S.settings.inputPrefs[k] = to;
  });
  F.rec.sets.forEach(s => { s.mode = to; });
  S.settings.inputPrefs.sets = to;
  Store.saveSettings(false).catch(() => {});
  ['name', 'shop', 'price', 'country', 'variety', 'farm', 'dose', 'temp', 'memo'].forEach(rerenderRow);
  if (F.rec.form === 'other') rerenderRow('formOther');
  rerenderSets();
  syncModeAll();
  markDirty();
};
ACTIONS['chip'] = el => {
  if (!F) return;
  const key = el.dataset.field;
  const val = F.rec[key] === el.dataset.val ? '' : el.dataset.val;
  F.rec[key] = val;
  $$(`[data-chips="${key}"] .chip`).forEach(b => b.setAttribute('aria-checked', String(b.dataset.val === val)));
  if (key === 'form') {
    const box = $('#formOtherBox');
    const old = F.pads.get('formOther');
    if (old) { old.destroy(); F.pads.delete('formOther'); }
    box.hidden = val !== 'other';
    box.innerHTML = val === 'other' ? fieldRow('formOther') : '';
    mountPads(box);
  }
  markDirty();
};
ACTIONS['jump'] = el => {
  const target = $('#' + el.dataset.to);
  if (target) target.scrollIntoView({behavior:reduceMotion() ? 'auto' : 'smooth', block:'start'});
};

/* --- セット --- */
ACTIONS['set-add'] = () => {
  if (!F) return;
  F.rec.sets.push({t:'', ml:''});
  rerenderSets();
  markDirty();
};
ACTIONS['set-del'] = el => {
  if (!F || F.rec.sets.length < 2) return;
  F.rec.sets.splice(+el.dataset.i, 1);
  rerenderSets();
  updateTotals();
  markDirty();
};
ACTIONS['set-mode'] = el => {
  if (!F) return;
  const s = F.rec.sets[+el.dataset.i];
  if (!s) return;
  s.mode = el.dataset.to;
  S.settings.inputPrefs.sets = el.dataset.to;
  Store.saveSettings(false).catch(() => {});
  rerenderSets();
  markDirty();
};

/* --- 抽出タイマー。「次のセットへ」で、その区間の時間を今のセットに入れる --- */
const Timer = {running:false, start:0, lapStart:0, iv:null, wake:null};
function timerText(ms) { return fmtSec(Math.floor(ms / 1000)); }
function tickTimer() {
  const el = $('#timerTime');
  if (el) el.textContent = timerText(Date.now() - Timer.start);
}
function nextEmptySet() {
  const i = F.rec.sets.findIndex(s => !s.t && !inkHasStrokes(s.ink));
  if (i >= 0) return i;
  F.rec.sets.push({t:'', ml:''});
  return F.rec.sets.length - 1;
}
function recordLap() {
  const lap = Date.now() - Timer.lapStart;
  Timer.lapStart = Date.now();
  const i = nextEmptySet();
  F.rec.sets[i].t = timerText(lap);
  F.rec.sets[i].mode = 'text';
  rerenderSets();
  updateTotals();
  markDirty();
}
function stopTimer(silent) {
  if (!Timer.running) return;
  Timer.running = false;
  clearInterval(Timer.iv);
  if (Timer.wake) { Timer.wake.release().catch(() => {}); Timer.wake = null; }
  if (silent) return;
  recordLap();
  const s = $('#timerStart'), l = $('#timerLap');
  if (s) s.innerHTML = `${icon('play', 14)}<span>${esc(t('timer.start'))}</span>`;
  if (l) l.disabled = true;
}
ACTIONS['timer-toggle'] = async () => {
  if (!F) return;
  if (Timer.running) { stopTimer(); return; }
  Timer.running = true;
  Timer.start = Timer.lapStart = Date.now();
  Timer.iv = setInterval(tickTimer, 250);
  tickTimer();
  $('#timerStart').innerHTML = `${icon('stop', 14)}<span>${esc(t('timer.stop'))}</span>`;
  $('#timerLap').disabled = false;
  try { if (navigator.wakeLock) Timer.wake = await navigator.wakeLock.request('screen'); } catch (e) { /* 画面が消えても計測は続く */ }
};
ACTIONS['timer-lap'] = () => { if (F && Timer.running) recordLap(); };

/* --- 生産国の選択 --- */
ACTIONS['pick-country'] = () => {
  if (!F) return;
  const lang = S.settings.lang;
  const list = q => {
    const s = q.trim().toLowerCase();
    let html = '';
    for (const rk of Object.keys(REGIONS)) {
      const items = COUNTRIES.filter(c => c.r === rk && (!s || c.ja.toLowerCase().includes(s) || c.en.toLowerCase().includes(s) || c.alias.some(a => a.includes(s))));
      if (!items.length) continue;
      html += `<h3 class="pick-region">${esc(REGIONS[rk][lang])}</h3><div class="pick-grid">${items.map(c => `<button type="button" class="pick-item${F.rec.country === c.c ? ' on' : ''}" data-c="${c.c}"><span class="pick-char">${charSVG(c.c)}</span><span class="pick-name">${c.f} ${esc(c[lang])}</span></button>`).join('')}</div>`;
    }
    if (s && !matchCountry(q)) html += `<button type="button" class="btn pick-custom" data-custom="${esc(q.trim())}">${icon('plus', 16)}<span>${esc(t('country.addCustom', {name:q.trim()}))}</span></button>`;
    return html || `<p class="muted pad">${esc(t('list.noMatch'))}</p>`;
  };
  const wrap = document.createElement('div');
  wrap.className = 'dlg-wrap dlg-wrap-sheet';
  wrap.innerHTML = `<div class="dlg dlg-country" role="dialog" aria-modal="true" aria-label="${esc(t('field.country'))}">
    <header class="dlg-head">
      <h2 class="dlg-title">${esc(t('field.country'))}</h2>
      <button type="button" class="iconbtn" data-x aria-label="${esc(t('common.close'))}">${icon('close', 20)}</button>
    </header>
    <label class="search">${icon('search', 18)}<input id="countrySearch" type="search" placeholder="${esc(t('country.search'))}" autocomplete="off" aria-label="${esc(t('country.search'))}"></label>
    <div class="pick-list" id="pickList">${list('')}</div>
    <div class="dlg-foot">
      <button type="button" class="btn" data-clear>${esc(t('country.clear'))}</button>
    </div>
  </div>`;
  document.body.append(wrap);
  const close = () => wrap.remove();
  const apply = (code, text) => {
    F.rec.country = code;
    F.rec.countryText = text;
    rerenderRow('country');
    markDirty();
    close();
  };
  $('#countrySearch', wrap).addEventListener('input', e => { $('#pickList', wrap).innerHTML = list(e.target.value); });
  wrap.addEventListener('click', e => {
    if (e.target === wrap || e.target.closest('[data-x]')) return close();
    const it = e.target.closest('.pick-item');
    if (it) return apply(it.dataset.c, '');
    const cu = e.target.closest('[data-custom]');
    if (cu) return apply('', cu.dataset.custom);
    if (e.target.closest('[data-clear]')) return apply('', '');
  });
};

/* --- 写真 --- */
function addPhotoToForm(p) {
  if (!F) return;
  F.rec.photos.push(p);
  $('#photosBox').outerHTML = photosHTML();
  hydrateFormPhotos();
  markDirty();
  saveDraft();
}
async function handlePhotoFiles(files) {
  for (const file of files) {
    if (F && F.rec.photos.length >= 6) { toast(t('photo.limit')); break; }
    try {
      addPhotoToForm(await processPhoto(file));
    } catch (e) {
      toast(t('photo.fail'), {kind:'warn'});
    }
  }
}
ACTIONS['photo-camera'] = async () => {
  if (F && F.dirty) saveDraft();
  const touch = navigator.maxTouchPoints > 0 || matchMedia('(pointer:coarse)').matches;
  /* スマホ・タブレットは標準カメラを開く。パソコンは内蔵カメラを試す */
  if (!touch && navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
    const ok = await openWebcam(addPhotoToForm);
    if (ok) return;
    toast(t('photo.noWebcam'));
  }
  $('#inCamera').click();
};
ACTIONS['photo-library'] = () => $('#inLibrary').click();
ACTIONS['photo-del'] = el => {
  if (!F) return;
  F.rec.photos.splice(+el.dataset.i, 1);
  $('#photosBox').outerHTML = photosHTML();
  hydrateFormPhotos();
  markDirty();
};
ACTIONS['photo-cover'] = el => {
  if (!F) return;
  const [p] = F.rec.photos.splice(+el.dataset.i, 1);
  F.rec.photos.unshift(p);
  $('#photosBox').outerHTML = photosHTML();
  hydrateFormPhotos();
  markDirty();
};

/* --- 保存と戻る --- */
ACTIONS['form-save'] = async () => {
  if (!F) return;
  const r = F.rec;
  const hasName = String(r.name || '').trim() || inkHasStrokes(r.ink.name);
  if (!hasName) {
    const row = $('[data-row="name"]');
    row.classList.add('is-error');
    row.scrollIntoView({behavior:reduceMotion() ? 'auto' : 'smooth', block:'center'});
    toast(t('form.needName'), {kind:'warn'});
    const input = $('#f-name');
    if (input && input.focus && input.tagName === 'INPUT') input.focus({preventScroll:true});
    return;
  }
  stopTimer(!Timer.running);
  /* 自由入力の国名は、一覧にあれば国コードへ結びつける */
  if (!r.country && r.countryText) {
    const m = matchCountry(r.countryText);
    if (m) { r.country = m; r.countryText = ''; }
  }
  r.sets = r.sets.filter((s, i) => s.t || s.ml || inkHasStrokes(s.ink) || i === 0);
  /* フォームでの入力方法を保存する。手書きが空ならキーボード扱い */
  for (const k of INK_FIELDS) {
    const m = modeOf(k);
    if (m === 'ink' && !inkHasStrokes(r.ink[k])) delete r.mode[k];
    else r.mode[k] = m;
  }
  r.sets.forEach(s => {
    const m = s.mode || S.settings.inputPrefs.sets || S.settings.defaultInput;
    s.mode = m === 'ink' && inkHasStrokes(s.ink) ? 'ink' : 'text';
  });
  try {
    const wasFirst = realRecords().length === 0;
    const id = r.id;
    await Store.putRecord(r);
    await clearDraft();
    clearTimeout(F.draftTimer);
    destroyPads();
    F = null;
    currentTab = null;
    if (wasFirst) S.dataMissing = false;
    toast(t('form.saved'));
    go('r-' + id);
  } catch (e) {
    console.error(e);
    toast(t('form.saveFail'), {kind:'warn', ms:6000});
  }
};
ACTIONS['form-back'] = async () => {
  if (!F) return;
  const dest = F.kind === 'edit' ? 'r-' + F.srcId : 'records';
  if (!F.dirty) { leaveAndGo(dest); return; }
  const v = await dialog({
    title: t('form.leaveTitle'),
    body: t('form.leaveBody'),
    actions: [
      {label:t('form.keepEditing'), value:'stay', kind:'primary'},
      {label:t('form.keepDraft'), value:'draft'},
      {label:t('form.discard'), value:'discard', kind:'danger'},
    ],
    dismiss: 'stay',
  });
  if (v === 'stay') return;
  if (v === 'draft') await saveDraft();
  if (v === 'discard') {
    clearTimeout(F.draftTimer);
    F.dirty = false;
    await clearDraft();
  }
  leaveAndGo(dest);
};
function leaveAndGo(hash) {
  const dirty = F && F.dirty;
  if (F) {
    clearTimeout(F.draftTimer);
    stopTimer(true);
    destroyPads();
    F = null;
  }
  closeSheet();
  if (!dirty) clearDraft();
  go(hash);
}

/* カメラの起動などで画面が隠れる前に、下書きを保存する */
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && F && F.dirty) saveDraft();
});

function bindFileInputs() {
  const cam = $('#inCamera'), lib = $('#inLibrary');
  const handler = e => {
    const files = [...e.target.files];
    e.target.value = '';
    if (files.length) handlePhotoFiles(files);
  };
  cam.addEventListener('change', handler);
  lib.addEventListener('change', handler);
}
