#!/usr/bin/env python3
"""
dsh OS Linux 本地桥接服务
- 127.0.0.1:8765 托管 dsh OS 前端静态文件
- POST /native 接收 {method, args}，映射到真实 Linux 能力
- 返回结构与 Electron 桌面端 native.js 完全一致，前端无需改动
"""
import glob
import gzip
import html as html_lib
import json
import os
import re
import ssl
import subprocess
import threading
import urllib.request
import xml.etree.ElementTree as ET
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit, unquote, parse_qs, quote_plus

WWW_ROOT = os.path.abspath(os.environ.get("DSH_WWW_ROOT", "/usr/share/dsh-os"))
HOST = os.environ.get("DSH_HOST", "127.0.0.1")
PORT = int(os.environ.get("DSH_PORT", "8765"))
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"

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


# ---------------- Web search (Bing RSS, server-side, no CORS) ----------------
def _clean_text(s):
    s = re.sub(r"<!\\[CDATA\\[(.*?)\\]\\]>", r"\\1", s or "", flags=re.S)
    s = re.sub(r"<[^>]+>", " ", s)
    s = html_lib.unescape(s)
    return re.sub(r"\\s+", " ", s).strip()


def web_search(query):
    query = str(query or "").strip()
    if not query:
        return {"ok": False, "error": "搜索关键词为空", "query": query, "results": []}
    url = "https://cn.bing.com/search?format=rss&q=" + quote_plus(query)
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": UA,
            "Accept": "application/rss+xml,application/xml,text/xml,*/*;q=0.8",
            "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.7",
            "Referer": "https://cn.bing.com/",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            raw = resp.read()
        xml = raw.decode("utf-8", "replace")
        results = []
        try:
            root = ET.fromstring(xml)
            for item in root.iter("item"):
                title = _clean_text(item.findtext("title") or "")
                link = (item.findtext("link") or "").strip()
                desc = _clean_text(item.findtext("description") or "")
                if not title or not link or not re.match(r"^https?://", link):
                    continue
                results.append({"title": title, "url": link, "desc": desc[:400]})
                if len(results) >= 12:
                    break
        except Exception:
            for block in re.findall(r"<item>(.*?)</item>", xml, re.S):
                t = re.search(r"<title>(.*?)</title>", block, re.S)
                l = re.search(r"<link>(.*?)</link>", block, re.S)
                d = re.search(r"<description>(.*?)</description>", block, re.S)
                if not t or not l:
                    continue
                link = l.group(1).strip()
                if not re.match(r"^https?://", link):
                    continue
                results.append({
                    "title": _clean_text(t.group(1)),
                    "url": link,
                    "desc": _clean_text(d.group(1) if d else "")[:400],
                })
                if len(results) >= 12:
                    break
        return {"ok": True, "engine": "Bing", "query": query, "results": results}
    except Exception as e:
        return {"ok": False, "error": str(e), "query": query, "results": []}


# ---------------- Persistence / hardware self-check ----------------
def _read_file(path, limit=65536):
    try:
        with open(path, "r", encoding="utf-8", errors="replace") as f:
            return f.read(limit)
    except Exception:
        return ""


def _driver_name(path):
    try:
        if os.path.islink(path):
            return os.path.basename(os.path.realpath(path))
        if os.path.isdir(path):
            return os.path.basename(path)
    except Exception:
        pass
    return ""


