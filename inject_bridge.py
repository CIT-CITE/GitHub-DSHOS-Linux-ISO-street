#!/usr/bin/env python3
"""构建时把 Linux 桥接注入 dsh OS 前端（只改 ISO 内的副本，不改源码）"""
import os
import sys

www = sys.argv[1] if len(sys.argv) > 1 else "/usr/share/dsh-os"
index = os.path.join(www, "index.html")
apps = os.path.join(www, "js", "apps.js")
bridge = os.path.join(www, "js", "linux-bridge.js")

with open(index, "r", encoding="utf-8") as f:
    html = f.read()
if "js/linux-bridge.js" not in html:
    assert "</body>" in html, "index.html 缺少 </body>"
    html = html.replace("</body>", '  <script src="js/linux-bridge.js"></script>\n</body>', 1)
    with open(index, "w", encoding="utf-8") as f:
        f.write(html)

with open(apps, "r", encoding="utf-8") as f:
    js = f.read()
old = "return /Electron/i.test(navigator.userAgent);"
new = "return /Electron/i.test(navigator.userAgent) || !!(window.dshNative && window.dshNative.isDesktop);"
if old in js and new not in js:
    js = js.replace(old, new, 1)
    with open(apps, "w", encoding="utf-8") as f:
        f.write(js)
elif old not in js and new not in js:
    print("WARN: isDesktop 检测点未找到，请检查 apps.js", file=sys.stderr)

assert os.path.isfile(bridge), "缺少 js/linux-bridge.js"
print("Linux bridge injected into", www)
