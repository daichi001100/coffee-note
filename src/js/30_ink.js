/* ==========================================================================
   手書き入力。Apple Pencil の筆圧を反映し、ペンと指を区別する。
   データは {w, s:[{t, d:[x0,y0,p0, dx,dy,dp, ...]}]}。
   x,y は 1/4 ピクセルの整数、p は 0〜31 の筆圧。w は記入したときの枠の幅。
   ========================================================================== */
const INK_UNIT = 4;

function decodeStroke(st) {
  const d = st.d, out = [];
  let x = 0, y = 0, p = 0;
  for (let i = 0; i + 2 < d.length; i += 3) {
    x += d[i]; y += d[i + 1]; p += d[i + 2];
    out.push({x:x / INK_UNIT, y:y / INK_UNIT, p:p / 31});
  }
  return out;
}
function encodeStroke(pts, t) {
  const d = [];
  let x = 0, y = 0, p = 0;
  for (const q of pts) {
    const X = Math.round(q.x * INK_UNIT), Y = Math.round(q.y * INK_UNIT), P = Math.round(clamp(q.p, 0, 1) * 31);
    d.push(X - x, Y - y, P - p);
    x = X; y = Y; p = P;
  }
  return {t, d};
}

/* 間引き(Ramer-Douglas-Peucker)。筆圧が大きく変わる点は残す */
function simplifyPts(pts, tol = .3) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const A = pts[a], B = pts[b];
    const dx = B.x - A.x, dy = B.y - A.y, len = Math.hypot(dx, dy) || 1;
    let best = -1, idx = -1;
    for (let i = a + 1; i < b; i++) {
      const P = pts[i];
      const dist = Math.abs(dy * (P.x - A.x) - dx * (P.y - A.y)) / len + Math.abs(P.p - (A.p + B.p) / 2) * .4;
      if (dist > best) { best = dist; idx = i; }
    }
    if (best > tol && idx > 0) {
      keep[idx] = 1;
      stack.push([a, idx], [idx, b]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}

const inkRadius = (p, w) => (w / 2) * (.42 + 1.16 * p);
const f1 = n => (Math.round(n * 10) / 10).toString();

/* 太さの変わる線の輪郭をパスにする。Canvas と SVG で同じものを使う */
function strokeOutline(pts, w) {
  const n = pts.length;
  if (!n) return '';
  if (n === 1) {
    const r = inkRadius(pts[0].p, w);
    return `M${f1(pts[0].x - r)} ${f1(pts[0].y)}a${f1(r)} ${f1(r)} 0 1 0 ${f1(2 * r)} 0a${f1(r)} ${f1(r)} 0 1 0 ${f1(-2 * r)} 0Z`;
  }
  const L = [], R = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len; dy /= len;
    const r = inkRadius(pts[i].p, w);
    L.push([pts[i].x - dy * r, pts[i].y + dx * r]);
    R.push([pts[i].x + dy * r, pts[i].y - dx * r]);
  }
  const side = (arr, start) => {
    let s = start ? `M${f1(arr[0][0])} ${f1(arr[0][1])}` : '';
    for (let i = 1; i < arr.length - 1; i++) {
      const mx = (arr[i][0] + arr[i + 1][0]) / 2, my = (arr[i][1] + arr[i + 1][1]) / 2;
      s += `Q${f1(arr[i][0])} ${f1(arr[i][1])} ${f1(mx)} ${f1(my)}`;
    }
    s += `L${f1(arr[arr.length - 1][0])} ${f1(arr[arr.length - 1][1])}`;
    return s;
  };
  const rEnd = inkRadius(pts[n - 1].p, w), rStart = inkRadius(pts[0].p, w);
  const revR = R.slice().reverse();
  return side(L, true)
    + `A${f1(rEnd)} ${f1(rEnd)} 0 0 0 ${f1(revR[0][0])} ${f1(revR[0][1])}`
    + side(revR, false)
    + `A${f1(rStart)} ${f1(rStart)} 0 0 0 ${f1(L[0][0])} ${f1(L[0][1])}Z`;
}

function inkHasStrokes(ink) { return !!(ink && ink.s && ink.s.length); }

function inkBBox(ink) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const st of ink.s) {
    const r = (st.t || 2.6);
    for (const q of decodeStroke(st)) {
      x0 = Math.min(x0, q.x - r); x1 = Math.max(x1, q.x + r);
      y0 = Math.min(y0, q.y - r); y1 = Math.max(y1, q.y + r);
    }
  }
  return {x0, y0, x1, y1};
}

const _inkCache = new WeakMap();
function inkPathData(ink) {
  let c = _inkCache.get(ink);
  if (c && c.n === ink.s.length) return c;
  const d = ink.s.map(st => strokeOutline(decodeStroke(st), st.t || 2.6)).join('');
  c = {d, box:inkBBox(ink), n:ink.s.length};
  _inkCache.set(ink, c);
  return c;
}

