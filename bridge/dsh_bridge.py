#!/usr/bin/env python3
"""
dsh OS Linux 本地桥接服务
- 127.0.0.1:8765 托管 dsh OS 前端静态文件
- POST /native 接收 {method, args}，映射到真实 Linux 能力
- 返回结构与 Electron 桌面端 native.js 完全一致，前端无需改动
"""
import json
import os
import ssl
import subprocess
import threading
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit, unquote

WWW_ROOT = "/usr/share/dsh-os"
HOST = "127.0.0.1"
PORT = 8765

MIME = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".ico": "image/x-icon",
    ".woff2": "font/woff2",
}


def cmd(argv, timeout=12):
    try:
        p = subprocess.run(
            argv,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            timeout=timeout,
            text=True,
            errors="replace",
        )
        return {"ok": p.returncode == 0, "out": p.stdout or "", "err": (p.stderr or "").strip()}
    except Exception as e:
        return {"ok": False, "out": "", "err": str(e)}


def wifi_device():
    r = cmd(["nmcli", "-t", "-f", "DEVICE,TYPE", "device", "status"])
    if r["ok"]:
        for line in r["out"].splitlines():
            parts = line.split(":")
            if len(parts) >= 2 and parts[1] == "wifi":
                return parts[0]
    return ""


def wifi_status():
    r = cmd(["nmcli", "-t", "-f", "DEVICE,TYPE,STATE,CONNECTION", "device", "status"])
    if not r["ok"]:
        return {"ok": False, "error": r["err"] or "NetworkManager 不可用"}
    dev = ""
    state = ""
    ssid = ""
    for line in r["out"].splitlines():
        parts = line.split(":")
        if len(parts) >= 4 and parts[1] == "wifi":
            dev, state, ssid = parts[0], parts[2], parts[3]
            break
    if not dev:
        return {"ok": True, "connected": False, "ssid": "", "signal": "", "ip": ""}
    ip = ""
    ipr = cmd(["nmcli", "-t", "-f", "IP4.ADDRESS", "device", "show", dev])
    if ipr["ok"] and ipr["out"].strip():
        ip = ipr["out"].splitlines()[0].split(":", 1)[-1].split("/")[0]
    sig = ""
    conn = ssid or "--"
    wir = cmd(["nmcli", "-t", "-f", "IN-USE,SSID,SIGNAL", "device", "wifi", "list", "--rescan", "no"])
    if wir["ok"]:
        for line in wir["out"].splitlines():
            parts = line.split(":")
            if len(parts) >= 3 and parts[0] == "*" and parts[1] == conn:
                sig = parts[2] + "%"
                break
    return {
        "ok": True,
        "connected": state == "connected",
        "ssid": "" if ssid == "--" else ssid,
        "signal": sig,
        "ip": ip,
    }


def wifi_scan():
    r = cmd(["nmcli", "-t", "-f", "IN-USE,SSID,SIGNAL,SECURITY", "device", "wifi", "list", "--rescan", "yes"], timeout=20)
    if not r["ok"]:
        return {"ok": False, "error": r["err"] or "扫描 WiFi 失败", "networks": []}
    networks = []
    seen = set()
    for line in r["out"].splitlines():
        parts = line.split(":")
        if len(parts) < 4:
            continue
        in_use, ssid, signal, sec = parts[0], parts[1], parts[2], ":".join(parts[3:])
        ssid = ssid.strip()
        if not ssid or ssid in seen:
            continue
        seen.add(ssid)
        networks.append({
            "ssid": ssid,
            "auth": sec.strip(),
            "signal": (signal.strip() + "%") if signal.strip().isdigit() else "",
        })
    return {"ok": True, "networks": networks}


def wifi_connect(ssid, password=""):
    ssid = str(ssid or "")
    password = "" if password is None else str(password)
    if not ssid:
        return {"ok": False, "error": "缺少网络名称"}
    argv = ["nmcli", "device", "wifi", "connect", ssid]
    if password:
        argv += ["password", password]
    r = cmd(argv, timeout=30)
    if r["ok"]:
        return {"ok": True, "message": "已连接"}
    return {"ok": False, "error": (r["err"] or "连接失败").strip()}


def wifi_disconnect():
    dev = wifi_device()
    if not dev:
        return {"ok": False, "error": "未找到 WiFi 网卡"}
    r = cmd(["nmcli", "device", "disconnect", dev])
    return {"ok": r["ok"], "error": "" if r["ok"] else r["err"]}


def net_check():
    ctx = ssl.create_default_context()
    req = urllib.request.Request("https://www.baidu.com", method="GET")
    try:
        with urllib.request.urlopen(req, timeout=6, context=ctx) as resp:
            return {"ok": True, "online": 200 <= resp.status < 500, "detail": "HTTP " + str(resp.status)}
    except Exception as e:
        return {"ok": True, "online": False, "detail": getattr(e, "reason", None) or str(e)}


def bt_devices():
    r = cmd(["bluetoothctl", "devices"], timeout=10)
    if not r["ok"]:
        return {"ok": False, "error": r["err"] or "蓝牙不可用", "devices": []}
    devices = []
    for line in r["out"].splitlines():
        parts = line.strip().split(None, 2)
        if len(parts) < 3:
            continue
        mac, name = parts[1], parts[2]
        info = cmd(["bluetoothctl", "info", mac], timeout=6)
        connected = "Connected: yes" in info["out"]
        devices.append({"name": name, "status": "已连接" if connected else "已配对", "connected": connected})
    return {"ok": True, "devices": devices}


def open_app(argv):
    r = cmd(argv, timeout=5)
    return {"ok": True, "error": "" if r["ok"] else r["err"]}


def native_call(method, args):
    args = args or []
    if method == "wifiStatus":
        return wifi_status()
    if method == "wifiScan":
        return wifi_scan()
    if method == "wifiConnect":
        return wifi_connect(args[0] if len(args) > 0 else "", args[1] if len(args) > 1 else "")
    if method == "wifiDisconnect":
        return wifi_disconnect()
    if method == "wifiOpenSettings":
        return open_app(["xdg-open", "nm-connection-editor"])
    if method == "netCheck":
        return net_check()
    if method == "btDevices":
        return bt_devices()
    if method == "btOpenSettings":
        return open_app(["xdg-open", "bluetoothctl"])
    if method == "isWindows":
        return False
    return {"ok": False, "error": "unknown method: " + str(method)}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass

    def _send(self, code, body, ctype="application/json; charset=utf-8"):
        data = body if isinstance(body, bytes) else body.encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self):
        if urlsplit(self.path).path != "/native":
            self._send(404, b'{"ok":false,"error":"not found"}')
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            payload = json.loads(self.rfile.read(length).decode("utf-8"))
            res = native_call(payload.get("method"), payload.get("args", []))
        except Exception as e:
            res = {"ok": False, "error": str(e)}
        self._send(200, json.dumps(res, ensure_ascii=False))

    def do_GET(self):
        path = unquote(urlsplit(self.path).path)
        if path == "/":
            path = "/index.html"
        target = os.path.normpath(os.path.join(WWW_ROOT, path.lstrip("/")))
        if not target.startswith(WWW_ROOT) or not os.path.isfile(target):
            self._send(404, b"Not Found", "text/plain; charset=utf-8")
            return
        ext = os.path.splitext(target)[1].lower()
        with open(target, "rb") as f:
            self._send(200, f.read(), MIME.get(ext, "application/octet-stream"))


def main():
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    server.daemon_threads = True
    print("dsh OS bridge listening on http://%s:%d" % (HOST, PORT), flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
