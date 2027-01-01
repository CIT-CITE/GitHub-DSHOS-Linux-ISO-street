#!/usr/bin/env python3
"""dsh OS 云端数据后端（宿主机本地服务，Python 标准库 + SQLite）。

功能：
  - 账号注册 / 登录 / 退出：密码使用 PBKDF2-HMAC-SHA256 加盐哈希，登录颁发随机 Bearer 令牌
  - 设置同步：每个账号保存一份 JSON 设置快照
  - 壁纸图库：每个账号的「我的图片」壁纸（JPEG/PNG/WebP dataURL -> 落盘文件 + 元数据）
  - 公开健康检查：GET /api/dsh/health

运行：
  DSH_CLOUD_HOST=127.0.0.1 DSH_CLOUD_PORT=8766 \
  DSH_DATA_DIR=/path/to/dsh-cloud-data python3 server/dsh_cloud.py

安全说明：
  - 所有 /api/dsh/* 接口都带 CORS（Bearer 令牌，不使用 Cookie），默认绑定 127.0.0.1，
    公网访问由 device-gateway.js 反向代理；如需局域网直连可设置 DSH_CLOUD_HOST=0.0.0.0。
  - 登录、注册、上传均有基于 IP 的限速；不保存明文密码。
"""
import base64
import hashlib
import ipaddress
import json
import os
import re
import secrets
import sqlite3
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit, unquote

HOST = os.environ.get("DSH_CLOUD_HOST", "127.0.0.1")
PORT = int(os.environ.get("DSH_CLOUD_PORT", "8766"))
DATA_DIR = os.path.abspath(os.environ.get(
    "DSH_DATA_DIR", os.path.join(os.path.expanduser("~"), ".dsh-cloud-data")))
DB_PATH = os.path.join(DATA_DIR, "dsh-cloud.sqlite3")
WP_DIR = os.path.join(DATA_DIR, "wallpapers")

PBKDF2_ITERS = 200_000
SESSION_TTL = 30 * 24 * 3600          # 30 天
DEVICE_TTL = 7 * 24 * 3600            # 受信任设备免密有效期 7 天
MAX_BODY = 8 * 1024 * 1024            # 单个请求体上限（壁纸上限会再校验）
MAX_SYNC_BYTES = 200 * 1024           # 设置快照上限
MAX_WP_BYTES = 4 * 1024 * 1024         # 解码后的壁纸图片上限
USER_RE = re.compile(r"^[A-Za-z0-9_.-]{2,24}$")
WP_ID_RE = re.compile(r"^[A-Za-z0-9_-]{1,48}$")
DEMO_USER = "CIT-DSHOS"
DEMO_PASS = "674213"

# 允许的壁纸 dataURL 前缀 -> 落盘扩展名 / MIME
WP_TYPES = {
    "data:image/jpeg;base64,": ("jpg", "image/jpeg"),
    "data:image/png;base64,": ("png", "image/png"),
    "data:image/webp;base64,": ("webp", "image/webp"),
}

_rate_lock = threading.Lock()
_rate = {}


def rate_allow(key, limit, window):
    """简单的内存滑动窗口限速。key 例如 'login:1.2.3.4'。"""
    now = time.time()
    with _rate_lock:
        arr = _rate.get(key) or []
        arr = [t for t in arr if now - t < window]
        if len(arr) >= limit:
            _rate[key] = arr
            return False
        arr.append(now)
        _rate[key] = arr
        return True


def db_connect():
    con = sqlite3.connect(DB_PATH, timeout=10)
    con.row_factory = sqlite3.Row
    return con