/* 記録の表示用。余白を切って SVG にするので、どの大きさでもくっきり見える */
function inkSVG(ink, {height, maxWidth, scale} = {}) {
  if (!inkHasStrokes(ink)) return '';
  const {d, box} = inkPathData(ink);
  const w = Math.max(1, box.x1 - box.x0), h = Math.max(1, box.y1 - box.y0);
  const k = scale || (height ? height / h : 1);
  let W = w * k, H = h * k;
  if (maxWidth && W > maxWidth) { H *= maxWidth / W; W = maxWidth; }
  return `<svg class="inkview" viewBox="${f1(box.x0)} ${f1(box.y0)} ${f1(w)} ${f1(h)}" style="width:${f1(W)}px;height:${f1(H)}px" role="img" aria-label="handwriting"><path d="${d}" fill="currentColor"/></svg>`;
}

function fingerAllowed() {
  const f = S.settings.fingerDraw;
  if (f === 'on') return true;
  if (f === 'off') return false;
  return !S.settings.penSeen;
}
/* 指をスクロールに使うときは pan-y にする。ペンの線がブラウザのスクロールに取られる端末では
   S.settings.penTouchNone を立てて touch-action:none に切り替え、指のスクロールは自前で行う */
function applyFingerMode() {
  document.documentElement.dataset.finger = fingerAllowed() || S.settings.penTouchNone ? 'on' : 'off';
}

const inkColor = () => getComputedStyle(document.documentElement).getPropertyValue('--ink').trim() || '#f3e7d3';

class InkPad {
  constructor(host, {ink, onChange, minH = 72, tools = true, label = ''} = {}) {
    this.host = host;
    this.ink = ink && ink.s ? {w:ink.w, s:ink.s.slice()} : {w:0, s:[]};
    this.onChange = onChange || (() => {});
    this.minH = minH;
    this.history = [];
    this.future = [];
    this.tool = 'pen';
    this.drawing = false;
    this.pts = null;
    this.pointerId = null;
    this.kScale = 1;
    this.dpr = 1;
    this.lastT = 0;
    host.classList.add('ink');
    host.innerHTML = `<div class="ink-sheet"><canvas class="ink-base" aria-hidden="true"></canvas><canvas class="ink-live" role="img" aria-label="${esc(label)}"></canvas><div class="ink-hint">${esc(t('ink.hint'))}</div></div>${tools ? `<div class="ink-tools">
      <button type="button" class="ink-btn" data-ink="undo" aria-label="${esc(t('ink.undo'))}" title="${esc(t('ink.undo'))}">${icon('undo', 17)}</button>
      <button type="button" class="ink-btn" data-ink="eraser" aria-label="${esc(t('ink.eraser'))}" aria-pressed="false" title="${esc(t('ink.eraser'))}">${icon('eraser', 17)}</button>
      <button type="button" class="ink-btn" data-ink="clear" aria-label="${esc(t('ink.clear'))}" title="${esc(t('ink.clear'))}">${icon('close', 17)}</button>
      <button type="button" class="ink-btn" data-ink="expand" aria-label="${esc(t('ink.expand'))}" title="${esc(t('ink.expand'))}">${icon('expand', 17)}</button>
    </div>` : ''}`;
    this.sheet = $('.ink-sheet', host);
    this.base = $('.ink-base', host);
    this.live = $('.ink-live', host);
    this.hint = $('.ink-hint', host);
    this.bind();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(this.sheet);
    this.resize();
    this.refreshHint();
  }

  bind() {
    const c = this.live;
    c.addEventListener('pointerdown', e => this.down(e));
    c.addEventListener('pointermove', e => this.move(e));
    c.addEventListener('pointerup', e => this.up(e));
    c.addEventListener('pointercancel', e => this.up(e));
    /* iPad のペンは touch としても届く。ペンのときだけスクロールを止め、指はスクロールさせる */
    const stop = e => {
      if (this.drawing || [...e.touches].some(x => x.touchType === 'stylus')) e.preventDefault();
    };
    c.addEventListener('touchstart', stop, {passive:false});
    c.addEventListener('touchmove', stop, {passive:false});
    c.addEventListener('contextmenu', e => e.preventDefault());
    $$('.ink-btn', this.host).forEach(b => b.addEventListener('click', () => this.action(b.dataset.ink)));
  }

  destroy() {
    this.ro.disconnect();
  }

