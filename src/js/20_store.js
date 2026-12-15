/* ==========================================================================
   保存層。端末内の IndexedDB が土台で、使えないときだけ localStorage に退避する。
   ストアは kv / records / photos / snapshots。消さない・改名しない。
   ========================================================================== */
const DB_NAME = 'coffee_techo';
const DB_VER = 1;
const LS_META = 'coffee_techo_meta';
const LS_FALLBACK = 'coffee_techo_fallback';

const Local = {
  db: null,
  ok: true,
  mem: null,

  open() {
    return new Promise((res, rej) => {
      let q;
      try { q = indexedDB.open(DB_NAME, DB_VER); } catch (e) { rej(e); return; }
      q.onupgradeneeded = () => {
        const d = q.result;
        if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv');
        if (!d.objectStoreNames.contains('records')) d.createObjectStore('records', {keyPath:'id'});
        if (!d.objectStoreNames.contains('photos')) d.createObjectStore('photos', {keyPath:'id'});
        if (!d.objectStoreNames.contains('snapshots')) d.createObjectStore('snapshots', {keyPath:'id'});
      };
      q.onsuccess = () => {
        const d = q.result;
        d.onversionchange = () => { d.close(); Local.db = null; };
        d.onclose = () => { Local.db = null; };
        Local.db = d;
        res(d);
      };
      q.onerror = () => rej(q.error);
      q.onblocked = () => rej(new Error('blocked'));
    });
  },

  async init() {
    try { await Local.open(); }
    catch (e) {
      Local.ok = false;
      let saved = null;
      try { saved = JSON.parse(localStorage.getItem(LS_FALLBACK)); } catch (x) { /* 空のまま */ }
      Local.mem = saved && saved.kv ? {...saved, photos:{}, snapshots:saved.snapshots || {}} : {kv:{}, records:{}, photos:{}, snapshots:{}};
    }
  },

  saveFallback() {
    try { localStorage.setItem(LS_FALLBACK, JSON.stringify({kv:Local.mem.kv, records:Local.mem.records, snapshots:{}})); }
    catch (e) { /* 容量超過。メモリ上には残る */ }
  },

  /* iOS Safari は復帰時に接続が切れることがあるので 1 回だけ開き直す */
  async tx(store, mode, fn) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const d = Local.db || await Local.open();
        return await new Promise((res, rej) => {
          const t = d.transaction(store, mode);
          const r = fn(t.objectStore(store));
          let out;
          if (r) r.onsuccess = () => { out = r.result; };
          t.oncomplete = () => res(out);
          t.onerror = () => rej(t.error);
          t.onabort = () => rej(t.error);
        });
      } catch (e) {
        Local.db = null;
        if (attempt) throw e;
      }
    }
  },

  get(store, key) {
    if (!Local.ok) return Promise.resolve(Local.mem[store][key]);
    return Local.tx(store, 'readonly', s => s.get(key));
  },
  put(store, val, key) {
    if (!Local.ok) {
      Local.mem[store][key ?? val.id] = val;
      Local.saveFallback();
      return Promise.resolve();
    }
    return Local.tx(store, 'readwrite', s => key === undefined ? s.put(val) : s.put(val, key));
  },
  del(store, key) {
    if (!Local.ok) {
      delete Local.mem[store][key];
      Local.saveFallback();
      return Promise.resolve();
    }
    return Local.tx(store, 'readwrite', s => s.delete(key));
  },
  all(store) {
    if (!Local.ok) return Promise.resolve(Object.values(Local.mem[store]));
    return Local.tx(store, 'readonly', s => s.getAll());
  },
};