def init_db():
    os.makedirs(DATA_DIR, exist_ok=True)
    os.makedirs(WP_DIR, exist_ok=True)
    con = db_connect()
    try:
        con.execute("PRAGMA journal_mode=WAL")
        con.executescript("""
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT NOT NULL,
            username_lc TEXT NOT NULL UNIQUE,
            pass_hash TEXT NOT NULL,
            recovery_hash TEXT,
            created_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS sessions (
            token_hash TEXT PRIMARY KEY,
            user_id INTEGER NOT NULL,
            created_at INTEGER NOT NULL,
            expires_at INTEGER NOT NULL,
            last_seen INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS trusted_devices (
            ip TEXT PRIMARY KEY,
            user_id INTEGER NOT NULL,
            device_hash TEXT NOT NULL,
            created_at INTEGER NOT NULL,
            expires_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS sync_state (
            user_id INTEGER PRIMARY KEY,
            state TEXT NOT NULL,
            updated_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS wallpapers (
            user_id INTEGER NOT NULL,
            wp_id TEXT NOT NULL,
            name TEXT NOT NULL,
            width INTEGER NOT NULL DEFAULT 0,
            height INTEGER NOT NULL DEFAULT 0,
            created INTEGER NOT NULL DEFAULT 0,
            size INTEGER NOT NULL DEFAULT 0,
            mime TEXT NOT NULL,
            ext TEXT NOT NULL,
            sha256 TEXT NOT NULL,
            updated_at INTEGER NOT NULL,
            PRIMARY KEY (user_id, wp_id)
        );
        """)
        # 兼容已有数据库：补齐 recovery_hash 列
        cols = [r["name"] for r in con.execute("PRAGMA table_info(users)")]
        if "recovery_hash" not in cols:
            con.execute("ALTER TABLE users ADD COLUMN recovery_hash TEXT")
        # 预置演示账号，和前端离线演示账号一致
        row = con.execute("SELECT id, recovery_hash FROM users WHERE username_lc=?",
                          (DEMO_USER.lower(),)).fetchone()
        if not row:
            code = make_recovery_code()
            con.execute(
                "INSERT INTO users(username, username_lc, pass_hash, recovery_hash, created_at) VALUES(?,?,?,?,?)",
                (DEMO_USER, DEMO_USER.lower(), hash_password(DEMO_PASS), hash_password(code), now_ms()))
            append_recovery_code(DEMO_USER, code)
        elif not row["recovery_hash"]:
            code = make_recovery_code()
            con.execute("UPDATE users SET recovery_hash=? WHERE id=?",
                        (hash_password(code), row["id"]))
            append_recovery_code(DEMO_USER, code)
        con.commit()
    finally:
        con.close()


def now_ms():
    return int(time.time() * 1000)


def hash_password(password, salt=None, iters=PBKDF2_ITERS):
    salt = salt or secrets.token_bytes(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, iters)
    return "pbkdf2_sha256$%d$%s$%s" % (iters, salt.hex(), dk.hex())


def verify_password(password, stored):
    try:
        algo, iters, salt_hex, dk_hex = stored.split("$")
        if algo != "pbkdf2_sha256":
            return False
        dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"),
                                 bytes.fromhex(salt_hex), int(iters))
        return secrets.compare_digest(dk.hex(), dk_hex)
    except Exception:
        return False


def make_recovery_code():
    """生成易记的一次性恢复码，例如 ABCD-EFGH。"""
    h = secrets.token_hex(4).upper()
    return h[:4] + "-" + h[4:]


def append_recovery_code(username, code):
    """恢复码明文只写宿主机 D 盘文件，不通过公网接口下发。"""
    path = os.path.join(DATA_DIR, "recovery-codes.txt")
    try:
        with open(path, "a", encoding="utf-8") as f:
            f.write("%s  %s  %s\n" % (username, code, time.strftime("%Y-%m-%d %H:%M:%S")))
    except OSError:
        pass


def token_digest(token):
    return hashlib.sha256(("dsh-cloud:" + token).encode("utf-8")).hexdigest()


def create_session(con, user_id):
    token = secrets.token_urlsafe(32)
    now = int(time.time())
    con.execute(
        "INSERT INTO sessions(token_hash, user_id, created_at, expires_at, last_seen) VALUES(?,?,?,?,?)",
        (token_digest(token), user_id, now, now + SESSION_TTL, now))
    return token


def is_private_ip(ip):
    """仅内网/本机地址可建立「记住此设备」免密信任；公网必须输密码。"""
    try:
        addr = ipaddress.ip_address(str(ip or "").strip())
        return addr.is_private or addr.is_loopback or addr.is_link_local
    except ValueError:
        return False