  resize() {
    const rect = this.sheet.getBoundingClientRect();
    const W = rect.width;
    if (W < 10) return;
    if (!this.ink.w) this.ink.w = Math.round(W);
    this.kScale = W / this.ink.w;
    this.fitHeight();
    this.dpr = clamp(window.devicePixelRatio || 1, 1, 3);
    const H = this.sheet.getBoundingClientRect().height;
    for (const cv of [this.base, this.live]) {
      cv.width = Math.round(W * this.dpr);
      cv.height = Math.round(H * this.dpr);
    }
    this.redraw();
  }

  /* 枠より下まで書かれているときは枠を広げる */
  fitHeight() {
    let need = this.minH;
    if (this.ink.s.length) {
      const box = inkBBox(this.ink);
      need = Math.max(need, (box.y1 + 6) * this.kScale);
    }
    this.sheet.style.height = Math.round(need) + 'px';
  }

  ctx(cv) {
    const g = cv.getContext('2d');
    g.setTransform(this.dpr * this.kScale, 0, 0, this.dpr * this.kScale, 0, 0);
    g.fillStyle = inkColor();
    return g;
  }

  redraw() {
    const g = this.ctx(this.base);
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.base.width, this.base.height);
    g.restore();
    for (const st of this.ink.s) {
      g.fill(new Path2D(strokeOutline(decodeStroke(st), st.t || 2.6)));
    }
  }

  refreshHint() {
    this.hint.hidden = this.ink.s.length > 0 || this.drawing;
    const pressed = this.tool === 'eraser';
    const er = $('[data-ink=eraser]', this.host);
    if (er) { er.classList.toggle('on', pressed); er.setAttribute('aria-pressed', String(pressed)); }
    this.host.classList.toggle('erasing', pressed);
    const un = $('[data-ink=undo]', this.host);
    if (un) un.disabled = !this.history.length;
    const cl = $('[data-ink=clear]', this.host);
    if (cl) cl.disabled = !this.ink.s.length;
  }

  toInk(e) {
    const r = this.live.getBoundingClientRect();
    return {x:(e.clientX - r.left) / this.kScale, y:(e.clientY - r.top) / this.kScale};
  }

  down(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.pointerType === 'touch' && !fingerAllowed()) {   // 指はスクロールに使う
      if (S.settings.penTouchNone) this.startManualScroll(e);
      return;
    }
    if (this.drawing) return;
    if (e.pointerType === 'pen' && !S.settings.penSeen) {
      S.settings.penSeen = true;
      Store.saveSettings(false).catch(() => {});
      applyFingerMode();
    }
    e.preventDefault();
    try { this.live.setPointerCapture(e.pointerId); } catch (x) { /* 無視 */ }
    this.drawing = true;
    this.pointerId = e.pointerId;
    this.pointerType = e.pointerType;
    if (this.tool === 'eraser') {
      this.pushHistory();
      this.eraseAt(this.toInk(e));
      return;
    }
    const q = this.toInk(e);
    this.lastT = e.timeStamp;
    this.lastPt = q;
    this.simP = .5;
    this.pts = [{...q, p:this.pressure(e, 0)}];
    this.hint.hidden = true;
    this.paintLive();
  }

  startManualScroll(e) {
    const box = this.host.closest('.inksheet-body, .form-scroll, .sheet, .view');
    if (!box) return;
    let y = e.clientY;
    const id = e.pointerId;
    try { this.live.setPointerCapture(id); } catch (x) { /* 無視 */ }
    const mv = ev => {
      if (ev.pointerId !== id) return;
      box.scrollTop -= ev.clientY - y;
      y = ev.clientY;
    };
    const end = ev => {
      if (ev.pointerId !== id) return;
      this.live.removeEventListener('pointermove', mv);
      this.live.removeEventListener('pointerup', end);
      this.live.removeEventListener('pointercancel', end);
    };
    this.live.addEventListener('pointermove', mv);
    this.live.addEventListener('pointerup', end);
    this.live.addEventListener('pointercancel', end);
  }

  /* ペンは実際の筆圧、指とマウスは速さから太さを作る */
  pressure(e, speed) {
    if (this.pointerType === 'pen') {
      const raw = e.pressure > 0 ? e.pressure : .25;
      const prev = this.pts && this.pts.length ? this.pts[this.pts.length - 1].p : raw;
      return prev * .35 + raw * .65;
    }
    const target = clamp(.78 - speed * .42, .22, .78);
    this.simP = this.simP * .78 + target * .22;
    return this.simP;
  }

  move(e) {
    if (!this.drawing || e.pointerId !== this.pointerId) return;
    e.preventDefault();
    if (this.tool === 'eraser') { this.eraseAt(this.toInk(e)); return; }
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    for (const ev of (evs.length ? evs : [e])) {
      const q = this.toInk(ev);
      const dist = Math.hypot(q.x - this.lastPt.x, q.y - this.lastPt.y);
      if (dist < .25) continue;
      const dt = Math.max(1, ev.timeStamp - this.lastT);
      const pr = this.pressure(ev, dist / dt);
      /* 手ぶれを少しだけ抑える */
      const smooth = this.pts[this.pts.length - 1];
      this.pts.push({x:smooth.x * .22 + q.x * .78, y:smooth.y * .22 + q.y * .78, p:pr});
      this.lastPt = q;
      this.lastT = ev.timeStamp;
    }
    if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = null; this.paintLive(); });
  }

  paintLive() {
    if (!this.pts) return;
    const g = this.ctx(this.live);
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.live.width, this.live.height);
    g.restore();
    g.fill(new Path2D(strokeOutline(this.pts, S.settings.inkWidth || 2.6)));
  }

  up(e) {
    if (!this.drawing || e.pointerId !== this.pointerId) return;
    if (e.type === 'pointercancel' && this.pointerType === 'pen' && !S.settings.penTouchNone) {
      /* ブラウザにスクロールとして奪われた。次の線からは奪われない設定にする */
      S.settings.penTouchNone = true;
      Store.saveSettings(false).catch(() => {});
      applyFingerMode();
    }
    this.drawing = false;
    this.pointerId = null;
    if (this.tool === 'eraser') {
      this.afterChange();
      return;
    }
    if (this.raf) { cancelAnimationFrame(this.raf); this.raf = null; }
    if (this.pts && this.pts.length) {
      this.pushHistory();
      const st = encodeStroke(simplifyPts(this.pts), S.settings.inkWidth || 2.6);
      this.ink.s = this.ink.s.concat([st]);
      const g = this.ctx(this.base);
      g.fill(new Path2D(strokeOutline(decodeStroke(st), st.t)));
    }
    this.pts = null;
    const g2 = this.live.getContext('2d');
    g2.setTransform(1, 0, 0, 1, 0, 0);
    g2.clearRect(0, 0, this.live.width, this.live.height);
    this.afterChange();
  }

  afterChange() {
    const before = this.sheet.style.height;
    this.fitHeight();
    if (this.sheet.style.height !== before) this.resize();
    this.refreshHint();
    this.onChange(this.value());
  }

  pushHistory() {
    this.history.push(this.ink.s);
    if (this.history.length > 60) this.history.shift();
    this.future = [];
  }

  eraseAt(q) {
    const R = 9 / this.kScale;
    const kept = this.ink.s.filter(st => !decodeStroke(st).some(a => Math.hypot(a.x - q.x, a.y - q.y) < R));
    if (kept.length !== this.ink.s.length) {
      this.ink.s = kept;
      this.redraw();
    }
  }

  action(a) {
    if (a === 'undo') {
      if (!this.history.length) return;
      this.ink.s = this.history.pop();
      this.redraw();
      this.afterChange();
    } else if (a === 'eraser') {
      this.tool = this.tool === 'eraser' ? 'pen' : 'eraser';
      this.refreshHint();
    } else if (a === 'clear') {
      if (!this.ink.s.length) return;
      this.pushHistory();
      this.ink.s = [];
      this.tool = 'pen';
      this.redraw();
      this.afterChange();
    } else if (a === 'expand') {
      openInkSheet(this);
    }
  }

  setInk(ink) {
    this.ink = ink && ink.s ? {w:ink.w, s:ink.s.slice()} : {w:0, s:[]};
    this.history = [];
    this.resize();
    this.refreshHint();
    this.onChange(this.value());
  }

  value() {
    return this.ink.s.length ? {w:this.ink.w, s:this.ink.s} : null;
  }
}