/* --- 全体の状態 --- */
const DEFAULT_SETTINGS = {
  lang: (navigator.language || 'ja').toLowerCase().startsWith('ja') ? 'ja' : 'en',
  name: 'Daichi',
  format: 'auto',
  defaultInput: 'text',
  inputPrefs: {},
  fingerDraw: 'auto',
  penSeen: false,
  inkWidth: 2.6,
  autoBackup: {on:true, freq:'daily', keep:7},
  cloudBackup: true,
  remindDays: 30,
  hideSamples: false,
  sort: 'new',
  updatedAt: 0,
};
/* 端末ごとに変える設定はクラウドへ送らない */
const SYNCED_SETTINGS = ['lang', 'name', 'defaultInput', 'inkWidth', 'autoBackup', 'cloudBackup', 'remindDays', 'hideSamples'];

const S = {
  settings: {...DEFAULT_SETTINGS, autoBackup:{...DEFAULT_SETTINGS.autoBackup}},
  meta: {},
  records: new Map(),
  loaded: false,
  dataMissing: false,
};

/* --- 記録の形 --- */
function blankRecord() {
  const now = Date.now();
  return {
    id: uid('r'), schema: SCHEMA, createdAt: now, updatedAt: now, deletedAt: null,
    date: todayStr(), time: nowTime(), fav: false,
    name: '', shop: '', price: '',
    form: '', formOther: '', roast: '', grind: '',
    dose: '', temp: '',
    sets: [{t:'', ml:''}],
    country: '', countryText: '', variety: '', farm: '',
    rating: 0,
    taste: {bitter:0, acid:0, body:0, aroma:0, sweet:0},
    memo: '',
    photos: [],
    ink: {},
    mode: {},
  };
}

/* 版ごとの変換。n 番目は「n-1 版の記録を n 版へ」。必ず元の値を残して足す形で書く。 */
const MIGRATIONS = {
  // 2: r => ({...r, 新しい項目: 既定値}),
};

function normalizeRecord(r) {
  const b = blankRecord();
  const out = {...b, ...r};           // 未知のフィールドもそのまま残す
  out.id = r.id || b.id;
  out.taste = {...b.taste, ...(r.taste || {})};
  out.ink = {...(r.ink || {})};
  out.mode = {...(r.mode || {})};
  out.photos = Array.isArray(r.photos) ? r.photos.filter(p => p && p.id) : [];
  out.sets = Array.isArray(r.sets) && r.sets.length ? r.sets.map(x => ({t:'', ml:'', ...x})) : [{t:'', ml:''}];
  out.rating = clamp(+r.rating || 0, 0, 5);
  return out;
}

function upgradeRecord(raw) {
  let r = raw, v = +raw.schema || 0;
  while (v < SCHEMA) {
    v++;
    if (MIGRATIONS[v]) r = MIGRATIONS[v](r);
  }
  const out = normalizeRecord(r);
  out.schema = Math.max(SCHEMA, +raw.schema || 0);   // 新しい版で作られた記録を古く見せない
  return out;
}