def persistence_status():
    device = ""
    if os.path.exists("/dev/disk/by-label/persistence"):
        try:
            device = os.path.realpath("/dev/disk/by-label/persistence")
        except Exception:
            device = "/dev/disk/by-label/persistence"
    if not device:
        r = cmd(["blkid", "-L", "persistence"], timeout=5)
        if r["ok"] and r["out"].strip():
            device = r["out"].strip().splitlines()[0]
    mountpoint = ""
    mounted = False
    for root in ("/lib/live/mount/persistence", "/live/persistence", "/run/live/persistence", "/mnt/persistence"):
        if not os.path.isdir(root):
            continue
        if os.path.ismount(root):
            mounted, mountpoint = True, root
            break
        try:
            for name in sorted(os.listdir(root)):
                p = os.path.join(root, name)
                if os.path.isdir(p) and os.path.ismount(p):
                    mounted, mountpoint = True, p
                    break
        except Exception:
            pass
        if mounted:
            break
    if not mounted:
        r = cmd(["findmnt", "-n", "-l", "-o", "TARGET,SOURCE,FSTYPE"], timeout=5)
        if r["ok"]:
            for line in r["out"].splitlines():
                parts = line.split()
                if len(parts) < 2:
                    continue
                tgt, src = parts[0], parts[1]
                fs = parts[2] if len(parts) > 2 else ""
                if (device and src == device) or "persistence" in tgt or src.startswith("/dev/disk/by-label/persistence"):
                    mounted, mountpoint = True, tgt
                    if not device:
                        device = src
                    break
    cmdline = _read_file("/proc/cmdline")
    has_param = "persistence" in cmdline.split()
    enabled = bool(mounted)
    if enabled:
        hint = "已启用持久化：设置、壁纸图库与登录状态会写入持久化分区，重启后仍会保留。"
    elif device:
        hint = "检测到卷标为 persistence 的分区（%s），但当前启动未挂载它。请确认启动参数包含 persistence，且分区根目录存在 persistence.conf（内容为 / union 并换行）。" % device
    elif has_param:
        hint = "启动参数已包含 persistence，但没有找到卷标为 persistence 的分区。请用 GParted 等工具在 U 盘上创建卷标为 persistence 的 ext4 分区，并在根目录放入 persistence.conf。"
    else:
        hint = "未启用持久化：当前是纯内存 Live 模式，重启后设置、壁纸与登录状态会丢失。把 ISO 烧录到 U 盘后，新建卷标为 persistence 的 ext4 分区，根目录放 persistence.conf（内容为 / union 并换行），下次启动即可自动启用。"
    return {
        "ok": True, "supported": True, "enabled": enabled, "mounted": mounted,
        "device": device, "mountpoint": mountpoint, "bootParam": has_param, "hint": hint,
    }


