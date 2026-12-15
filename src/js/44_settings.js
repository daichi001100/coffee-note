/* ==========================================================================
   設定: 言語、使用端末、入力、バックアップ
   ========================================================================== */
function segHTML(act, cur, options, label) {
  return `<div class="seg" role="group" aria-label="${esc(label)}">${options.map(([v, text, ic]) =>
    `<button type="button" data-act="${act}" data-v="${v}" aria-pressed="${String(cur) === String(v)}">${ic ? icon(ic, 17) : ''}<span>${esc(text)}</span></button>`).join('')}</div>`;
}

function settingRow(title, help, control, cls = '') {
  return `<div class="srow ${cls}"><div class="srow-text"><h3>${esc(title)}</h3>${help ? `<p>${esc(help)}</p>` : ''}</div><div class="srow-ctl">${control}</div></div>`;
}

function renderSettings() {
  const s = S.settings;
  const a = s.autoBackup;
  const fmt = effectiveFormat();
  const fmtName = {phone:t('device.phone'), tablet:t('device.tablet'), desktop:t('device.desktop')}[fmt];
  const recs = realRecords();
  const photoN = recs.reduce((n, r) => n + (r.photos || []).length, 0);
  const trash = trashedRecords();
  $('#view').innerHTML = `<div class="page settings-page">
    <header class="page-head"><h1>${esc(t('nav.config'))}</h1></header>
    ${missingBannerHTML()}
    <div class="settings-grid">
      <section class="panel" aria-labelledby="st-general">
        <h2 class="panel-title" id="st-general">${esc(t('st.general'))}</h2>
        ${settingRow(t('st.lang'), '', segHTML('set-lang', s.lang, [['ja', '日本語'], ['en', 'English']], t('st.lang')))}
        ${settingRow(t('st.name'), t('st.nameHelp'), `<input class="textin" id="stName" value="${esc(s.name)}" autocomplete="off" aria-label="${esc(t('st.name'))}">`)}
        <div class="srow srow-col">
          <div class="srow-text"><h3>${esc(t('st.device'))}</h3><p>${esc(t('st.deviceHelp', {cur:fmtName}))}</p></div>
          <div class="devices" role="group" aria-label="${esc(t('st.device'))}">
            ${[['auto', 'auto', t('device.auto')], ['phone', 'phone', t('device.phone')], ['tablet', 'tablet', t('device.tablet')], ['desktop', 'desktop', t('device.desktop')]].map(([v, ic, label]) => `<button type="button" class="device" data-act="set-format" data-v="${v}" aria-pressed="${s.format === v}">${icon(ic, 26)}<span>${esc(label)}</span></button>`).join('')}
          </div>
          ${window.innerWidth < 640 && s.format !== 'phone' && s.format !== 'auto' ? `<p class="fhelp">${esc(t('st.deviceNarrow'))}</p>` : ''}
        </div>
      </section>

      <section class="panel" aria-labelledby="st-input">
        <h2 class="panel-title" id="st-input">${esc(t('st.input'))}</h2>
        ${settingRow(t('st.defaultInput'), t('st.defaultInputHelp'), segHTML('set-default-input', s.defaultInput, [['text', t('input.keyboard'), 'keyboard'], ['ink', t('input.ink'), 'pen']], t('st.defaultInput')))}
        ${settingRow(t('st.finger'), t('st.fingerHelp'), segHTML('set-finger', s.fingerDraw, [['auto', t('finger.auto')], ['on', t('finger.on')], ['off', t('finger.off')]], t('st.finger')))}
        ${settingRow(t('st.inkWidth'), '', segHTML('set-ink-width', s.inkWidth, [[1.8, t('ink.thin')], [2.6, t('ink.medium')], [3.8, t('ink.thick')]], t('st.inkWidth')))}
        <div class="srow srow-col"><div class="srow-text"><h3>${esc(t('st.scribble'))}</h3><p>${esc(t('st.scribbleHelp'))}</p></div></div>
      </section>

      <section class="panel panel-wide" aria-labelledby="st-backup">
        <h2 class="panel-title" id="st-backup">${esc(t('st.backup'))}</h2>
        <div class="backup-status">
          <div class="bstat"><b class="tnum">${recs.length}</b><span>${esc(t('st.records'))}</span></div>
          <div class="bstat"><b class="tnum">${photoN}</b><span>${esc(t('st.photos'))}</span></div>
          <div class="bstat"><b class="tnum" id="stUsage">–</b><span>${esc(t('st.usage'))}</span></div>
          <div class="bstat"><b id="stLast">${esc(lastBackupText())}</b><span>${esc(t('st.lastBackup'))}</span></div>
        </div>
        <div class="cloud-status" id="cloudStatus"></div>

        <div class="srow srow-col">
          <div class="srow-text"><h3>${esc(t('st.fileBackup'))}</h3><p>${esc(t('st.fileBackupHelp'))}</p></div>
          <label class="checkrow"><input type="checkbox" id="stWithPhotos" checked><span>${esc(t('st.withPhotos'))}</span></label>
          <div class="btnrow">
            <button type="button" class="btn btn-primary" id="stExport" data-act="backup-export">${icon('download', 18)}<span>${esc(t('st.export'))}</span></button>
            <button type="button" class="btn" data-act="backup-import">${icon('upload', 18)}<span>${esc(t('st.import'))}</span></button>
          </div>
        </div>

        ${settingRow(t('st.auto'), t('st.autoHelp'), segHTML('set-auto', a.on ? 'on' : 'off', [['on', t('common.on')], ['off', t('common.off')]], t('st.auto')))}
        ${settingRow(t('st.freq'), '', segHTML('set-freq', a.freq, [['save', t('freq.save')], ['daily', t('freq.daily')], ['weekly', t('freq.weekly')]], t('st.freq')))}
        ${settingRow(t('st.keep'), t('st.keepHelp'), segHTML('set-keep', a.keep, [[3, '3'], [7, '7'], [14, '14'], [30, '30']], t('st.keep')))}
        ${settingRow(t('st.remind'), t('st.remindHelp'), segHTML('set-remind', s.remindDays, [[0, t('remind.off')], [7, t('remind.days', {n:7})], [14, t('remind.days', {n:14})], [30, t('remind.days', {n:30})]], t('st.remind')))}
        <div class="srow" id="stPersistRow"></div>

        <div class="srow srow-col">
          <div class="srow-text"><h3>${esc(t('st.snapshots'))}</h3><p>${esc(t('st.snapshotsHelp'))}</p></div>
          <div id="snapList"><p class="muted">${esc(t('common.loading'))}</p></div>
          <button type="button" class="btn btn-sm" data-act="snapshot-now">${icon('shield', 16)}<span>${esc(t('st.snapNow'))}</span></button>
        </div>
        <div class="srow srow-col" id="cloudBackupRow" hidden>
          <div class="srow-text"><h3>${esc(t('st.cloudBackups'))}</h3><p>${esc(t('st.cloudBackupsHelp'))}</p></div>
          <div id="cloudList"></div>
        </div>
      </section>

      <section class="panel" aria-labelledby="st-trash">
        <h2 class="panel-title" id="st-trash">${esc(t('st.trash'))}</h2>
        ${trash.length ? `<ul class="trashlist">${trash.map(r => `<li>
            <span class="trash-name">${nameHTML(r, {height:20, maxWidth:150})}<small>${esc(fmtDate(r.date))}</small></span>
            <button type="button" class="btn btn-sm" data-act="trash-restore" data-id="${esc(r.id)}">${esc(t('st.restore'))}</button>
            <button type="button" class="btn btn-sm btn-danger" data-act="trash-purge" data-id="${esc(r.id)}">${esc(t('st.purge'))}</button>
          </li>`).join('')}</ul>` : `<p class="muted">${esc(t('st.trashEmpty'))}</p>`}
      </section>

      <section class="panel" aria-labelledby="st-about">
        <h2 class="panel-title" id="st-about">${esc(t('st.about'))}</h2>
        <p class="about-text">${esc(t('st.aboutText'))}</p>
        <dl class="itable itable-compact">
          <div class="irow"><dt>${esc(t('st.version'))}</dt><dd class="tnum">${APP_VERSION}</dd></div>
          <div class="irow"><dt>${esc(t('st.schema'))}</dt><dd class="tnum">${S.meta.schema || SCHEMA}</dd></div>
        </dl>
        ${settingRow(t('st.samples'), t('st.samplesHelp'), segHTML('set-samples', s.hideSamples ? 'off' : 'on', [['on', t('common.on')], ['off', t('common.off')]], t('st.samples')))}
      </section>
    </div>
  </div>`;
  $('#stName').addEventListener('change', async e => {
    S.settings.name = e.target.value.trim();
    await Store.saveSettings();
    toast(t('common.saved'));
  });
  renderCloudStatus($('#cloudStatus'));
  renderSnapshots();
  renderCloudBackups();
  renderStorageInfo();
}

