/* ==========================================================================
   クラウド同期。claude.ai 上で開いたときだけ動く。
   - 記録: db の data/users/<自分のid>/<記録id> に JSON 文字列で保存(自分だけが読める)
   - 写真: assets にアップロードして id を記録へ入れる
   - 競合は記録ごとに updatedAt が新しい方を採用する
   - 1 文書 256KiB の上限を超える手書きメモは複数文書に分割する
   ========================================================================== */
const DOC_CHUNK = 50000;      // 分割するときの 1 片の文字数(日本語でも 256KiB を超えない)
const DOC_LIMIT = 200 * 1024; // これを超えたら分割する

const Cloud = {
  state: 'off',        // off | connecting | on | error
  settled: false,      // 初回の確認が終わったか(サンプル表示の判定に使う)
  coll: null,
  assets: null,
  downloads: null,
  pending: new Set(),
  busy: false,
  retryTimer: null,
  retryDelay: 4000,
  unsub: null,
  writeOk: true,
  note: '',
  offReason: '',       // standalone | no-db | no-id | denied | write-denied
  lastError: null,     // {where, code, message, at} 画面と診断用
  photoRetryDelay: 30000,
  photoRetryTimer: null,
  _visBound: false,
  _starting: false,
  _diagTimer: null,

  setState(s, note = '') {
    Cloud.state = s;
    Cloud.note = note;
    if (typeof onCloudState === 'function') onCloudState();
  },

  /* 失敗の理由を残す。設定画面に出すので、同期できない原因をあとから確かめられる */
  noteError(where, e) {
    Cloud.lastError = {where, code:(e && e.code) || 'unknown', message:String((e && e.message) || '').slice(0, 160), at:Date.now()};
    console.warn('cloud', where, e);
    Cloud.writeDiag();
  },

  /* 接続の状態だけを自分専用の場所に記録する(記録の中身は含まない) */
  writeDiag() {
    if (!Cloud.coll || !Cloud.writeOk) return;
    clearTimeout(Cloud._diagTimer);
    Cloud._diagTimer = setTimeout(async () => {
      try {
        await Cloud.coll.doc('diag').set({
          kind:'diag', at:Date.now(), ver:APP_VERSION, state:Cloud.state, note:Cloud.note,
          lastError:Cloud.lastError, records:realRecords().length, pending:Cloud.pending.size,
          assets:!!Cloud.assets, downloads:!!Cloud.downloads, idb:Local.ok,
          format:effectiveFormat(), ua:navigator.userAgent.slice(0, 140),
        });
      } catch (e) { console.warn('diag', e && e.code); }
    }, 1500);
  },

  async start() {
    if (Cloud._starting) return;
    Cloud._starting = true;
    Cloud.offReason = '';
    if (!window.claude || typeof window.claude.use !== 'function') {
      Cloud.settled = true;
      Cloud.offReason = 'standalone';
      Cloud._starting = false;
      Cloud.setState('off');
      return;
    }
    Cloud.setState('connecting');
    /* どれだけ待っても 10 秒で端末内モードへ進める。応答が来れば後から同期する */
    const guard = setTimeout(() => {
      if (!Cloud.settled) { Cloud.settled = true; if (typeof onDataChanged === 'function') onDataChanged(); }
    }, 10000);
    try {
      const [db, user, assets, downloads] = await Promise.all([cap('db'), cap('user'), cap('assets'), cap('downloads')]);
      Cloud.downloads = downloads;
      Cloud.assets = assets;
      if (!db || !user) { Cloud.offReason = 'no-db'; throw {code:'not_granted'}; }
      const id = await user.id();
      if (!id) { Cloud.offReason = 'no-id'; throw {code:'not_granted'}; }
      Cloud.coll = db.collection('data/users/' + id);
      Cloud.writeOk = true;
      if (S.meta.cloudUser !== id) {   // 初めての接続、または別アカウント
        S.meta.cloudUser = id;
        S.meta.cloudPullAt = 0;
      }
      try {
        const saved = await Local.get('kv', 'cloudPending');
        (saved || []).forEach(x => Cloud.pending.add(x));
      } catch (e) { /* なし */ }
      await Cloud.queueUnsentPhotos();
      /* 取得に失敗しても、手元の記録を送る処理は止めない */
      try {
        await Cloud.pull();
        await Cloud.pullSettings();
        Cloud.setState('on');
      } catch (e) {
        Cloud.noteError('pull', e);
        Cloud.handleError(e);
      }
      Cloud.settled = true;
      if (Cloud.coll) {
        Cloud.subscribe();
        Cloud.bindVisibility();
        await Cloud.drain();
        Cloud.writeDiag();
        Cloud.backupIfDue('auto');
      }
    } catch (e) {
      Cloud.settled = true;
      Cloud.noteError('connect', e);
      Cloud.handleError(e);
    }
    clearTimeout(guard);
    Cloud._starting = false;
    if (typeof onDataChanged === 'function') onDataChanged();
  },

  bindVisibility() {
    if (Cloud._visBound) return;
    Cloud._visBound = true;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && Cloud.coll) {
        Cloud.pull().catch(e => Cloud.noteError('pull', e));
        Cloud.drain();
      }
    });
  },

  /* 設定画面の「今すぐ同期」。切れていれば接続からやり直す */
  async syncNow() {
    if (!Cloud.coll) { await Cloud.start(); return; }
    Cloud.writeOk = true;
    try {
      await Cloud.pull();
      await Cloud.drain();
      if (!Cloud.pending.size && Cloud.writeOk) Cloud.setState('on');
    } catch (e) {
      Cloud.noteError('sync', e);
      Cloud.handleError(e);
    }
    Cloud.writeDiag();
  },

  handleError(e) {
    const code = e && e.code;
    if (['not_granted', 'capability_disabled', 'capability_removed', 'revoked'].includes(code)) {
      Cloud.coll = null;
      if (!Cloud.offReason) Cloud.offReason = 'denied';
      Cloud.setState('off');
    } else if (code === 'quota_exceeded') {
      Cloud.setState('error', 'quota');
    } else {
      Cloud.setState('error', 'retry');
    }
  },

  /* --- 取得 --- */
  async pull() {
    const coll = Cloud.coll;
    if (!coll) return;
    const full = !S.meta.cloudPullAt;
    const startedAt = Date.now();
    let since = full ? 0 : S.meta.cloudPullAt - 60000;
    const seen = new Set();
    let changed = 0;
    for (;;) {
      const q = coll.where('kind', '==', 'rec').where('updatedAt', '>', since).orderBy('updatedAt').limit(200);
      const snap = await q.get();
      for (const doc of snap.docs) {
        const body = doc.data();
        if (!body) continue;
        seen.add(doc.id);
        if (await Cloud.applyRemote(doc.id, body)) changed++;
        since = Math.max(since, body.updatedAt || 0);
      }
      if (snap.size < 200) break;
    }
    if (full) {  // クラウドにない手元の記録は送る
      for (const r of S.records.values()) if (!seen.has(r.id)) Cloud.pending.add(r.id);
    }
    S.meta.cloudPullAt = startedAt;
    await Store.saveMeta();
    if (changed) {
      Store.touchMirror();
      if (typeof onDataChanged === 'function') onDataChanged();
    }
  },

  async readBody(id, body) {
    if (!body.parts || body.parts <= 1) return body.json;
    let json = body.json;
    for (let i = 1; i < body.parts; i++) {
      const p = await Cloud.coll.doc(`${id}~${i}`).get();
      if (!p.exists) throw {code:'unavailable'};
      json += p.data().json;
    }
    return json;
  },

  async applyRemote(id, body) {
    const local = S.records.get(id);
    const remoteAt = body.updatedAt || 0;
    if (local && local.updatedAt === remoteAt) return false;
    if (local && local.updatedAt > remoteAt) { Cloud.pending.add(id); return false; }
    let rec;
    try { rec = JSON.parse(await Cloud.readBody(id, body)); }
    catch (e) { console.warn('broken cloud doc', id, e); return false; }
    const up = upgradeRecord(rec);
    up.updatedAt = remoteAt;
    S.records.set(id, up);
    await Local.put('records', up);
    Cloud.pending.delete(id);
    return true;
  },

  subscribe() {
    if (Cloud.unsub || !Cloud.coll) return;
    const since = Date.now() - 5000;
    Cloud.unsub = Cloud.coll.where('kind', '==', 'rec').where('updatedAt', '>', since).onSnapshot(async snap => {
      let changed = 0;
      for (const ch of snap.docChanges()) {
        if (ch.type === 'removed') continue;
        const body = ch.doc.data();
        if (body && await Cloud.applyRemote(ch.doc.id, body).catch(() => false)) changed++;
      }
      if (changed) {
        Store.touchMirror();
        if (typeof onDataChanged === 'function') onDataChanged();
      }
    }, e => {
      Cloud.unsub = null;
      Cloud.noteError('listen', e);
      Cloud.handleError(e);
    });
  },

  /* --- 送信 --- */
  enqueue(id) {
    if (String(id).startsWith('sample-')) return;
    Cloud.pending.add(id);
    Local.put('kv', [...Cloud.pending], 'cloudPending').catch(() => {});
    Cloud.drain();
  },

  async drain() {
    if (Cloud.busy || !Cloud.coll || !Cloud.writeOk) return;
    Cloud.busy = true;
    clearTimeout(Cloud.retryTimer);
    try {
      while (Cloud.pending.size) {
        const id = Cloud.pending.values().next().value;
        await Cloud.pushRecord(id);
        Cloud.pending.delete(id);
        await Local.put('kv', [...Cloud.pending], 'cloudPending').catch(() => {});
      }
      Cloud.retryDelay = 4000;
      if (Cloud.lastError && Cloud.lastError.where !== 'photo') Cloud.lastError = null;
      if (Cloud.state !== 'on') Cloud.setState('on');
      else if (typeof onCloudState === 'function') onCloudState();
    } catch (e) {
      const code = e && e.code;
      Cloud.noteError('push', e);
      if (code === 'invalid_argument') {    // 閲覧専用など。今回の訪問では送らない
        Cloud.writeOk = false;
        Cloud.offReason = 'write-denied';
        Cloud.setState('off');
      } else {
        Cloud.handleError(e);
        if (Cloud.coll && code !== 'quota_exceeded') {
          Cloud.retryTimer = setTimeout(() => Cloud.drain(), Cloud.retryDelay);
          Cloud.retryDelay = Math.min(Cloud.retryDelay * 2, 120000);
        }
      }
    } finally {
      Cloud.busy = false;
    }
  },

  async pushRecord(id) {
    const rec = S.records.get(id);
    if (!rec) return;
    /* 写真の送信に失敗しても、記録そのものは必ず送る。写真はあとで送り直す */
    const photoFailed = await Cloud.uploadPhotos(rec);
    if (photoFailed) Cloud.schedulePhotoRetry(id);
    const json = JSON.stringify(rec);
    const bytes = new TextEncoder().encode(JSON.stringify({json})).length;
    const base = {kind:'rec', k:id, updatedAt:rec.updatedAt, deleted:!!rec.deletedAt};
    let parts = 1;
    if (bytes <= DOC_LIMIT) {
      await Cloud.coll.doc(id).set({...base, parts:1, json});
    } else {
      const chunks = [];
      for (let i = 0; i < json.length; i += DOC_CHUNK) chunks.push(json.slice(i, i + DOC_CHUNK));
      parts = chunks.length;
      /* 続きの断片を先に書き、最後に本体を書く。途中で切れても本体は古い状態のまま読める */
      for (let i = 1; i < parts; i++) {
        await Cloud.coll.doc(`${id}~${i}`).set({kind:'part', k:id, updatedAt:rec.updatedAt, json:chunks[i]});
      }
      await Cloud.coll.doc(id).set({...base, parts, json:chunks[0]});
    }
    const prevParts = rec._parts || 1;
    for (let i = parts; i < prevParts; i++) await Cloud.coll.doc(`${id}~${i}`).delete().catch(() => {});
    if (prevParts !== parts) {
      rec._parts = parts;
      await Local.put('records', rec);
    }
  },

  /* 失敗しても例外を投げない。送れなかった写真があれば true を返す */
  async uploadPhotos(rec) {
    if (!Cloud.assets) return false;
    let touched = false, failed = false;
    for (const p of rec.photos || []) {
      if (p.assetId) continue;
      const row = await Local.get('photos', p.id).catch(() => null);
      if (!row || !row.blob) continue;
      try {
        const res = await Cloud.assets.upload(row.blob, {type:'image/jpeg'});
        p.assetId = res.id;
        touched = true;
      } catch (e) {
        Cloud.noteError('photo', e);
        failed = true;
        /* この画面では写真を送れない場合は、今回の訪問では試さない */
        if (e && ['not_granted', 'capability_disabled', 'capability_removed', 'not_uploader'].includes(e.code)) {
          Cloud.assets = null;
          failed = false;
        }
        break;
      }
    }
    if (touched) {
      rec.updatedAt = Math.max(Date.now(), rec.updatedAt + 1);
      await Local.put('records', rec);
    }
    if (touched && !failed && Cloud.lastError && Cloud.lastError.where === 'photo') {
      Cloud.lastError = null;
      Cloud.photoRetryDelay = 30000;
    }
    return failed;
  },

  schedulePhotoRetry(id) {
    clearTimeout(Cloud.photoRetryTimer);
    Cloud.photoRetryTimer = setTimeout(() => Cloud.enqueue(id), Cloud.photoRetryDelay);
    Cloud.photoRetryDelay = Math.min(Cloud.photoRetryDelay * 2, 600000);
  },

  /* 前回送れなかった写真がこの端末にあれば、もう一度送る */
  async queueUnsentPhotos() {
    if (!Cloud.assets) return;
    for (const r of S.records.values()) {
      if (r.purged) continue;
      for (const p of r.photos || []) {
        if (p.assetId) continue;
        const row = await Local.get('photos', p.id).catch(() => null);
        if (row && row.blob) { Cloud.pending.add(r.id); break; }
      }
    }
  },

  unsentPhotoCount() {
    let n = 0;
    for (const r of S.records.values()) {
      if (!r.purged) n += (r.photos || []).filter(p => !p.assetId).length;
    }
    return n;
  },

  deleteAssets(ids) {
    if (!Cloud.assets) return;
    ids.forEach(id => Cloud.assets.delete(id).catch(() => {}));
  },

  /* --- 設定 --- */
  _settingsTimer: null,
  pushSettingsSoon() {
    clearTimeout(Cloud._settingsTimer);
    Cloud._settingsTimer = setTimeout(async () => {
      if (!Cloud.coll || !Cloud.writeOk) return;
      const data = {};
      SYNCED_SETTINGS.forEach(k => { data[k] = S.settings[k]; });
      try {
        await Cloud.coll.doc('settings').set({kind:'settings', updatedAt:S.settings.updatedAt, json:JSON.stringify(data)});
      } catch (e) { /* 次の変更でまた送る */ }
    }, 1200);
  },
  async pullSettings() {
    const snap = await Cloud.coll.doc('settings').get();
    if (!snap.exists) return;
    const body = snap.data();
    if ((body.updatedAt || 0) <= (S.settings.updatedAt || 0)) return;
    try {
      const data = JSON.parse(body.json);
      SYNCED_SETTINGS.forEach(k => { if (data[k] !== undefined) S.settings[k] = data[k]; });
      S.settings.updatedAt = body.updatedAt;
      await Store.saveSettings(false);
      if (typeof onSettingsPulled === 'function') onSettingsPulled();
    } catch (e) { /* 読めなければ手元の設定のまま */ }
  },

  /* --- クラウド上の世代バックアップ(写真は assets にあるので記録だけ) --- */
  async listBackups() {
    if (!Cloud.coll) return [];
    const snap = await Cloud.coll.doc('backups').get();
    return snap.exists ? (snap.data().list || []) : [];
  },
  async backupIfDue(reason) {
    if (!Cloud.assets || !Cloud.coll || !Cloud.writeOk || !S.settings.cloudBackup) return;
    if (!realRecords().length) return;
    const now = Date.now();
    const week = 7 * 864e5;
    if (reason === 'auto' && now - (S.meta.cloudBackupAt || 0) < week) return;
    try {
      const body = buildBackupJSON();
      const res = await Cloud.assets.upload(new Blob([body], {type:'application/json'}), {type:'application/json'});
      const list = await Cloud.listBackups();
      list.unshift({id:res.id, at:now, count:realRecords().length, reason, ver:APP_VERSION});
      const keep = list.slice(0, 6), drop = list.slice(6);
      await Cloud.coll.doc('backups').set({kind:'backups', list:keep});
      drop.forEach(b => Cloud.assets.delete(b.id).catch(() => {}));
      S.meta.cloudBackupAt = now;
      await Store.saveMeta();
    } catch (e) { console.warn('cloud backup skipped', e && e.code); }
  },
};
