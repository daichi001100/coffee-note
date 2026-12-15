/* ==========================================================================
   集計。画面に依存しない純粋な関数だけを置く。評価 0 は「未評価」なので平均に入れない。
   ========================================================================== */
function matchCountry(text) {
  const q = String(text || '').trim().toLowerCase();
  if (!q) return '';
  for (const c of COUNTRIES) {
    if (c.ja.toLowerCase() === q || c.en.toLowerCase() === q || c.alias.includes(q) || c.ja.replace(/\(.*\)/, '').toLowerCase() === q) return c.c;
  }
  return '';
}

function countryKey(r) {
  if (r.country && COUNTRY[r.country]) return r.country;
  const text = String(r.countryText || '').trim();
  if (!text) return '';
  return matchCountry(text) || 'x:' + text;
}
function countryName(key, lang = S.settings.lang) {
  if (!key) return '';
  if (key.startsWith('x:')) return key.slice(2);
  const c = COUNTRY[key];
  return c ? c[lang] : key;
}
const countryFlag = key => (COUNTRY[key] ? COUNTRY[key].f : '🌍');
const charCode = key => (COUNTRY[key] ? key : '__');

/* 期間の判定 */
const inMonth = (r, y, m) => r.date && r.date.startsWith(`${y}-${pad2(m)}-`);
const inYear = (r, y) => r.date && r.date.startsWith(`${y}-`);

function periodFilter(period, ref = new Date()) {
  const y = ref.getFullYear(), m = ref.getMonth() + 1;
  if (period === 'month') return r => inMonth(r, y, m);
  if (period === 'year') return r => inYear(r, y);
  return () => true;
}

function avgRating(recs) {
  const rated = recs.filter(r => r.rating > 0);
  if (!rated.length) return null;
  return rated.reduce((a, r) => a + r.rating, 0) / rated.length;
}

/* 国ごとの集計。平均が高い順、同点なら杯数、さらに同点なら新しい順 */
function aggregateByCountry(recs) {
  const map = new Map();
  for (const r of recs) {
    const key = countryKey(r);
    if (!key) continue;
    let g = map.get(key);
    if (!g) { g = {key, n:0, rated:0, sum:0, best:null, last:'', recs:[]}; map.set(key, g); }
    g.n++;
    g.recs.push(r);
    if (r.date > g.last) g.last = r.date;
    if (r.rating > 0) {
      g.rated++;
      g.sum += r.rating;
      if (!g.best || r.rating > g.best.rating || (r.rating === g.best.rating && r.date > g.best.date)) g.best = r;
    }
  }
  return [...map.values()].map(g => ({...g, avg:g.rated ? g.sum / g.rated : null}));
}
function rankCountries(recs) {
  return aggregateByCountry(recs).filter(g => g.avg !== null).sort((a, b) =>
    b.avg - a.avg || b.rated - a.rated || (b.last > a.last ? 1 : b.last < a.last ? -1 : 0) || a.key.localeCompare(b.key));
}
function monthChampions(recs, y, m) {
  return rankCountries(recs.filter(r => inMonth(r, y, m)));
}

/* 推移グラフのデータ */
function buildTrend(recs, gran, ref, key) {
  const src = key ? recs.filter(r => countryKey(r) === key) : recs;
  const pts = [];
  const push = (id, x, label, list) => {
    const avg = avgRating(list);
    pts.push({id, x, label, n:list.length, avg, recs:list});
  };
  if (gran === 'day') {
    const dim = daysInMonth(ref.y, ref.m);
    for (let d = 1; d <= dim; d++) {
      const id = `${ref.y}-${pad2(ref.m)}-${pad2(d)}`;
      push(id, d, String(d), src.filter(r => r.date === id));
    }
  } else if (gran === 'month') {
    for (let m = 1; m <= 12; m++) push(`${ref.y}-${pad2(m)}`, m, String(m), src.filter(r => inMonth(r, ref.y, m)));
  } else {
    const years = src.map(r => +String(r.date).slice(0, 4)).filter(Boolean);
    const thisYear = new Date().getFullYear();
    const lo = Math.min(thisYear - 3, ...years), hi = Math.max(thisYear, ...years);
    for (let y = lo; y <= hi; y++) push(String(y), y, String(y), src.filter(r => inYear(r, y)));
  }
  return pts;
}

/* ホームの「今週」は月曜始まり */
function weekStats(recs, now = new Date()) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dow = (d.getDay() + 6) % 7;
  const start = new Date(d.getTime());
  start.setDate(d.getDate() - dow);
  const from = dateStr(start);
  const end = new Date(start.getTime());
  end.setDate(start.getDate() + 6);
  const to = dateStr(end);
  const list = recs.filter(r => r.date >= from && r.date <= to);
  const grams = list.reduce((a, r) => a + (num(r.dose) || 0), 0);
  return {n:list.length, grams, avg:avgRating(list)};
}

function totalBrewSec(r) {
  let sum = 0, any = false;
  for (const s of r.sets || []) {
    const v = parseSec(s.t);
    if (v !== null) { sum += v; any = true; }
  }
  return any ? sum : null;
}
function totalWater(r) {
  let sum = 0, any = false;
  for (const s of r.sets || []) {
    const v = num(s.ml);
    if (v !== null) { sum += v; any = true; }
  }
  return any ? sum : null;
}