function lastBackupText() {
  const at = S.meta.lastFileBackupAt;
  if (!at) return t('st.never');
  const days = Math.floor((Date.now() - at) / 864e5);
  return days <= 0 ? t('st.today') : t('st.daysAgo', {n:days});
}
function fmtStamp(ts) {
  return new Date(ts).toLocaleString(S.settings.lang === 'ja' ? 'ja-JP' : 'en-US', {year:'numeric', month:'numeric', day:'numeric', hour:'2-digit', minute:'2-digit'});
}

function renderCloudStatus(el) {
  const st = Cloud.state;
  const pending = Cloud.pending.size;
  let text;
  if (st === 'on') text = t('cloud.onHelp');
  else if (st === 'connecting') text = t('cloud.connectingHelp');
  else if (st === 'error') text = Cloud.note === 'quota' ? t('cloud.quotaHelp') : t('cloud.errorHelp');
  else if (Cloud.offReason === 'standalone') text = t('cloud.standaloneHelp');
  else text = t('cloud.noAccessHelp');
  const err = Cloud.lastError;
  const unsent = err && err.where === 'photo' ? Cloud.unsentPhotoCount() : 0;
  const detail = err ? `${err.where}/${err.code}` : st === 'off' && Cloud.offReason !== 'standalone' ? Cloud.offReason : '';
  el.innerHTML = `${cloudBadgeHTML()}<p>${esc(text)}${pending ? ` ${esc(t('cloud.pending', {n:pending}))}` : ''}${unsent ? ` ${esc(t('cloud.photoPending', {n:unsent}))}` : ''}</p>
    ${detail ? `<p class="cloud-err">${esc(t('cloud.detail', {code:detail}))}</p>` : ''}
    ${st !== 'connecting' && Cloud.offReason !== 'standalone' ? `<button type="button" class="btn btn-sm" data-act="cloud-sync">${icon('replay', 15)}<span>${esc(t('cloud.syncNow'))}</span></button>` : ''}`;
}
ACTIONS['cloud-sync'] = async el => {
  el.disabled = true;
  await Cloud.syncNow();
  const ok = Cloud.state === 'on' && !Cloud.pending.size;
  toast(ok ? t('cloud.synced') : t('cloud.syncFail'), {kind:ok ? '' : 'warn', ms:ok ? 2800 : 6000});
  const pane = $('#cloudStatus');
  if (pane) renderCloudStatus(pane);
};