/* 大きな紙で書く。閉じると元の枠へ戻す */
function openInkSheet(pad) {
  const wrap = document.createElement('div');
  wrap.className = 'inksheet-wrap';
  wrap.innerHTML = `<div class="inksheet" role="dialog" aria-modal="true" aria-label="${esc(t('ink.expand'))}">
    <header class="inksheet-head">
      <span class="inksheet-title">${esc(t('ink.bigTitle'))}</span>
      <button type="button" class="btn btn-primary" data-close>${icon('check', 18)}<span>${esc(t('common.done'))}</span></button>
    </header>
    <div class="inksheet-body"></div>
  </div>`;
  document.body.append(wrap);
  const body = $('.inksheet-body', wrap);
  const minH = Math.max(260, body.getBoundingClientRect().height - 56);
  const big = new InkPad(body, {ink:pad.value() ? {w:pad.ink.w, s:pad.ink.s} : null, minH, label:t('ink.bigTitle')});
  /* 大きな紙の中では拡大ボタンは要らない */
  const ex = $('[data-ink=expand]', body);
  if (ex) ex.hidden = true;
  $('[data-close]', wrap).addEventListener('click', () => {
    const v = big.value();
    big.destroy();
    wrap.remove();
    pad.pushHistory();
    pad.setInk(v);
  });
}