def hardware_check():
    items = []

    # 1) 无线网络
    wireless = []
    try:
        for name in sorted(os.listdir("/sys/class/net")):
            if name == "lo":
                continue
            if os.path.isdir("/sys/class/net/%s/wireless" % name) or os.path.exists("/sys/class/net/%s/phy80211" % name):
                wireless.append(name)
    except Exception:
        pass
    if not wireless:
        dev = wifi_device()
        if dev:
            wireless.append(dev)
    if wireless:
        st = wifi_status()
        drv = _driver_name("/sys/class/net/%s/device/driver" % wireless[0])
        extra = ("，驱动 " + drv) if drv else ""
        if st.get("connected"):
            items.append({
                "id": "wifi", "name": "无线网络", "status": "ok",
                "detail": "网卡 %s%s 已连接到 %s" % (wireless[0], extra, st.get("ssid") or "WiFi"),
                "hint": "",
            })
        else:
            items.append({
                "id": "wifi", "name": "无线网络", "status": "warn",
                "detail": "检测到无线网卡 %s%s，当前未连接 WiFi" % (wireless[0], extra),
                "hint": "打开「系统设置 → 网络」选择附近的网络并输入密码即可连接。",
            })
    else:
        items.append({
            "id": "wifi", "name": "无线网络", "status": "warn",
            "detail": "未检测到无线网卡（虚拟机默认可能没有无线设备）",
            "hint": "虚拟机请在设置 → 网络中使用 NAT/桥接有线网络；真机请确认无线网卡已启用并安装了对应固件。",
        })

    # 2) 显示图形
    drivers = []
    try:
        for d in glob.glob("/sys/class/drm/card*/device/driver"):
            n = _driver_name(d)
            if n and n not in drivers:
                drivers.append(n)
    except Exception:
        pass
    real = [d for d in drivers if d not in ("simpledrm", "efifb", "vesafb")]
    if real:
        items.append({
            "id": "gpu", "name": "显示图形", "status": "ok",
            "detail": "已加载显卡驱动：" + "、".join(real),
            "hint": "",
        })
    elif drivers:
        items.append({
            "id": "gpu", "name": "显示图形", "status": "warn",
            "detail": "当前仅使用基础显示驱动（" + "、".join(drivers) + "），没有硬件加速",
            "hint": "虚拟机可在显示设置中启用 3D 加速并安装 Guest Additions；真机请检查显卡驱动与固件。",
        })
    else:
        items.append({
            "id": "gpu", "name": "显示图形", "status": "warn",
            "detail": "未检测到 DRM 显卡驱动",
            "hint": "真机请检查显卡驱动；虚拟机请在显示设置中使用 VMSVGA / VBoxSVGA。",
        })

    # 3) 音频
    cards = _read_file("/proc/asound/cards").strip()
    if cards and "no soundcards" not in cards:
        first = next((x.strip() for x in cards.splitlines() if x.strip() and not x.strip().startswith("---")), "可用")
        items.append({
            "id": "audio", "name": "音频", "status": "ok",
            "detail": "已检测到声卡：" + first[:90],
            "hint": "",
        })
    else:
        items.append({
            "id": "audio", "name": "音频", "status": "warn",
            "detail": "未检测到声卡",
            "hint": "虚拟机请在设置 → 声音里启用音频控制器（如 Intel HDA）；真机请检查内核音频驱动与 PulseAudio。",
        })

    # 4) 蓝牙（只看 sysfs，避免没装蓝牙服务时 bluetoothctl 卡住 5 秒）
    bt_ok = False
    try:
        bt_ok = bool(os.listdir("/sys/class/bluetooth"))
    except Exception:
        pass
    if bt_ok:
        items.append({"id": "bt", "name": "蓝牙", "status": "ok", "detail": "已检测到蓝牙适配器", "hint": ""})
    else:
        items.append({
            "id": "bt", "name": "蓝牙", "status": "warn",
            "detail": "未检测到蓝牙适配器",
            "hint": "虚拟机可在 USB 设置中挂载蓝牙适配器；台式机可插入 USB 蓝牙适配器。",
        })

    # 5) 固件与微码
    fw_ok = False
    try:
        fw_ok = os.path.isdir("/lib/firmware") and bool(os.listdir("/lib/firmware"))
    except Exception:
        pass
    micro = os.path.exists("/sys/devices/system/cpu/microcode") or os.path.exists("/sys/devices/system/cpu/cpu0/microcode/reload")
    if fw_ok:
        items.append({
            "id": "firmware", "name": "固件与微码", "status": "ok",
            "detail": "已内置硬件固件" + ("，CPU 微码接口可用" if micro else ""),
            "hint": "",
        })
    else:
        items.append({
            "id": "firmware", "name": "固件与微码", "status": "warn",
            "detail": "未找到系统固件目录",
            "hint": "请确认镜像包含 firmware-linux-nonfree / firmware-iwlwifi / firmware-realtek 等固件包。",
        })

    warn = sum(1 for i in items if i["status"] != "ok")
    summary = "全部通过，硬件工作正常" if warn == 0 else ("发现 %d 项需要留意，可按下方建议处理" % warn)
    return {"ok": True, "items": items, "summary": summary, "warn": warn}