async function renderStorageInfo() {
  const usage = $('#stUsage');
  const row = $('#stPersistRow');
  try {
    if (navigator.storage && navigator.storage.estimate) {
      const e = await navigator.storage.estimate();
      if (usage && e.usage !== undefined) usage.textContent = formatBytes(e.usage);
    }
  } catch (e) { /* 表示しないだけ */ }
  if (!row) return;
  let persisted = null;
  try {
    if (navigator.storage && navigator.storage.persisted) persisted = await navigator.storage.persisted();
  } catch (e) { persisted = null; }
  if (persisted === null) { row.hidden = true; return; }
  row.innerHTML = `<div class="srow-text"><h3>${esc(t('st.persist'))}</h3><p>${esc(persisted ? t('st.persistOn') : t('st.persistOff'))}</p></div>
    <div class="srow-ctl">${persisted ? `<span class="okmark">${icon('check', 18)}</span>` : `<button type="button" class="btn btn-sm" data-act="persist">${esc(t('st.persistBtn'))}</button>`}</div>`;
}

async function renderSnapshots() {
  const box = $('#snapList');
  if (!box) return;
  let list = [];
  try { list = await Store.listSnapshots(); } catch (e) { list = []; }
  if (!list.length) { box.innerHTML = `<p class="muted">${esc(t('st.snapEmpty'))}</p>`; return; }
  box.innerHTML = `<ul class="snaplist">${list.map(s => `<li>
    <div><strong class="tnum">${esc(fmtStamp(s.at))}</strong><small>${esc(t('snap.' + s.reason))} ・ ${esc(t('st.countN', {n:s.count}))}</small></div>
    <button type="button" class="btn btn-sm" data-act="snap-restore" data-id="${esc(s.id)}">${esc(t('st.snapRestore'))}</button>
  </li>`).join('')}</ul>`;
}

