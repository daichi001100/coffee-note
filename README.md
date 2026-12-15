# 珈琲手帖 (Coffee Journal)

コーヒーのレシピと評価を記録するアプリ。単一 HTML で、claude.ai の Artifact として公開している。

## 更新するときの決まり(データを消さないために必ず守る)

1. **公開先の URL を変えない。** Artifact は同じ URL に上書きする。別の URL に出すと保存先が別になる。
2. **保存先の名前を変えない。**
   - IndexedDB の `coffee_techo` とストア名(`kv` `records` `photos` `snapshots`)。ストアは足すだけ。
   - クラウドのパス `data/users/<id>/<記録id>`、`kind` の値、`settings` `backups` の文書名。
   - 国コード(`11_countries.js` の `c`)。表示名は変えてよい。
3. **記録の形を変えるときは足すだけにする。** `00_core.js` の `SCHEMA` を上げ、`20_store.js` の `MIGRATIONS` に変換を足す。未知のフィールドは消さない。
4. **更新のたびに `APP_VERSION` を上げる。** 版が変わると起動時に「更新前の控え」を自動で作る。
5. Artifact の再公開では `capabilities` を省略する(今の宣言が維持される)。

## ファイル

- `src/` ソース(`head.html` `body.html` `styles.css` `js/*.js`。js はファイル名の順に連結)
- `build.py` 連結して `dist/coffee-techo.html`(Artifact 用)と `../珈琲手帖.html`(単体版)を作る
- `tools/make_map.py` 世界地図データの生成(Natural Earth 1:50m、パブリックドメイン)
- `tools/mock_claude.js` クラウド機能のテスト用の模擬(`build.py <プレビュー先>` で `mock.html` に入る)
- `tools/check_i18n.py` 日本語と英語の翻訳キーの過不足を確認する

## 保存の仕組み

- 端末内: IndexedDB。記録・写真・下書き・世代の控え。
- クラウド: claude.ai で開いたときだけ。記録は `db`、写真は `assets`。記録ごとに新しい方を採用。
- ファイル: 設定画面から写真込みの JSON に書き出せる。読み込みの既定は統合で、上書き事故が起きない。
- 削除はゴミ箱へ移すだけ。「完全に削除」だけが本当に消す。
