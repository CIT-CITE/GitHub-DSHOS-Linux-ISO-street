/* ============================================================
   dsh OS — 云端账号与同步（连接到宿主机 dsh-cloud 后端）
   ------------------------------------------------------------
   - 账号密码登录 / 注册（PBKDF2 哈希存于宿主机 SQLite）
   - 系统设置与「我的图片」壁纸按账号同步
   - 无云端地址时完全离线，不影响本机功能
   ============================================================ */
window.DSH = window.DSH || {};
(function (D) {
  'use strict';

  var KEY = 'dsh.cloud';
  var listeners = [];
  var pullBusy = false;
  var pushTimer = null;

  function raw() {
    try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; }
  }
  function write(cfg) {
    try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) { }
    emit();
  }
  function emit() {
    listeners.forEach(function (fn) { try { fn(); } catch (e) { } });
  }
  function onChange(fn) { if (typeof fn === 'function') listeners.push(fn); }

  /* 地址解析：
     - dsh OS Live 虚拟机里的本地桥接固定是 127.0.0.1:8765，后端在宿主机上，
       启动时通过 pickServer() 探测候选地址并记住可用的那一个；
     - 经公网网关或其它 http(s) 地址打开时默认走同源 /api/dsh；
     - file:// 默认离线 */
  var SERVER_CANDIDATES = [
    'http://192.168.5.8:8766',   /* 宿主机 WLAN 局域网地址 */
    'http://192.168.56.1:8766'   /* VirtualBox Host-Only 地址 */
  ];
  function isVMBridge() {
    try {
      if (location.protocol === 'file:') return false;
      var h = location.hostname;
      return (h === '127.0.0.1' || h === 'localhost') && location.port === '8765';
    } catch (e) { return false; }
  }
  function defaultBase() {
    try {
      if (location.protocol === 'file:') return '';
      if (isVMBridge()) return '';
      return location.origin + '/api/dsh';
    } catch (e) { return ''; }
  }
  /* 虚拟机内自动探测宿主机后端：逐个尝试候选地址的 /health，
     第一个可用者写入 localStorage，之后所有请求直接使用 */
  function pickServer(force) {
    if (!isVMBridge()) return Promise.resolve('');
    if (raw().baseUrl && !force) return Promise.resolve(raw().baseUrl);
    function tryOne(i) {
      if (i >= SERVER_CANDIDATES.length) return Promise.resolve('');
      var url = SERVER_CANDIDATES[i].replace(/\/+$/, '') + '/api/dsh/health';
      return new Promise(function (resolve) {
        var done = false;
        var timer = setTimeout(function () { if (!done) { done = true; resolve(false); } }, 2500);
        fetch(url, { cache: 'no-store', credentials: 'omit' }).then(function (r) {
          if (!done) { done = true; clearTimeout(timer); resolve(r.ok); }
        }).catch(function () {
          if (!done) { done = true; clearTimeout(timer); resolve(false); }
        });
      }).then(function (ok) {
        if (ok) {
          setBaseUrl(SERVER_CANDIDATES[i]);
          return SERVER_CANDIDATES[i];
        }
        return tryOne(i + 1);
      });
    }
    return tryOne(0);
  }
  function normalizeBase(url) {
    var u = String(url || '').trim();
    if (!u) return '';
    if (!/^https?:\/\//i.test(u)) throw new Error('云端地址需以 http:// 或 https:// 开头');
    u = u.replace(/\/+$/, '');
    if (!/\/api\/dsh$/i.test(u)) u += '/api/dsh';
    return u;
  }
  function base() {
    var c = raw();
    var u = String(c.baseUrl || '').trim();
    return (u || defaultBase()).replace(/\/+$/, '');
  }
  function configured() { return !!base(); }
  function token() { return raw().token || ''; }
  function username() { return raw().username || ''; }
  function current() {
    var c = raw();
    return {
      baseUrl: c.baseUrl || '',
      effectiveBase: base(),
      token: c.token || '',
      username: c.username || '',
      autoSync: c.autoSync !== false,
      lastSync: c.lastSync || 0
    };
  }
  function setBaseUrl(url) {
    var c = raw();
    c.baseUrl = normalizeBase(url);
    write(c);
    return c.baseUrl || base();
  }
  function setAccount(tok, name) {
    var c = raw();
    c.token = tok || '';
    c.username = name || '';
    if (!tok) { c.username = ''; }
    write(c);
  }
  function clearAccount() {
    var c = raw();
    c.token = ''; c.username = ''; c.lastSync = 0;
    write(c);
  }
  function setAutoSync(on) {
    var c = raw();
    c.autoSync = !!on;
    write(c);
  }

  function mkErr(msg, extra) {
    var e = new Error(msg || '云端请求失败');
    if (extra) Object.keys(extra).forEach(function (k) { e[k] = extra[k]; });
    return e;
  }

  function req(method, path, body, opts) {
    opts = opts || {};
    var b = base();
    if (!b) return Promise.reject(mkErr('未配置云端数据后端地址', { noServer: true }));
    var headers = { 'Accept': 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    var t = opts.noAuth ? '' : token();
    if (t) headers['Authorization'] = 'Bearer ' + t;
    return fetch(b + path, {
      method: method,
      headers: headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      cache: 'no-store',
      credentials: 'omit'
    }).then(function (res) {
      return res.text().then(function (txt) {
        var data = null;
        try { data = txt ? JSON.parse(txt) : null; } catch (e) { }
        if (!res.ok) {
          throw mkErr((data && data.error) || ('云端返回 ' + res.status), { status: res.status });
        }
        return data || {};
      });
    }, function () {
      throw mkErr('无法连接云端服务，请检查地址或网络', { network: true });
    });
  }

  function health() { return req('GET', '/health', undefined, { noAuth: true }); }

  function register(name, pass) {
    return req('POST', '/register', { username: String(name || '').trim(), password: String(pass || '') }, { noAuth: true })
      .then(function (res) {
        setAccount(res.token, (res.user && res.user.username) || name);
        return res;
      });
  }
  function login(name, pass) {
    return req('POST', '/login', { username: String(name || '').trim(), password: String(pass || '') }, { noAuth: true })
      .then(function (res) {
        setAccount(res.token, (res.user && res.user.username) || name);
        return res;
      });
  }
  function logout() {
    var t = token();
    function done() { clearAccount(); return { ok: true }; }
    if (!t || !base()) return Promise.resolve(done());
    return req('POST', '/logout', {}, {}).then(done).catch(done);
  }
  /* Live 系统重启后浏览器 localStorage 清空，用 D 盘记录的受信任设备自动恢复登录态 */
  function tryAutoLogin() {
    if (!configured()) return Promise.resolve(null);
    return pickServer().then(function () {
      return req('POST', '/device-login', {}, { noAuth: true });
    }).then(function (res) {
      if (res && res.ok && res.token) {
        var name = (res.user && res.user.username) || '';
        setAccount(res.token, name);
        return res.user || { username: name };
      }
      return null;
    }).catch(function () { return null; });
  }
  function me() { return req('GET', '/me'); }
  function listUsers() {
    return pickServer().then(function () {
      return req('GET', '/users', undefined, { noAuth: true });
    }).then(function (res) { return (res && res.users) || []; }).catch(function () { return []; });
  }
  function resetPassword(name, code, newPass) {
    return pickServer().then(function () {
      return req('POST', '/reset-password', {
        username: String(name || '').trim(),
        recoveryCode: String(code || '').trim().toUpperCase(),
        newPassword: String(newPass || '')
      }, { noAuth: true });
    });
  }

  function localState() {
    try { return JSON.parse(localStorage.getItem('dsh.state') || '{}') || {}; } catch (e) { return {}; }
  }
  function applyLocalState(remoteState) {
    var merged = Object.assign({}, localState(), remoteState);
    try { localStorage.setItem('dsh.state', JSON.stringify(merged)); } catch (e) { }
    if (D.os && D.os.state) {
      Object.keys(D.os.state).forEach(function (k) { delete D.os.state[k]; });
      Object.keys(merged).forEach(function (k) { D.os.state[k] = merged[k]; });
    }
    return merged;
  }

  /* 从云端恢复：下载缺失的壁纸，应用云端设置快照（不删除本机已有图片） */
  function pull() {
    if (!token()) return Promise.reject(mkErr('请先登录云端账号', { unauthorized: true }));
    pullBusy = true;
    var summary = { wallpapersAdded: 0, stateApplied: false, wallpapersSkipped: 0 };
    return req('GET', '/sync').then(function (rs) {
      var remoteState = (rs && rs.state && typeof rs.state === 'object') ? rs.state : null;
      return req('GET', '/wallpapers').then(function (wl) {
        var remoteList = (wl && wl.items) || [];
        var have = {};
        (D.wallpapers ? D.wallpapers.list() : []).forEach(function (r) { have[r.id] = true; });
        var chain = Promise.resolve();
        remoteList.forEach(function (m) {
          if (have[m.id]) return;
          chain = chain.then(function () {
            return req('GET', '/wallpapers/' + encodeURIComponent(m.id)).then(function (rec) {
              if (!rec || !rec.data) return null;
              return D.wallpapers.importRecord({
                id: rec.id, name: rec.name || '我的图片', data: rec.data,
                width: rec.width || 0, height: rec.height || 0,
                created: rec.created || Date.now()
              });
            }).then(function () { summary.wallpapersAdded++; }).catch(function () { summary.wallpapersSkipped++; });
          });
        });
        return chain.then(function () {
          if (remoteState) {
            applyLocalState(remoteState);
            summary.stateApplied = true;
          }
          if (D.wallpapers && D.wallpapers.refresh) {
            return D.wallpapers.refresh().then(function () {
              if (D.os && D.os.applySettings) D.os.applySettings();
            });
          }
        });
      });
    }).then(function () {
      var c = raw(); c.lastSync = Date.now(); write(c);
      pullBusy = false;
      return summary;
    }, function (e) {
      pullBusy = false;
      throw e;
    });
  }

  /* 上传：把本机设置与尚未上传的壁纸推到云端 */
  function push() {
    if (!token()) return Promise.reject(mkErr('请先登录云端账号', { unauthorized: true }));
    var st = localState();
    var localList = D.wallpapers ? D.wallpapers.list() : [];
    var summary = { wallpapersUploaded: 0, wallpapersSkipped: 0, statePushed: false };
    return req('GET', '/wallpapers').then(function (wl) {
      var have = {};
      ((wl && wl.items) || []).forEach(function (m) { have[m.id] = true; });
      var chain = Promise.resolve();
      localList.forEach(function (r) {
        if (!r || !r.data || have[r.id]) return;
        chain = chain.then(function () {
          return req('POST', '/wallpapers', {
            id: r.id, name: r.name || '我的图片', data: r.data,
            width: r.width || 0, height: r.height || 0, created: r.created || Date.now()
          }).then(function () { summary.wallpapersUploaded++; })
            .catch(function (e) {
              if (e && e.status === 413) { summary.wallpapersSkipped++; return; }
              throw e;
            });
        });
      });
      return chain;
    }).then(function () {
      return req('PUT', '/sync', { state: st });
    }).then(function () {
      summary.statePushed = true;
      var c = raw(); c.lastSync = Date.now(); write(c);
      return summary;
    });
  }

  function hasRemoteData() {
    return req('GET', '/sync').then(function (rs) {
      var hasState = !!(rs && rs.state && typeof rs.state === 'object' && Object.keys(rs.state).length);
      return req('GET', '/wallpapers').then(function (wl) {
        return hasState || !!((wl && wl.items) || []).length;
      });
    });
  }
  /* 登录后：云端有数据则拉取，云端为空则把本机数据初始化上传 */
  function syncAfterLogin() {
    return hasRemoteData().then(function (has) {
      if (has) return pull().then(function (s) { s.mode = 'pull'; return s; });
      return push().then(function (s) { s.mode = 'push'; return s; });
    });
  }

  function removeWallpaper(id) {
    if (!token() || !base() || !id) return Promise.resolve({ ok: false });
    return req('DELETE', '/wallpapers/' + encodeURIComponent(id)).catch(function () { return { ok: false }; });
  }

  /* 设置变化后延迟自动上传（仅当已登录云端且开启自动同步） */
  function schedulePush() {
    var c = raw();
    if (!c.token || c.autoSync === false || !base() || pullBusy) return;
    if (pushTimer) clearTimeout(pushTimer);
    pushTimer = setTimeout(function () {
      pushTimer = null;
      var cc = raw();
      if (!cc.token || cc.autoSync === false) return;
      push().catch(function () { });
    }, 3500);
  }

  D.cloud = {
    KEY: KEY,
    configured: configured,
    base: base,
    defaultBase: defaultBase,
    pickServer: pickServer,
    serverCandidates: SERVER_CANDIDATES,
    state: current,
    onChange: onChange,
    setBaseUrl: setBaseUrl,
    setAccount: setAccount,
    clearAccount: clearAccount,
    setAutoSync: setAutoSync,
    token: token,
    username: username,
    health: health,
    register: register,
    login: login,
    logout: logout,
    tryAutoLogin: tryAutoLogin,
    listUsers: listUsers,
    resetPassword: resetPassword,
    me: me,
    pull: pull,
    push: push,
    syncAfterLogin: syncAfterLogin,
    removeWallpaper: removeWallpaper,
    schedulePush: schedulePush
  };
})(window.DSH);