async function renderCloudBackups() {
  const row = $('#cloudBackupRow'), box = $('#cloudList');
  if (!row || !box || !Cloud.coll) return;
  let list = [];
  try { list = await Cloud.listBackups(); } catch (e) { return; }
  if (!list.length || !$('#cloudBackupRow')) return;
  row.hidden = false;
  box.innerHTML = `<ul class="snaplist">${list.map(b => `<li>
    <div><strong class="tnum">${esc(fmtStamp(b.at))}</strong><small>${esc(t('st.countN', {n:b.count}))} ・ v${esc(b.ver || '')}</small></div>
    <button type="button" class="btn btn-sm" data-act="cloud-restore" data-id="${esc(b.id)}">${esc(t('st.snapRestore'))}</button>
  </li>`).join('')}</ul>`;
}

const rerenderSettings = () => { if (currentTab === 'config') renderSettings(); };

ACTIONS['set-lang'] = async el => {
  S.settings.lang = el.dataset.v;
  _samples = null;
  await Store.saveSettings();
  applyFormat();
  render({force:true});
};
ACTIONS['set-format'] = async el => {
  S.settings.format = el.dataset.v;
  await Store.saveSettings(false);
  applyFormat();
  currentTab = null;
  render({force:true});
};
ACTIONS['set-default-input'] = async el => {
  S.settings.defaultInput = el.dataset.v;
  S.settings.inputPrefs = {};
  await Store.saveSettings();
  rerenderSettings();
};
ACTIONS['set-finger'] = async el => {
  S.settings.fingerDraw = el.dataset.v;
  await Store.saveSettings(false);
  applyFingerMode();
  rerenderSettings();
};
ACTIONS['set-ink-width'] = async el => {
  S.settings.inkWidth = +el.dataset.v;
  await Store.saveSettings();
  rerenderSettings();
};
ACTIONS['set-auto'] = async el => {
  S.settings.autoBackup.on = el.dataset.v === 'on';
  await Store.saveSettings();
  rerenderSettings();
};
ACTIONS['set-freq'] = async el => {
  S.settings.autoBackup.freq = el.dataset.v;
  await Store.saveSettings();
  rerenderSettings();
};
ACTIONS['set-keep'] = async el => {
  S.settings.autoBackup.keep = +el.dataset.v;
  await Store.saveSettings();
  await Store.pruneSnapshots();
  rerenderSettings();
};
ACTIONS['set-remind'] = async el => {
  S.settings.remindDays = +el.dataset.v;
  await Store.saveSettings();
  render({force:true});
};
ACTIONS['set-samples'] = async el => {
  S.settings.hideSamples = el.dataset.v === 'off';
  await Store.saveSettings();
  rerenderSettings();
};
ACTIONS['persist'] = async () => {
  let ok = false;
  try { ok = await navigator.storage.persist(); } catch (e) { ok = false; }
  toast(ok ? t('st.persistDone') : t('st.persistNo'));
  renderStorageInfo();
};

