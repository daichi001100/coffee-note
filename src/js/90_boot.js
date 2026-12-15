/* 起動。保存データを読む前に画面の枠を出し、読めたら中身を入れる */
async function start() {
  applyFormat();
  bindFileInputs();
  bindRestoreInput();
  render({force:true});
  try {
    await Store.load();
  } catch (e) {
    console.error('load failed', e);
    S.loaded = true;
    toast(t('form.saveFail'), {kind:'warn', ms:6000});
  }
  applyFormat();
  const cloudDone = Cloud.start();
  if (location.hash.slice(1) !== 'new') currentTab = null;
  render({force:true});
  Store.touchMirror();
  Store.maybeAutoSnapshot('boot').catch(() => {});

  /* ブラウザの容量不足で消されないよう、記録があれば保護を頼む(無理なら何もしない) */
  try {
    if (realRecords().length && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  } catch (e) { /* 何もしない */ }

  await cloudDone;
  const idle = window.requestIdleCallback || (fn => setTimeout(fn, 2000));
  idle(() => Store.gcPhotos().catch(() => {}));

  try {
    if (window.claude && window.claude.hot && window.claude.hot.snapshot) {
      window.claude.hot.snapshot(() => {
        if (F) saveDraft();
        return {hash:location.hash};
      });
    }
  } catch (e) { /* 何もしない */ }
}

if (window.claude && window.claude.hot && window.claude.hot.ready) window.claude.hot.ready(start);
else start();