def sys_info():
    """真实设备信息：CPU / 内存 / 磁盘 / 内核 / 发行版 / 主机名（Linux Live 系统）。"""
    info = {"ok": True, "live": False}
    try:
        info["hostname"] = os.uname().nodename if hasattr(os, "uname") else ""
    except Exception:
        info["hostname"] = ""
    try:
        u = os.uname()
        info["kernel"] = "%s %s" % (u.sysname, u.release)
        info["arch"] = u.machine
    except Exception:
        info["kernel"] = ""
        info["arch"] = ""
    try:
        with open("/etc/os-release", encoding="utf-8", errors="replace") as f:
            for line in f:
                if line.startswith("PRETTY_NAME="):
                    info["distro"] = line.split("=", 1)[1].strip().strip('"')
                    break
    except OSError:
        info["distro"] = ""
    info.setdefault("distro", "")
    cpu = ""
    try:
        with open("/proc/cpuinfo", encoding="utf-8", errors="replace") as f:
            for line in f:
                if line.lower().startswith("model name"):
                    cpu = line.split(":", 1)[1].strip()
                    break
    except OSError:
        pass
    info["cpu"] = cpu
    try:
        info["cores"] = os.cpu_count() or 0
    except Exception:
        info["cores"] = 0

    def mem_mb(key):
        try:
            with open("/proc/meminfo", encoding="utf-8", errors="replace") as f:
                for line in f:
                    if line.startswith(key + ":"):
                        return int(line.split()[1]) // 1024
        except Exception:
            pass
        return 0

    info["memTotalMB"] = mem_mb("MemTotal")
    info["memAvailMB"] = mem_mb("MemAvailable") or mem_mb("MemFree")
    try:
        st = os.statvfs("/")
        info["diskTotalGB"] = round(st.f_blocks * st.f_frsize / 1073741824.0, 1)
        info["diskFreeGB"] = round(st.f_bavail * st.f_frsize / 1073741824.0, 1)
    except Exception:
        info["diskTotalGB"] = 0
        info["diskFreeGB"] = 0
    try:
        with open("/proc/cmdline", encoding="utf-8", errors="replace") as f:
            info["live"] = "boot=live" in f.read()
    except OSError:
        pass
    for path, key in (("/sys/class/dmi/id/sys_vendor", "vendor"),
                      ("/sys/class/dmi/id/product_name", "model")):
        try:
            with open(path, encoding="utf-8", errors="replace") as f:
                info[key] = f.read().strip()
        except OSError:
            pass
    try:
        with open("/proc/uptime", encoding="utf-8", errors="replace") as f:
            info["uptimeSec"] = int(float(f.read().split()[0]))
    except Exception:
        info["uptimeSec"] = 0
    info["platform"] = "linux" if hasattr(os, "uname") else "other"
    return info


def native_call(method, args):
    args = args or []
    if method == "sysInfo":
        return sys_info()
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
    if method == "webSearch":
        return web_search(args[0] if len(args) > 0 else "")
    if method == "persistenceStatus":
        return persistence_status()
    if method == "hardwareCheck":
        return hardware_check()
    if method == "isWindows":
        return False
    return {"ok": False, "error": "unknown method: " + str(method)}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass

    def _send(self, code, body, ctype="application/json; charset=utf-8"):
        data = body if isinstance(body, bytes) else body.encode("utf-8")
        gz = False
        if (code == 200 and len(data) > 1024 and getattr(self, "command", "") == "GET"
                and "gzip" in (self.headers.get("Accept-Encoding") or "").lower()
                and any(t in ctype for t in ("text/", "javascript", "json", "svg"))):
            data = gzip.compress(data, 6)
            gz = True
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        if gz:
            self.send_header("Content-Encoding", "gzip")
            self.send_header("Vary", "Accept-Encoding")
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
        parsed = urlsplit(self.path)
        path = unquote(parsed.path)
        if path == "/search":
            q = (parse_qs(parsed.query).get("q") or [""])[0]
            res = web_search(q)
            self._send(200, json.dumps(res, ensure_ascii=False))
            return
        if path == "/":
            path = "/index.html"
        target = os.path.normpath(os.path.join(WWW_ROOT, path.lstrip("/")))
        if not (target == WWW_ROOT or target.startswith(WWW_ROOT + os.sep)) or not os.path.isfile(target):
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
