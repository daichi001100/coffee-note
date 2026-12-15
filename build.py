#!/usr/bin/env python3
"""珈琲手帖のビルド。

src/ の HTML・CSS・JS を連結して次を作る:
  dist/coffee-techo.html  … Artifact 公開用(skeleton なし)
  ../珈琲手帖.html         … デスクトップ・GitHub Pages 用(単体で開ける HTML)
  <preview>/index.html    … プレビュー用
  <preview>/mock.html     … クラウド(window.claude)の模擬つきテスト用
  <preview>/gallery.html  … キャラクター確認用

使い方: python3 -I build.py [プレビュー先ディレクトリ]
"""
import glob
import os
import shutil
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(ROOT, "src")
DIST = os.path.join(ROOT, "dist")
PREVIEW = sys.argv[1] if len(sys.argv) > 1 else None


def read(path):
    with open(path, encoding="utf-8") as f:
        return f.read()


def write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        f.write(text)


head = read(os.path.join(SRC, "head.html"))
css = read(os.path.join(SRC, "styles.css"))
body = read(os.path.join(SRC, "body.html"))
js_files = sorted(glob.glob(os.path.join(SRC, "js", "*.js")))
js = "\n".join(read(p) for p in js_files)

page = f"""{head}
<style>
{css}
</style>
{body}
<script>
{js}
</script>
"""

STANDALONE_HEAD = """<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="theme-color" content="#140d08">
<style>:root{padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}body{margin:0}[hidden]{display:none!important}img{max-width:100%}</style>
</head>
<body>
"""
STANDALONE_FOOT = "\n</body>\n</html>\n"

write(os.path.join(DIST, "coffee-techo.html"), page)
standalone = STANDALONE_HEAD + page + STANDALONE_FOOT
write(os.path.join(os.path.dirname(ROOT), "珈琲手帖.html"), standalone)

if PREVIEW:
    write(os.path.join(PREVIEW, "index.html"), standalone)
    mock_path = os.path.join(ROOT, "tools", "mock_claude.js")
    if os.path.exists(mock_path):
        mock = "<script>\n" + read(mock_path) + "\n</script>\n"
        write(os.path.join(PREVIEW, "mock.html"), STANDALONE_HEAD + mock + page + STANDALONE_FOOT)
    gallery_path = os.path.join(ROOT, "tools", "gallery.html")
    if os.path.exists(gallery_path):
        chars = read(os.path.join(SRC, "js", "11_countries.js")) + read(os.path.join(SRC, "js", "12_chars.js"))
        write(os.path.join(PREVIEW, "gallery.html"), read(gallery_path).replace("/*CHARS*/", chars))
    serve = os.path.join(ROOT, "tools", "serve.py")
    if os.path.exists(serve):
        shutil.copy(serve, os.path.join(PREVIEW, "serve.py"))

print("page bytes:", len(page.encode("utf-8")))