/* --- 書き出しと読み込み --- */
ACTIONS['backup-export'] = async el => {
  const withPhotos = $('#stWithPhotos').checked;
  const label = $('span', el);
  const original = label.textContent;
  el.disabled = true;
  try {
    const res = await exportBackup({withPhotos}, (done, total) => {
      label.textContent = t('st.exporting', {done, total});
    });
    if (res.result === 'saved') {
      toast(t('st.exported', {size:formatBytes(res.size)}) + (res.missing ? ` ${t('st.exportMissing', {n:res.missing})}` : ''), {ms:5000});
      rerenderSettings();
    } else if (res.result === 'busy') {
      toast(t('st.exportBusy'));
    }
  } catch (e) {
    console.error(e);
    toast(t('st.exportFail'), {kind:'warn', ms:6000});
  } finally {
    if ($('#stExport')) {
      el.disabled = false;
      label.textContent = original;
    }
  }
};
ACTIONS['backup-import'] = () => $('#inRestore').click();

async function confirmAndApply(data) {
  const n = data.records.filter(r => !r.deletedAt && !r.purged).length;
  const photos = (data.photos || []).length;
  const when = data.exportedAt ? fmtStamp(Date.parse(data.exportedAt)) : '–';
  const mode = await dialog({
    title: t('import.title'),
    body: t('import.body', {n, photos, when}),
    actions: [
      {label:t('import.merge'), value:'merge', kind:'primary'},
      {label:t('import.replace'), value:'replace'},
      {label:t('common.cancel'), value:false},
    ],
  });
  if (!mode) return;
  const res = await applyBackup(data, mode);
  S.dataMissing = false;
  toast(t('import.done', res), {ms:5000});
  render({force:true});
}

function bindRestoreInput() {
  $('#inRestore').addEventListener('change', async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const data = parseBackup(await file.text());
      await confirmAndApply(data);
    } catch (err) {
      console.warn(err);
      toast(t('import.invalid'), {kind:'warn', ms:6000});
    }
  });
}

ACTIONS['snapshot-now'] = async () => {
  await Store.makeSnapshot('manual');
  toast(t('st.snapDone'));
  renderSnapshots();
};
ACTIONS['snap-restore'] = async el => {
  const list = await Store.listSnapshots();
  const snap = list.find(s => s.id === el.dataset.id);
  if (!snap) return;
  const ok = await dialog({
    title: t('st.snapRestoreTitle'),
    body: t('st.snapRestoreBody', {when:fmtStamp(snap.at), n:snap.count}),
    actions: [{label:t('st.snapRestore'), value:true, kind:'primary'}, {label:t('common.cancel'), value:false}],
  });
  if (!ok) return;
  try {
    const res = await Store.restoreRecords(JSON.parse(snap.json), 'replace');
    S.dataMissing = false;
    toast(t('import.done', res), {ms:5000});
    render({force:true});
  } catch (e) {
    console.error(e);
    toast(t('import.invalid'), {kind:'warn'});
  }
};
ACTIONS['cloud-restore'] = async el => {
  try {
    const res = await fetch('/_blob/' + el.dataset.id);
    if (!res.ok) throw new Error('fetch');
    await confirmAndApply(parseBackup(await res.text()));
  } catch (e) {
    console.warn(e);
    toast(t('st.cloudRestoreFail'), {kind:'warn', ms:6000});
  }
};
ACTIONS['trash-restore'] = async el => {
  await Store.restore(el.dataset.id);
  toast(t('st.restored'));
  rerenderSettings();
};
ACTIONS['trash-purge'] = async el => {
  const ok = await dialog({
    title: t('st.purgeTitle'),
    body: t('st.purgeBody'),
    actions: [{label:t('st.purge'), value:true, kind:'danger'}, {label:t('common.cancel'), value:false, kind:'primary'}],
  });
  if (!ok) return;
  await Store.purge(el.dataset.id);
  rerenderSettings();
};