/* --- 読み込み --- */
const Store = {
  async load() {
    await Local.init();
    const meta = (await Local.get('kv', 'meta')) || {};
    const stored = (await Local.get('kv', 'settings')) || {};
    S.meta = meta;
    S.settings = {...DEFAULT_SETTINGS, ...stored, autoBackup:{...DEFAULT_SETTINGS.autoBackup, ...(stored.autoBackup || {})}};
    if (!S.settings.inputPrefs) S.settings.inputPrefs = {};

    const raw = await Local.all('records');

    /* 版が変わったら、変換の前に元データのままの控えを作る */
    const isUpdate = (meta.appVersion && meta.appVersion !== APP_VERSION) || (meta.schema !== undefined && meta.schema < SCHEMA);
    if (isUpdate && raw.length) {
      try {
        await Store.putSnapshot(raw, 'pre-update', {from: meta.appVersion});
      } catch (e) { console.warn('pre-update snapshot failed', e); }
    }

    let changed = 0;
    for (const r of raw) {
      const up = upgradeRecord(r);
      S.records.set(up.id, up);
      if ((+r.schema || 0) < SCHEMA) {
        await Local.put('records', up);
        changed++;
      }
    }
    if (changed) console.info('upgraded records', changed);

    /* 以前は記録があったのに空になっていたら知らせる(ブラウザのデータ消去など) */
    let prev = null;
    try { prev = JSON.parse(localStorage.getItem(LS_META)); } catch (e) { /* なし */ }
    if (prev && prev.count > 0 && raw.length === 0) S.dataMissing = true;

    meta.prevVersion = meta.appVersion && meta.appVersion !== APP_VERSION ? meta.appVersion : meta.prevVersion;
    meta.appVersion = APP_VERSION;
    meta.schema = Math.max(SCHEMA, meta.schema || 0);
    if (!meta.firstRunAt) meta.firstRunAt = Date.now();
    await Store.saveMeta();
    S.loaded = true;
  },

  async saveMeta() {
    await Local.put('kv', S.meta, 'meta');
  },

  async saveSettings(sync = true) {
    if (sync) S.settings.updatedAt = Date.now();
    await Local.put('kv', S.settings, 'settings');
    if (sync && typeof Cloud !== 'undefined') Cloud.pushSettingsSoon();
  },

  touchMirror() {
    try {
      const count = [...S.records.values()].filter(r => !r.deletedAt).length;
      localStorage.setItem(LS_META, JSON.stringify({count, at:Date.now()}));
    } catch (e) { /* 使えなくても動く */ }
  },

  /* 記録の保存。保存が終わってから成功を返す */
  async putRecord(rec, opts = {}) {
    if (rec._sample) throw new Error('sample');
    if (!opts.keepTime) rec.updatedAt = Math.max(Date.now(), (rec.updatedAt || 0) + 1);
    S.records.set(rec.id, rec);
    await Local.put('records', rec);
    Store.touchMirror();
    if (!opts.noCloud && typeof Cloud !== 'undefined') Cloud.enqueue(rec.id);
    if (!opts.noSnapshot) Store.maybeAutoSnapshot('save').catch(() => {});
    return rec;
  },

  /* 削除はゴミ箱へ入れるだけ。本当に消すのは purge のみ */
  async trash(id) {
    const r = S.records.get(id);
    if (!r) return;
    r.deletedAt = Date.now();
    await Store.putRecord(r);
  },
  async restore(id) {
    const r = S.records.get(id);
    if (!r) return;
    r.deletedAt = null;
    await Store.putRecord(r);
  },
  async purge(id) {
    const r = S.records.get(id);
    if (!r) return;
    /* クラウドで復活しないよう、中身を消した印だけ残す */
    const tomb = {id:r.id, schema:SCHEMA, purged:true, deletedAt:Date.now(), updatedAt:Math.max(Date.now(), r.updatedAt + 1), photos:[], sets:[], taste:{}, ink:{}, mode:{}, date:r.date};
    const photos = r.photos || [];
    S.records.set(id, tomb);
    await Local.put('records', tomb);
    for (const p of photos) await Local.del('photos', p.id).catch(() => {});
    if (typeof Cloud !== 'undefined') {
      Cloud.enqueue(id);
      Cloud.deleteAssets(photos.map(p => p.assetId).filter(Boolean));
    }
    Store.touchMirror();
  },

  /* --- 世代の控え(スナップショット) --- */
  async putSnapshot(records, reason, extra = {}) {
    const snap = {
      id: uid('s'), at: Date.now(), reason, schema: SCHEMA, ver: APP_VERSION,
      count: records.filter(r => !r.deletedAt && !r.purged).length,
      json: JSON.stringify(records), ...extra,
    };
    await Local.put('snapshots', snap);
    await Store.pruneSnapshots();
    return snap;
  },
  makeSnapshot(reason) {
    return Store.putSnapshot([...S.records.values()], reason);
  },
  async listSnapshots() {
    const all = await Local.all('snapshots');
    return all.sort((a, b) => b.at - a.at);
  },
  async pruneSnapshots() {
    const all = await Store.listSnapshots();
    const keep = clamp(+S.settings.autoBackup.keep || 7, 1, 50);
    const autos = all.filter(s => s.reason === 'auto');
    const others = all.filter(s => s.reason !== 'auto');
    for (const s of autos.slice(keep)) await Local.del('snapshots', s.id);
    for (const s of others.slice(8)) await Local.del('snapshots', s.id);
  },
  async maybeAutoSnapshot(trigger) {
    const a = S.settings.autoBackup;
    if (!a.on || !S.records.size) return false;
    const last = S.meta.lastAutoAt || 0;
    const now = Date.now();
    const due = a.freq === 'save' ? trigger === 'save'
      : a.freq === 'weekly' ? now - last >= 7 * 864e5
      : !last || !sameDay(last, now);
    if (!due) return false;
    await Store.makeSnapshot('auto');
    S.meta.lastAutoAt = now;
    await Store.saveMeta();
    if (typeof Cloud !== 'undefined') Cloud.backupIfDue('auto');
    return true;
  },

  /* 控えの時点へ戻す。今のデータも控えを取ってから、控えにない記録はゴミ箱へ */
  async restoreRecords(incoming, mode) {
    await Store.makeSnapshot('pre-restore');
    const recs = incoming.map(upgradeRecord);
    const base = Date.now();
    let added = 0, updated = 0, kept = 0, i = 0;
    const ids = new Set(recs.map(r => r.id));
    if (mode === 'replace') {
      for (const r of S.records.values()) {
        if (!ids.has(r.id) && !r.deletedAt) {
          r.deletedAt = base;
          r.updatedAt = Math.max(base + (i++), r.updatedAt + 1);
          await Local.put('records', r);
          if (typeof Cloud !== 'undefined') Cloud.enqueue(r.id);
        }
      }
    }
    for (const r of recs) {
      const cur = S.records.get(r.id);
      if (mode === 'merge' && cur && cur.updatedAt >= r.updatedAt) { kept++; continue; }
      if (cur) updated++; else added++;
      if (mode === 'replace') r.updatedAt = Math.max(base + (i++), cur ? cur.updatedAt + 1 : 0);
      S.records.set(r.id, r);
      await Local.put('records', r);
      if (typeof Cloud !== 'undefined') Cloud.enqueue(r.id);
    }
    Store.touchMirror();
    return {added, updated, kept};
  },

  /* 写真の掃除。どの記録・下書き・控えからも参照されない写真だけ消す */
  async gcPhotos() {
    const week = 7 * 864e5;
    if (Date.now() - (S.meta.lastGcAt || 0) < week) return;
    const used = new Set();
    for (const r of S.records.values()) for (const p of r.photos || []) used.add(p.id);
    const draft = await Local.get('kv', 'draft');
    for (const p of draft?.rec?.photos || []) used.add(p.id);
    for (const snap of await Store.listSnapshots()) {
      let recs;
      try { recs = JSON.parse(snap.json); } catch (e) { return; }   // 読めない控えがあれば今回は何も消さない
      for (const r of recs) for (const p of r.photos || []) used.add(p.id);
    }
    for (const p of await Local.all('photos')) {
      if (!used.has(p.id) && Date.now() - (p.createdAt || 0) > week) await Local.del('photos', p.id);
    }
    S.meta.lastGcAt = Date.now();
    await Store.saveMeta();
  },
};

/* --- 画面から使う集合 --- */
function realRecords() {
  return [...S.records.values()].filter(r => !r.deletedAt && !r.purged);
}
function trashedRecords() {
  return [...S.records.values()].filter(r => r.deletedAt && !r.purged).sort((a, b) => b.deletedAt - a.deletedAt);
}
function sampleMode() {
  return S.loaded && !S.settings.hideSamples && realRecords().length === 0 && (typeof Cloud === 'undefined' || Cloud.settled);
}
function activeRecords() {
  return sampleMode() ? sampleRecords() : realRecords();
}
function getRecord(id) {
  if (String(id).startsWith('sample-')) return sampleRecords().find(r => r.id === id) || null;
  const r = S.records.get(id);
  return r && !r.purged ? r : null;
}
