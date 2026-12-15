/* ==========================================================================
   写真。撮影・選択した画像を縮小して端末へ保存する。
   カードや一覧には小さなサムネイル(記録の中に入る)を使い、詳細で原寸を読む。
   ========================================================================== */
const PHOTO_MAX = 1600;
const THUMB_MAX = 200;

function loadImage(url) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => rej(new Error('decode'));
    img.src = url;
  });
}
function drawScaled(img, max, quality) {
  const w = img.naturalWidth || img.videoWidth, h = img.naturalHeight || img.videoHeight;
  const k = Math.min(1, max / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * k));
  c.height = Math.max(1, Math.round(h * k));
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return {canvas:c, w:c.width, h:c.height, quality};
}
const canvasBlob = (c, q) => new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('encode')), 'image/jpeg', q));

async function processPhoto(source) {
  let img, url;
  if (source instanceof Blob) {
    url = URL.createObjectURL(source);
    img = await loadImage(url);
  } else {
    img = source;   // カメラ映像の video
  }
  try {
    const big = drawScaled(img, PHOTO_MAX);
    const blob = await canvasBlob(big.canvas, .84);
    const small = drawScaled(img, THUMB_MAX);
    const thumb = small.canvas.toDataURL('image/jpeg', .62);
    const id = uid('p');
    await Local.put('photos', {id, blob, createdAt:Date.now()});
    return {id, w:big.w, h:big.h, thumb};
  } finally {
    if (url) URL.revokeObjectURL(url);
  }
}

const _photoUrls = new Map();
async function photoURL(p) {
  if (!p) return '';
  if (_photoUrls.has(p.id)) return _photoUrls.get(p.id);
  const row = await Local.get('photos', p.id).catch(() => null);
  if (row && row.blob) {
    const u = URL.createObjectURL(row.blob);
    _photoUrls.set(p.id, u);
    return u;
  }
  if (p.assetId) return '/_blob/' + p.assetId;
  return p.thumb || '';
}

/* data-photo を持つ img を原寸へ差し替える。読めなければサムネイルのまま */
function hydratePhotos(root) {
  $$('img[data-photo-id]', root).forEach(async img => {
    const rec = getRecord(img.dataset.rec);
    const p = rec && (rec.photos || []).find(x => x.id === img.dataset.photoId);
    const list = !rec && typeof F !== 'undefined' && F.rec ? F.rec.photos.find(x => x.id === img.dataset.photoId) : null;
    const target = p || list;
    if (!target) return;
    const u = await photoURL(target);
    if (u && u !== img.src) {
      const fallback = img.src;
      img.onerror = () => { img.onerror = null; img.src = fallback; };
      img.src = u;
    }
  });
}

/* --- パソコンの内蔵カメラ用。スマホとタブレットは標準のカメラアプリを開く --- */
async function openWebcam(onShot) {
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment', width:{ideal:1920}}, audio:false});
  } catch (e) {
    return false;
  }
  const wrap = document.createElement('div');
  wrap.className = 'cam-wrap';
  wrap.innerHTML = `<div class="cam" role="dialog" aria-modal="true" aria-label="${esc(t('photo.camera'))}">
    <video playsinline autoplay muted></video>
    <div class="cam-bar">
      <button type="button" class="btn" data-x>${esc(t('common.cancel'))}</button>
      <button type="button" class="cam-shutter" data-shot aria-label="${esc(t('photo.shoot'))}"></button>
      <span class="cam-spacer"></span>
    </div>
  </div>`;
  document.body.append(wrap);
  const video = $('video', wrap);
  video.srcObject = stream;
  const close = () => { stream.getTracks().forEach(tr => tr.stop()); wrap.remove(); };
  $('[data-x]', wrap).onclick = close;
  $('[data-shot]', wrap).onclick = async () => {
    const shot = await processPhoto(video);
    close();
    onShot(shot);
  };
  return true;
}
