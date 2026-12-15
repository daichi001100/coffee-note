/* テスト専用: claude.ai の db / user / assets / downloads を localStorage で模倣する。
   本番のページには入らない。 */
(function () {
  const KEY = '__mock_cloud_docs';
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  let docs = load();
  const save = () => localStorage.setItem(KEY, JSON.stringify(docs));
  const listeners = new Set();
  const notify = () => listeners.forEach(fn => fn());
  const log = [];
  function docRef(path) {
    return {
      id: path.split('/').pop(), path,
      async get() { const d = docs[path]; return {id:path.split('/').pop(), exists:!!d, data:() => d, metadata:{fromCache:false, hasPendingWrites:false}}; },
      async set(body) {
        const failSet = (window.__mockFail || {}).set;
        if (failSet) throw {code:failSet, message:'mock set failure'};
        const size = new TextEncoder().encode(JSON.stringify(body)).length;
        log.push(['set', path, size]);
        if (size > 256 * 1024) throw {code:'invalid_argument', message:'doc too large ' + size};
        docs[path] = JSON.parse(JSON.stringify(body)); save(); notify();
      },
      async delete() { delete docs[path]; save(); notify(); },
    };
  }
  function query(coll, filters = [], order = null, lim = 0) {
    const run = () => {
      let rows = Object.keys(docs).filter(p => p.startsWith(coll + '/') && p.slice(coll.length + 1).indexOf('/') < 0)
        .map(p => ({p, d:docs[p]}));
      for (const [f, op, v] of filters) {
        rows = rows.filter(r => op === '==' ? r.d[f] === v : op === '>' ? r.d[f] > v : true);
      }
      rows.sort((a, b) => order ? (a.d[order] - b.d[order]) : (a.p < b.p ? -1 : 1));
      if (lim) rows = rows.slice(0, lim);
      return rows.map(r => ({id:r.p.split('/').pop(), exists:true, data:() => r.d, metadata:{}}));
    };
    return {
      where: (f, op, v) => query(coll, [...filters, [f, op, v]], order, lim),
      orderBy: f => query(coll, filters, f, lim),
      limit: n => query(coll, filters, order, n),
      async get() { const failGet = (window.__mockFail || {}).get; if (failGet) throw {code:failGet, message:'mock get failure'}; const r = run(); return {docs:r, size:r.length, empty:!r.length, docChanges:() => r.map(doc => ({type:'added', doc})), metadata:{}}; },
      onSnapshot(next) {
        let prev = new Map();
        const fire = () => {
          const r = run();
          const changes = [];
          for (const doc of r) {
            const s = JSON.stringify(doc.data());
            if (prev.get(doc.id) !== s) changes.push({type:prev.has(doc.id) ? 'modified' : 'added', doc});
          }
          prev = new Map(r.map(d => [d.id, JSON.stringify(d.data())]));
          if (changes.length) next({docs:r, size:r.length, empty:!r.length, docChanges:() => changes, metadata:{}});
        };
        listeners.add(fire);
        setTimeout(fire, 0);
        return () => listeners.delete(fire);
      },
      doc: id => docRef(coll + '/' + (id || Math.random().toString(36).slice(2))),
    };
  }
  const db = {
    doc: docRef,
    collection: p => ({path:p, ...query(p)}),
  };
  const assetStore = {};
  const assets = {
    async upload(blob, opts) {
      const failUp = (window.__mockFail || {}).upload;
      if (failUp) throw {code:failUp, message:'mock upload failure'};
      const id = Math.random().toString(16).slice(2).padEnd(32, '0').slice(0, 32);
      assetStore[id] = blob;
      log.push(['upload', id, blob.size, (opts || {}).type]);
      return {id, url:'/_blob/' + id, sizeBytes:blob.size, contentType:(opts || {}).type || blob.type};
    },
    async list() { return {assets:[], usage:{files:0, bytes:0, maxFiles:1000, maxBytes:1e9}}; },
    async delete(id) { const had = !!assetStore[id]; delete assetStore[id]; return {deleted:had}; },
  };
  const user = {id: async () => 'u_test', isOwner: async () => true, canEdit: async () => true};
  const downloads = {
    async save({filename, data}) {
      window.__lastDownload = {filename, data};
      log.push(['download', filename, data.size || data.length]);
      return {status:'saved'};
    },
  };
  const caps = {db, assets, user, downloads};
  window.claude = {use: async name => {
    await new Promise(r => setTimeout(r, 30));
    if (((window.__mockFail || {}).noCap || []).includes(name)) return null;
    return caps[name] || null;
  }};
  window.__mock = {get docs() { return docs; }, log, reload() { docs = load(); notify(); }, setDoc(path, body) { docs[path] = body; save(); notify(); }, assetStore};
})();
