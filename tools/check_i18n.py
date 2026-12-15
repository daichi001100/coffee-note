#!/usr/bin/env python3
"""翻訳キーの確認: コードで使うキーが ja / en の両方にあるか、片方だけのキーがないかを調べる。"""
import glob
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = "\n".join(open(p, encoding="utf-8").read() for p in sorted(glob.glob(os.path.join(ROOT, "src/js/*.js"))) if not p.endswith("10_i18n.js"))
dic = open(os.path.join(ROOT, "src/js/10_i18n.js"), encoding="utf-8").read()
ja_part, en_part = dic.split("\nen: {")
keys = lambda s: set(re.findall(r"'([a-zA-Z]+\.[a-zA-Z0-9_-]+)':", s))
ja, en = keys(ja_part), keys(en_part)
used = set(re.findall(r"\bt\('([a-zA-Z]+\.[a-zA-Z0-9_-]+)'", src))
# 変数で組み立てるキー
dynamic_prefixes = set(re.findall(r"\bt\('([a-zA-Z]+\.)'\s*\+", src))
literal_refs = set(re.findall(r"'((?:field|form|roast|grind|sec|ink|sets)\.[a-zA-Z0-9_-]+)'", src))
print("ja only:", sorted(ja - en))
print("en only:", sorted(en - ja))
print("missing in dict:", sorted((used | literal_refs) - ja))
print("dynamic prefixes:", sorted(dynamic_prefixes))
unused = [k for k in sorted(ja) if k not in used and k not in literal_refs and not any(k.startswith(p) for p in dynamic_prefixes)]
print("possibly unused:", unused)
