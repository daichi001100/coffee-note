/* ==========================================================================
   バックアップファイルの書き出しと読み込み。
   写真も含められる JSON 1 ファイル。読み込みは既定で「統合」なので上書き事故が起きない。
   ========================================================================== */
const BACKUP_APP = 'coffee-techo';
const BACKUP_FORMAT = 1;

function backupHeader() {
  const settings = {};
  SYNCED_SETTINGS.forEach(k => { settings[k] = S.settings[k]; });
  return {
    app: BACKUP_APP, format: BACKUP_FORMAT, schema: SCHEMA, appVersion: APP_VERSION,
    exportedAt: new Date().toISOString(), settings,
  };
}

/* 写真なしの本体(クラウドの世代バックアップにも使う) */
function buildBackupJSON() {
  return JSON.stringify({...backupHeader(), records:[...S.records.values()], photos:[]});
}

const blobToBase64 = blob => new Promise((res, rej) => {
  const fr = new FileReader();
  fr.onload = () => res(String(fr.result).split(',')[1] || '');
  fr.onerror = () => rej(fr.error);
  fr.readAsDataURL(blob);
});
function base64ToBlob(b64, type) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], {type});
}

async function photoBlob(p) {
  const row = await Local.get('photos', p.id).catch(() => null);
  if (row && row.blob) return row.blob;
  if (p.assetId) {
    const res = await fetch('/_blob/' + p.assetId);
    if (res.ok) return res.blob();
  }
  return null;
}

/* 大きな文字列を一度に作らないよう、部品のまま Blob にする */
async function buildBackupBlob({withPhotos}, onProgress) {
  const records = [...S.records.values()];
  const parts = [];
  const head = JSON.stringify({...backupHeader(), records});
  parts.push(head.slice(0, -1), ',"photos":[');
  let missing = 0, done = 0, first = true;
  if (withPhotos) {
    const list = [];
    records.forEach(r => (r.photos || []).forEach(p => list.push(p)));
    for (const p of list) {
      let blob = null;
      try { blob = await photoBlob(p); } catch (e) { blob = null; }
      if (!blob) { missing++; continue; }
      const b64 = await blobToBase64(blob);
      parts.push((first ? '' : ',') + JSON.stringify({id:p.id, type:blob.type || 'image/jpeg', data:b64}));
      first = false;
      done++;
      if (onProgress) onProgress(done, list.length);
    }
  }
  parts.push(']}');
  return {blob:new Blob(parts, {type:'application/json'}), photos:done, missing};
}

/* ファイルを端末へ渡す。Artifact では downloads、単体版では共有シートかダウンロード */
async function deliverFile(filename, blob) {
  const dl = Cloud.downloads || await cap('downloads');
  if (dl) {
    try {
      await dl.save({filename, data:blob});
      return 'saved';
    } catch (e) {
      if (e && e.code === 'declined') return 'declined';
      if (e && e.code === 'rate_limited') return 'busy';
    }
  }
  try {
    const file = new File([blob], filename, {type:'application/json'});
    if (navigator.canShare && navigator.maxTouchPoints > 1 && navigator.canShare({files:[file]})) {
      await navigator.share({files:[file], title:filename});
      return 'saved';
    }
  } catch (e) {
    if (e && e.name === 'AbortError') return 'declined';
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return 'saved';
}

async function exportBackup({withPhotos}, onProgress) {
  const {blob, photos, missing} = await buildBackupBlob({withPhotos}, onProgress);
  const name = `coffee-techo-backup-${todayStr()}.json`;
  const result = await deliverFile(name, blob);
  if (result === 'saved') {
    S.meta.lastFileBackupAt = Date.now();
    await Store.saveMeta();
  }
  return {result, name, size:blob.size, photos, missing};
}

/* --- 読み込み --- */
function parseBackup(text) {
  let data;
  try { data = JSON.parse(text); } catch (e) { throw new Error('invalid'); }
  if (!data || data.app !== BACKUP_APP || !Array.isArray(data.records)) throw new Error('invalid');
  return data;
}

async function applyBackup(data, mode) {
  for (const p of data.photos || []) {
    if (!p || !p.id || !p.data || !String(p.type || '').startsWith('image/')) continue;
    const has = await Local.get('photos', p.id).catch(() => null);
    if (has) continue;
    await Local.put('photos', {id:p.id, blob:base64ToBlob(p.data, p.type), createdAt:Date.now()});
  }
  const res = await Store.restoreRecords(data.records.filter(r => r && r.id), mode);
  if (data.settings) {
    /* 既定の設定のままなら名前や言語も引き継ぐ */
    if (!S.settings.updatedAt) {
      SYNCED_SETTINGS.forEach(k => { if (data.settings[k] !== undefined) S.settings[k] = data.settings[k]; });
      await Store.saveSettings();
    }
  }
  return res;
}

function formatBytes(n) {
  if (n < 1024) return n + ' B';
  if (n < 1048576) return (n / 1024).toFixed(0) + ' KB';
  if (n < 1073741824) return (n / 1048576).toFixed(1) + ' MB';
  return (n / 1073741824).toFixed(2) + ' GB';
}