def create_device_token(con, user_id, ip):
    """为内网设备签发 7 天免密令牌，仅存摘要于 D 盘 SQLite。"""
    token = secrets.token_urlsafe(32)
    now = int(time.time())
    con.execute(
        "INSERT INTO trusted_devices(ip, user_id, device_hash, created_at, expires_at) VALUES(?,?,?,?,?) "
        "ON CONFLICT(ip) DO UPDATE SET user_id=excluded.user_id, device_hash=excluded.device_hash, "
        "created_at=excluded.created_at, expires_at=excluded.expires_at",
        (ip, user_id, token_digest("device:" + token), now, now + DEVICE_TTL))
    return token


class ApiError(Exception):
    def __init__(self, code, message, err_code=None):
        super().__init__(message)
        self.code = code
        self.message = message
        self.err_code = err_code


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *args):
        pass

    # ---------- helpers ----------
    def _cors_headers(self):
        return {
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Headers": "Content-Type, Authorization",
            "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
            "Access-Control-Max-Age": "86400",
        }

    def _send_json(self, code, obj):
        data = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        if getattr(self, "close_connection", False):
            self.send_header("Connection", "close")
        for k, v in self._cors_headers().items():
            self.send_header(k, v)
        self.end_headers()
        try:
            self.wfile.write(data)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def _client_ip(self):
        h = self.headers
        for name in ("serveo-agent-ip", "x-forwarded-for", "x-real-ip"):
            v = (h.get(name) or "").strip()
            if v:
                return v.split(",")[0].strip()
        return self.client_address[0] if self.client_address else "unknown"

    def _read_json(self):
        raw = getattr(self, "_raw_body", b"") or b""
        if not raw:
            return {}
        try:
            obj = json.loads(raw.decode("utf-8"))
        except Exception:
            raise ApiError(400, "请求体不是合法 JSON", "bad-json")
        if not isinstance(obj, dict):
            raise ApiError(400, "请求体必须是 JSON 对象", "bad-json")
        return obj

    def _drain_body(self, method):
        """在任何路由/鉴权之前先读完请求体，避免 keep-alive 连接上残留字节污染下一个请求。"""
        self._raw_body = b""
        try:
            length = int(self.headers.get("Content-Length", "0") or "0")
        except ValueError:
            self.close_connection = True
            raise ApiError(400, "请求长度无效", "bad-length")
        if length < 0:
            self.close_connection = True
            raise ApiError(400, "请求长度无效", "bad-length")
        if length > MAX_BODY:
            self.close_connection = True
            raise ApiError(413, "请求体过大", "too-large")
        if method in ("POST", "PUT", "PATCH", "DELETE") and length > 0:
            self._raw_body = self.rfile.read(length)

    def _auth(self, con):
        auth = self.headers.get("Authorization", "")
        if not auth.startswith("Bearer "):
            raise ApiError(401, "未登录或令牌缺失", "unauthorized")
        token = auth[7:].strip()
        if not token:
            raise ApiError(401, "未登录或令牌缺失", "unauthorized")
        now = int(time.time())
        row = con.execute(
            "SELECT s.user_id, s.expires_at, u.username, u.created_at AS user_created "
            "FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=?",
            (token_digest(token),)).fetchone()
        if not row or row["expires_at"] < now:
            raise ApiError(401, "登录已过期，请重新登录", "unauthorized")
        return row

    # ---------- routes ----------
    def do_OPTIONS(self):
        self.send_response(204)
        for k, v in self._cors_headers().items():
            self.send_header(k, v)
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        self._dispatch("GET")

    def do_POST(self):
        self._dispatch("POST")

    def do_PUT(self):
        self._dispatch("PUT")

    def do_DELETE(self):
        self._dispatch("DELETE")

    def _dispatch(self, method):
        parsed = urlsplit(self.path)
        path = unquote(parsed.path)
        if not path.startswith("/api/dsh"):
            self._send_json(404, {"ok": False, "error": "not found"})
            return
        sub = path[len("/api/dsh"):]
        if sub == "":
            sub = "/"
        ip = self._client_ip()
        try:
            self._drain_body(method)
            self._route(method, sub, ip)
        except ApiError as e:
            body = {"ok": False, "error": e.message}
            if e.err_code:
                body["code"] = e.err_code
            self._send_json(e.code, body)
        except Exception as e:  # noqa: BLE001 - 避免后端线程崩溃
            self.close_connection = True
            self._send_json(500, {"ok": False, "error": "服务端异常", "detail": str(e)[:200]})

    def _route(self, method, sub, ip):
        # 健康检查不需要登录
        if method == "GET" and sub == "/health":
            con = db_connect()
            try:
                users = con.execute("SELECT COUNT(*) AS n FROM users").fetchone()["n"]
                wps = con.execute("SELECT COUNT(*) AS n FROM wallpapers").fetchone()["n"]
            finally:
                con.close()
            self._send_json(200, {"ok": True, "service": "dsh-cloud", "version": "1.0",
                                  "time": now_ms(), "users": users, "wallpapers": wps})
            return

        if method == "POST" and sub == "/register":
            self._register(ip)
            return
        if method == "POST" and sub == "/login":
            self._login(ip)
            return
        if method == "POST" and sub == "/device-login":
            self._device_login(ip)
            return
        if method == "POST" and sub == "/reset-password":
            self._reset_password(ip)
            return
        if method == "GET" and sub == "/users":
            self._list_users(ip)
            return

        con = db_connect()
        try:
            if method == "POST" and sub == "/logout":
                self._logout(con, ip)
                return
            user = self._auth(con)
            if method == "GET" and sub == "/me":
                self._me(con, user)
                return
            if sub == "/sync" and method == "GET":
                self._get_sync(con, user)
                return
            if sub == "/sync" and method in ("PUT", "POST"):
                self._put_sync(con, user)
                return
            if sub == "/wallpapers" and method == "GET":
                self._list_wallpapers(con, user)
                return
            if sub == "/wallpapers" and method == "POST":
                self._upload_wallpaper(con, user, ip)
                return
            m = re.match(r"^/wallpapers/([A-Za-z0-9_-]{1,48})$", sub)
            if m and method == "GET":
                self._get_wallpaper(con, user, m.group(1))
                return
            if m and method == "DELETE":
                self._delete_wallpaper(con, user, m.group(1))
                return
            raise ApiError(404, "接口不存在", "not-found")
        finally:
            con.close()

    # ---------- handlers ----------
    def _register(self, ip):
        if not rate_allow("register:" + ip, 8, 3600):
            raise ApiError(429, "注册过于频繁，请稍后再试", "rate-limited")
        body = self._read_json()
        username = str(body.get("username") or "").strip()
        password = str(body.get("password") or "")
        if not USER_RE.match(username):
            raise ApiError(400, "账号名需为 2–24 位字母、数字、下划线、点或连字符", "bad-username")
        if len(password) < 6 or len(password) > 72:
            raise ApiError(400, "密码长度需为 6–72 位", "bad-password")
        con = db_connect()
        try:
            exists = con.execute("SELECT 1 FROM users WHERE username_lc=?", (username.lower(),)).fetchone()
            if exists:
                raise ApiError(409, "该账号名已被注册", "exists")
            recovery = make_recovery_code()
            cur = con.execute(
                "INSERT INTO users(username, username_lc, pass_hash, recovery_hash, created_at) VALUES(?,?,?,?,?)",
                (username, username.lower(), hash_password(password), hash_password(recovery), now_ms()))
            uid = cur.lastrowid
            token = create_session(con, uid)
            device_token = create_device_token(con, uid, ip) if is_private_ip(ip) else ""
            con.commit()
            append_recovery_code(username, recovery)
            resp = {"ok": True, "token": token, "recoveryCode": recovery,
                    "user": {"username": username, "createdAt": now_ms()}}
            if device_token:
                resp["deviceToken"] = device_token
            self._send_json(200, resp)
        finally:
            con.close()

    def _login(self, ip):
        if not rate_allow("login:" + ip, 30, 300):
            raise ApiError(429, "尝试次数过多，请 5 分钟后再试", "rate-limited")
        body = self._read_json()
        username = str(body.get("username") or "").strip()
        password = str(body.get("password") or "")
        con = db_connect()
        try:
            row = con.execute("SELECT * FROM users WHERE username_lc=?", (username.lower(),)).fetchone()
            ok = bool(row) and verify_password(password, row["pass_hash"])
            if not ok:
                raise ApiError(401, "账号或密码错误", "bad-credentials")
            token = create_session(con, row["id"])
            device_token = create_device_token(con, row["id"], ip) if is_private_ip(ip) else ""
            con.commit()
            resp = {"ok": True, "token": token,
                    "user": {"username": row["username"], "createdAt": row["created_at"]}}
            if device_token:
                resp["deviceToken"] = device_token
            self._send_json(200, resp)
        finally:
            con.close()

    def _device_login(self, ip):
        """内网受信任设备免密换取新会话（Live 系统重启后浏览器本地存储清空，靠 D 盘记录恢复）。"""
        if not rate_allow("device-login:" + ip, 20, 300):
            raise ApiError(429, "自动登录尝试过多，请稍后重试", "rate-limited")
        body = self._read_json()
        dev_token = str(body.get("deviceToken") or "").strip()
        con = db_connect()
        try:
            now = int(time.time())
            if dev_token:
                row = con.execute(
                    "SELECT d.user_id, d.expires_at, d.ip, u.username, u.created_at AS user_created "
                    "FROM trusted_devices d JOIN users u ON u.id=d.user_id "
                    "WHERE d.device_hash=?",
                    (token_digest("device:" + dev_token),)).fetchone()
                if not row or row["expires_at"] < now or row["ip"] != ip:
                    raise ApiError(401, "设备信任已失效，请重新输入密码", "device-expired")
            else:
                if not is_private_ip(ip):
                    raise ApiError(401, "仅内网设备支持免密恢复", "device-unavailable")
                row = con.execute(
                    "SELECT d.user_id, d.expires_at, d.ip, u.username, u.created_at AS user_created "
                    "FROM trusted_devices d JOIN users u ON u.id=d.user_id WHERE d.ip=?",
                    (ip,)).fetchone()
                if not row or row["expires_at"] < now:
                    raise ApiError(401, "未记住此设备或已过期，请重新输入密码", "device-expired")
            token = create_session(con, row["user_id"])
            # 滑动续期：活跃设备每次恢复登录都续 7 天
            con.execute("UPDATE trusted_devices SET expires_at=? WHERE ip=?",
                        (now + DEVICE_TTL, row["ip"]))
            con.commit()
            self._send_json(200, {"ok": True, "token": token,
                                  "user": {"username": row["username"], "createdAt": row["user_created"]}})
        finally:
            con.close()

    def _reset_password(self, ip):
        """用恢复码重置密码（恢复码保存在宿主机 D 盘 recovery-codes.txt）。"""
        if not rate_allow("reset-password:" + ip, 10, 3600):
            raise ApiError(429, "重置过于频繁，请稍后再试", "rate-limited")
        body = self._read_json()
        username = str(body.get("username") or "").strip()
        code = str(body.get("recoveryCode") or "").strip().upper()
        password = str(body.get("newPassword") or "")
        if not USER_RE.match(username):
            raise ApiError(400, "账号名格式无效", "bad-username")
        if len(password) < 6 or len(password) > 72:
            raise ApiError(400, "新密码长度需为 6–72 位", "bad-password")
        con = db_connect()
        try:
            row = con.execute("SELECT * FROM users WHERE username_lc=?", (username.lower(),)).fetchone()
            ok = bool(row) and bool(row["recovery_hash"]) and verify_password(code, row["recovery_hash"])
            if not ok:
                raise ApiError(401, "恢复码不正确", "bad-recovery")
            new_code = make_recovery_code()
            con.execute("UPDATE users SET pass_hash=?, recovery_hash=? WHERE id=?",
                        (hash_password(password), hash_password(new_code), row["id"]))
            con.execute("DELETE FROM sessions WHERE user_id=?", (row["id"],))
            con.execute("DELETE FROM trusted_devices WHERE user_id=?", (row["id"],))
            con.commit()
            append_recovery_code(row["username"], new_code)
            self._send_json(200, {"ok": True, "recoveryCode": new_code})
        finally:
            con.close()

    def _list_users(self, ip):
        """内网列出已注册账号名，供登录页多用户切换；不返回任何凭据。"""
        if not is_private_ip(ip):
            raise ApiError(403, "仅内网支持账号列表", "forbidden")
        con = db_connect()
        try:
            rows = con.execute("SELECT username, created_at FROM users ORDER BY created_at").fetchall()
            self._send_json(200, {"ok": True, "users": [
                {"username": r["username"], "createdAt": r["created_at"]} for r in rows]})
        finally:
            con.close()

    def _logout(self, con, ip):
        auth = self.headers.get("Authorization", "")
        if auth.startswith("Bearer "):
            token = auth[7:].strip()
            if token:
                con.execute("DELETE FROM sessions WHERE token_hash=?", (token_digest(token),))
        # 主动退出同时撤销该设备的免密信任，下次必须重新输密码
        con.execute("DELETE FROM trusted_devices WHERE ip=?", (ip,))
        con.commit()
        self._send_json(200, {"ok": True})

    def _me(self, con, user):
        sync = con.execute("SELECT updated_at FROM sync_state WHERE user_id=?", (user["user_id"],)).fetchone()
        wps = con.execute("SELECT COUNT(*) AS n FROM wallpapers WHERE user_id=?", (user["user_id"],)).fetchone()
        self._send_json(200, {"ok": True, "user": {
            "username": user["username"], "createdAt": user["user_created"],
            "syncUpdatedAt": sync["updated_at"] if sync else 0,
            "wallpaperCount": wps["n"]}})

    def _get_sync(self, con, user):
        row = con.execute("SELECT state, updated_at FROM sync_state WHERE user_id=?",
                          (user["user_id"],)).fetchone()
        if not row:
            self._send_json(200, {"ok": True, "state": None, "updatedAt": 0})
            return
        try:
            state = json.loads(row["state"])
        except Exception:
            state = None
        self._send_json(200, {"ok": True, "state": state, "updatedAt": row["updated_at"]})

    def _put_sync(self, con, user):
        body = self._read_json()
        state = body.get("state")
        if not isinstance(state, dict):
            raise ApiError(400, "state 必须是 JSON 对象", "bad-state")
        raw = json.dumps(state, ensure_ascii=False)
        if len(raw.encode("utf-8")) > MAX_SYNC_BYTES:
            raise ApiError(413, "设置数据过大", "too-large")
        updated = now_ms()
        con.execute(
            "INSERT INTO sync_state(user_id, state, updated_at) VALUES(?,?,?) "
            "ON CONFLICT(user_id) DO UPDATE SET state=excluded.state, updated_at=excluded.updated_at",
            (user["user_id"], raw, updated))
        con.commit()
        self._send_json(200, {"ok": True, "updatedAt": updated})

    def _wp_public(self, row):
        return {"id": row["wp_id"], "name": row["name"], "width": row["width"],
                "height": row["height"], "created": row["created"], "size": row["size"],
                "updatedAt": row["updated_at"]}

    def _list_wallpapers(self, con, user):
        rows = con.execute(
            "SELECT * FROM wallpapers WHERE user_id=? ORDER BY created DESC", (user["user_id"],)).fetchall()
        self._send_json(200, {"ok": True, "items": [self._wp_public(r) for r in rows]})

    def _upload_wallpaper(self, con, user, ip):
        if not rate_allow("wp-upload:" + ip, 120, 3600):
            raise ApiError(429, "上传过于频繁，请稍后再试", "rate-limited")
        body = self._read_json()
        wp_id = str(body.get("id") or "").strip()
        name = str(body.get("name") or "我的图片").strip()[:60] or "我的图片"
        data = body.get("data")
        if not WP_ID_RE.match(wp_id):
            raise ApiError(400, "壁纸编号格式无效", "bad-id")
        if not isinstance(data, str):
            raise ApiError(400, "缺少壁纸数据", "bad-data")
        prefix = None
        for p in WP_TYPES:
            if data.startswith(p):
                prefix = p
                break
        if not prefix:
            raise ApiError(400, "壁纸必须是 JPEG / PNG / WebP 的 dataURL", "bad-data")
        try:
            raw = base64.b64decode(data[len(prefix):], validate=True)
        except Exception:
            raise ApiError(400, "壁纸数据不是合法的 base64", "bad-data")
        if len(raw) > MAX_WP_BYTES:
            raise ApiError(413, "壁纸图片超过 4MB 上限", "too-large")
        if not raw:
            raise ApiError(400, "壁纸数据为空", "bad-data")
        ext, mime = WP_TYPES[prefix]
        w = int(body.get("width") or 0)
        h = int(body.get("height") or 0)
        created = int(body.get("created") or now_ms())
        digest = hashlib.sha256(raw).hexdigest()
        user_dir = os.path.join(WP_DIR, str(user["user_id"]))
        os.makedirs(user_dir, exist_ok=True)
        target = os.path.join(user_dir, wp_id + "." + ext)
        tmp = target + ".tmp"
        with open(tmp, "wb") as f:
            f.write(raw)
        os.replace(tmp, target)
        # 如果同一 id 换了格式，清掉旧扩展名的文件
        for e in ("jpg", "png", "webp"):
            old = os.path.join(user_dir, wp_id + "." + e)
            if old != target and os.path.isfile(old):
                try:
                    os.remove(old)
                except OSError:
                    pass
        con.execute(
            "INSERT INTO wallpapers(user_id, wp_id, name, width, height, created, size, mime, ext, sha256, updated_at) "
            "VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id, wp_id) DO UPDATE SET "
            "name=excluded.name, width=excluded.width, height=excluded.height, created=excluded.created, "
            "size=excluded.size, mime=excluded.mime, ext=excluded.ext, sha256=excluded.sha256, updated_at=excluded.updated_at",
            (user["user_id"], wp_id, name, w, h, created, len(raw), mime, ext, digest, now_ms()))
        con.commit()
        self._send_json(200, {"ok": True, "item": {"id": wp_id, "name": name, "width": w,
                                                   "height": h, "created": created, "size": len(raw)}})

    def _get_wallpaper(self, con, user, wp_id):
        row = con.execute("SELECT * FROM wallpapers WHERE user_id=? AND wp_id=?",
                          (user["user_id"], wp_id)).fetchone()
        if not row:
            raise ApiError(404, "壁纸不存在", "not-found")
        path = os.path.join(WP_DIR, str(user["user_id"]), wp_id + "." + row["ext"])
        if not os.path.isfile(path):
            raise ApiError(404, "壁纸文件缺失", "not-found")
        with open(path, "rb") as f:
            raw = f.read()
        data_url = "data:" + row["mime"] + ";base64," + base64.b64encode(raw).decode("ascii")
        self._send_json(200, {"ok": True, "id": wp_id, "name": row["name"], "data": data_url,
                              "width": row["width"], "height": row["height"],
                              "created": row["created"]})

    def _delete_wallpaper(self, con, user, wp_id):
        row = con.execute("SELECT * FROM wallpapers WHERE user_id=? AND wp_id=?",
                          (user["user_id"], wp_id)).fetchone()
        if not row:
            self._send_json(200, {"ok": True, "deleted": False})
            return
        path = os.path.join(WP_DIR, str(user["user_id"]), wp_id + "." + row["ext"])
        try:
            if os.path.isfile(path):
                os.remove(path)
        except OSError:
            pass
        con.execute("DELETE FROM wallpapers WHERE user_id=? AND wp_id=?", (user["user_id"], wp_id))
        con.commit()
        self._send_json(200, {"ok": True, "deleted": True})


def main():
    init_db()
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    server.daemon_threads = True
    print("dsh cloud data backend listening on http://%s:%d (data=%s)" % (HOST, PORT, DATA_DIR), flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
