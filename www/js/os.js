/* ============================================================
   dsh OS — Window manager / desktop shell
   ============================================================ */
window.DSH = window.DSH || {};
(function (D) {
  'use strict';

  function q(s, r) { return (r || document).querySelector(s); }
  function qa(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  /* ---------------- Persistent state ---------------- */
  var DEFAULTS = {
    theme: 'light', wallpaper: 0, customWallpaper: null, customWallpaperId: null,
    accent: '#0a84ff', dockSize: 54,
    magnify: true, dots: true, seconds: false, boot: true, widgets: true, brightness: 80
  };
  var state = Object.assign({}, DEFAULTS, D.store('state') || {});
  var windows = new Map();
  var winSeq = 0, zTop = 20, activeWin = null, currentMenu = null, currentMenuItems = null;
  var dock = q('#dock'), wp = q('#wallpaper'), desktop = q('#desktop');
  var safeMode = false;

  var os = {
    state: state, windows: windows,
    open: open, close: closeWin, minimize: minimizeWin, maximize: maximizeWin,
    setTheme: setTheme, setWallpaper: setWallpaper, setCustomWallpaper: setCustomWallpaper,
    setWallpaperImage: setWallpaperImage, removeWallpaperImage: removeWallpaperImage,
    save: save, applySettings: applySettings,
    reset: resetSettings, toast: toast, notify: notify, spotlight: showSpotlight,
    launchpad: showLaunchpad, lock: lockScreen, logout: logout, reboot: reboot,
    recovery: openRecovery, contextMenu: showContextMenu
  };
  D.os = os;

  function save() {
    D.store('state', state);
    if (D.cloud && D.cloud.schedulePush) { try { D.cloud.schedulePush(); } catch (e) { } }
  }

  /* ---------------- 自定义壁纸图库（IndexedDB，离线保存本机图片） ---------------- */
  var WP_DB = 'dsh-wallpapers', WP_STORE = 'images';
  var wallList = [], wallActive = null;
  function idbOpen() {
    return new Promise(function (resolve, reject) {
      if (!window.indexedDB) { reject(new Error('IndexedDB 不可用')); return; }
      var rq;
      try { rq = indexedDB.open(WP_DB, 1); } catch (e) { reject(e); return; }
      rq.onupgradeneeded = function () {
        var db = rq.result;
        if (!db.objectStoreNames.contains(WP_STORE)) db.createObjectStore(WP_STORE, { keyPath: 'id' });
      };
      rq.onsuccess = function () {
        var db = rq.result;
        try { db.onversionchange = function () { db.close(); }; } catch (e) { }
        resolve(db);
      };
      rq.onerror = function () { reject(rq.error || new Error('无法打开壁纸库')); };
    });
  }
  function idbAll() {
    return idbOpen().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(WP_STORE, 'readonly'), rq = tx.objectStore(WP_STORE).getAll();
        rq.onsuccess = function () {
          var list = (rq.result || []).slice().sort(function (a, b) { return (b.created || 0) - (a.created || 0); });
          resolve(list);
        };
        rq.onerror = function () { reject(rq.error); };
      });
    });
  }
  function idbPut(rec) {
    return idbOpen().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(WP_STORE, 'readwrite'), rq = tx.objectStore(WP_STORE).put(rec);
        rq.onsuccess = function () { resolve(rec); };
        rq.onerror = function () { reject(rq.error); };
      });
    });
  }
  function idbDelete(id) {
    return idbOpen().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(WP_STORE, 'readwrite'), rq = tx.objectStore(WP_STORE).delete(id);
        rq.onsuccess = function () { resolve(true); };
        rq.onerror = function () { reject(rq.error); };
      });
    });
  }
  function syncActiveWallpaper() {
    wallActive = null;
    if (state.customWallpaperId) {
      for (var i = 0; i < wallList.length; i++) {
        if (wallList[i].id === state.customWallpaperId) { wallActive = wallList[i]; break; }
      }
      // 图片已被删除或丢失：回退到默认壁纸
      if (!wallActive) { state.customWallpaperId = null; save(); }
    }
  }
  function loadWallpapers() {
    return idbAll().then(function (list) {
      wallList = list || [];
      syncActiveWallpaper();
      return wallList;
    }).catch(function (err) {
      console.warn('[dsh OS] 壁纸库读取失败：', err);
      wallList = [];
      return wallList;
    });
  }
  function compressWallpaper(file) {
    return new Promise(function (resolve, reject) {
      if (!file) { reject(new Error('没有选择图片')); return; }
      if (file.type && !/^image\//i.test(file.type)) { reject(new Error('请选择图片文件（JPG / PNG / WebP）')); return; }
      if (file.size > 25 * 1024 * 1024) { reject(new Error('图片超过 25MB，请换一张小一点的图片')); return; }
      var fr = new FileReader();
      fr.onerror = function () { reject(new Error('读取图片失败')); };
      fr.onload = function () {
        var img = new Image();
        img.onerror = function () { reject(new Error('无法解析这张图片')); };
        img.onload = function () {
          try {
            var maxW = 2560, maxH = 1600;
            var w = img.naturalWidth || img.width || maxW, h = img.naturalHeight || img.height || maxH;
            var scale = Math.min(1, maxW / Math.max(1, w), maxH / Math.max(1, h));
            var cw = Math.max(1, Math.round(w * scale)), ch = Math.max(1, Math.round(h * scale));
            var c = document.createElement('canvas');
            c.width = cw; c.height = ch;
            var ctx = c.getContext('2d');
            ctx.fillStyle = '#000'; ctx.fillRect(0, 0, cw, ch);
            ctx.drawImage(img, 0, 0, cw, ch);
            resolve({ data: c.toDataURL('image/jpeg', 0.86), width: cw, height: ch });
          } catch (e) { reject(new Error('处理图片失败')); }
        };
        img.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }
  function addWallpaperFile(file) {
    return compressWallpaper(file).then(function (res) {
      var rec = {
        id: 'w' + Date.now() + Math.random().toString(36).slice(2, 7),
        name: String(file.name || '我的图片').replace(/\.[^.]+$/, '').slice(0, 40) || '我的图片',
        data: res.data,
        width: res.width, height: res.height,
        created: Date.now()
      };
      return idbPut(rec).then(function () {
        wallList.unshift(rec);
        setWallpaperImage(rec.id, true);
        return rec;
      });
    });
  }
  function setWallpaperImage(id, silent) {
    var rec = null;
    for (var i = 0; i < wallList.length; i++) if (wallList[i].id === id) { rec = wallList[i]; break; }
    if (!rec) { toast('墙纸', '没有找到这张图片', 'image'); return false; }
    state.customWallpaperId = rec.id;
    state.customWallpaper = null;
    wallActive = rec;
    save(); applySettings();
    if (!silent) toast('墙纸', '已把「' + rec.name + '」设为桌面背景', 'wallpaper');
    return true;
  }
  function importWallpaperRecord(rec) {
    if (!rec || !rec.id || !rec.data) return Promise.reject(new Error('壁纸数据无效'));
    var exist = false;
    for (var i = 0; i < wallList.length; i++) if (wallList[i].id === rec.id) { exist = true; break; }
    var clean = {
      id: String(rec.id).slice(0, 48),
      name: String(rec.name || '我的图片').slice(0, 60),
      data: rec.data,
      width: +rec.width || 0, height: +rec.height || 0,
      created: +rec.created || Date.now()
    };
    return idbPut(clean).then(function () {
      if (!exist) {
        wallList.unshift(clean);
        wallList.sort(function (a, b) { return (b.created || 0) - (a.created || 0); });
      }
      syncActiveWallpaper();
      applySettings();
      return clean;
    });
  }
  function removeWallpaperImage(id) {
    return idbDelete(id).then(function () {
      wallList = wallList.filter(function (r) { return r.id !== id; });
      if (state.customWallpaperId === id) {
        state.customWallpaperId = null; wallActive = null;
        save(); applySettings();
      }
      if (D.cloud && D.cloud.removeWallpaper) { try { D.cloud.removeWallpaper(id); } catch (e) { } }
      toast('墙纸', '已从我的图片中移除', 'trash');
      return true;
    }).catch(function (e) {
      toast('墙纸', '删除失败：' + (e && e.message ? e.message : e), 'info');
      return false;
    });
  }
  D.wallpapers = {
    list: function () { return wallList.slice(); },
    active: function () { return wallActive; },
    ready: function () { return !!wallList; },
    refresh: loadWallpapers,
    addFile: addWallpaperFile,
    importRecord: importWallpaperRecord,
    remove: removeWallpaperImage,
    setActive: setWallpaperImage,
    compress: compressWallpaper
  };
  // 首次启动立即预热壁纸库，设置面板/访达打开时可同步读取已有列表
  loadWallpapers().then(function () { applySettings(); });

  function applySettings() {
    document.body.dataset.theme = state.theme;
    document.body.dataset.wallpaper = String(state.wallpaper);
    document.documentElement.style.setProperty('--accent', state.accent);
    var custom = (state.customWallpaperId && wallActive && wallActive.data) ? wallActive.data : '';
    if (safeMode) {
      wp.className = 'wp-' + state.wallpaper;
      wp.style.backgroundImage = '';
    } else if (custom) {
      wp.className = 'wp-custom';
      wp.style.backgroundImage = 'url("' + custom + '")';
    } else if (state.customWallpaper) {
      wp.className = 'wp-custom';
      wp.style.backgroundImage = state.customWallpaper;
    } else {
      wp.className = 'wp-' + state.wallpaper;
      wp.style.backgroundImage = '';
    }
    applyBrightness();
    dock.style.setProperty('--dock-size', state.dockSize + 'px');
    q('#widgets').style.display = (state.widgets && !safeMode) ? '' : 'none';
    document.body.classList.toggle('no-dots', !state.dots);
    document.body.classList.toggle('safe-mode', safeMode);
    tickClock();
    if (q('#control') && !q('#control').classList.contains('hidden')) renderControl();
  }
  function applyBrightness() {
    var base = state.theme === 'dark' ? 0.62 : 1;
    var b = base * (0.72 + state.brightness / 100 * 0.35);
    wp.style.filter = 'brightness(' + b.toFixed(2) + ') saturate(' + (state.theme === 'dark' ? .9 : 1) + ')';
  }
  function setTheme(t) {
    state.theme = (t === 'dark' ? 'dark' : 'light');
    save(); applySettings();
    toast('外观', state.theme === 'dark' ? '已切换到深色模式' : '已切换到浅色模式', state.theme === 'dark' ? 'moon' : 'sun');
  }
  function setWallpaper(i) {
    state.wallpaper = clamp(+i, 0, 3);
    state.customWallpaper = null;
    state.customWallpaperId = null;
    wallActive = null;
    save(); applySettings();
    toast('墙纸', '桌面背景已更换', 'wallpaper');
  }
  function setCustomWallpaper(gradient) {
    state.customWallpaper = String(gradient || '');
    state.customWallpaperId = null;
    wallActive = null;
    save(); applySettings();
    toast('墙纸', '已将内置照片设为桌面背景', 'wallpaper');
  }
  function resetSettings() {
    Object.keys(DEFAULTS).forEach(function (k) { state[k] = DEFAULTS[k]; });
    wallActive = null;
    save(); applySettings(); renderDock(); renderDesktopIcons();
  }

  /* ---------------- Clock ---------------- */
  var WD = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  function tickClock() {
    var d = new Date(), h = pad(d.getHours()), m = pad(d.getMinutes()), s = pad(d.getSeconds());
    var menustr = (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + WD[d.getDay()] + ' ' + h + ':' + m + (state.seconds ? ':' + s : '');
    q('#mb-clock').textContent = menustr;
    var lt = q('#lock-time'), ld = q('#lock-date');
    if (lt) lt.textContent = h + ':' + m;
    if (ld) ld.textContent = (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + WD[d.getDay()];
    var wc = q('[data-wg-clock]'), wd = q('[data-wg-date]');
    if (wc) wc.textContent = h + ':' + m;
    if (wd) wd.textContent = WD[d.getDay()] + ' · ' + (d.getMonth() + 1) + '月' + d.getDate() + '日';
  }

  /* ---------------- Toast & Notifications ---------------- */
  function toast(title, text, icon) {
    var box = q('#toasts');
    while (box.children.length >= 3) box.firstChild.remove();
    var el = document.createElement('div');
    el.className = 'toast';
    D.setHTML(el, '<div class="t-icon">' + D.icon(icon || 'info') + '</div><div><div class="t-title">' + D.esc(title) +
      '</div><div class="t-text">' + D.esc(text) + '</div></div>');
    q('#toasts').appendChild(el);
    setTimeout(function () { el.classList.add('out'); setTimeout(function () { el.remove(); }, 320); }, 3200);
  }
  var notifications = [
    { t: '欢迎使用 dsh OS', x: '桌面已准备就绪，试试 Ctrl / ⌘ + 空格 打开聚焦搜索。', i: 'sparkles', time: '刚刚' },
    { t: '系统已更新', x: 'dsh OS 1.0.8 安装完成，全部内置应用运行正常。', i: 'gear', time: '今天 20:17' }
  ];
  function renderNotifs() {
    var box = q('#notif-list');
    D.setHTML(box, notifications.length ? notifications.map(function (n) {
      return '<div class="notif-card"><div class="nc-icon">' + D.icon(n.i) + '</div><div class="nc-body">' +
        '<div class="nc-title">' + D.esc(n.t) + '</div><div class="nc-text">' + D.esc(n.x) + '</div>' +
        '<div class="nc-time">' + D.esc(n.time) + '</div></div></div>';
    }).join('') : '<div class="notif-empty">没有新通知</div>');
  }
  function notify(title, text) {
    notifications.unshift({ t: title, x: text, i: 'bell', time: '刚刚' });
    renderNotifs(); toast(title, text, 'bell');
  }

  /* ---------------- Window manager ---------------- */
  function appTitle(app, opts) { return (opts && opts.title) || app.name; }

  function open(id, opts) {
    var app = D.appById[id];
    if (!app) { toast('dsh OS', '未找到应用：' + id, 'info'); return; }
    if (app.special) { showLaunchpad(); return; }
    opts = opts || {};
    if (!opts.forceNew && opts.content === undefined) {
      var found = null;
      windows.forEach(function (w) { if (w.appId === id && !w.closing && !found) found = w; });
      if (found) { if (found.minimized) restoreWin(found); focusWin(found); return found; }
    }
    return createWindow(app, opts);
  }

  function createWindow(app, opts) {
    var id = 'w' + (++winSeq), n = windows.size;
    var w = Math.min(app.w || 600, window.innerWidth - 40);
    var h = Math.min(app.h || 400, window.innerHeight - 130);
    var spot = [[0.16, 0.07], [0.40, 0.12], [0.26, 0.27], [0.46, 0.19], [0.20, 0.16], [0.34, 0.23]][n % 6];
    var left = clamp(Math.round(window.innerWidth * spot[0]), 12, Math.max(12, window.innerWidth - w - 12));
    var top = clamp(Math.round(window.innerHeight * spot[1]), 32, Math.max(32, window.innerHeight - h - 90));

    var el = document.createElement('div');
    el.className = 'window opening';
    el.style.left = left + 'px'; el.style.top = top + 'px';
    el.style.width = w + 'px'; el.style.height = h + 'px';
    el.style.zIndex = ++zTop;
    D.setHTML(el, '<div class="titlebar">' +
        '<div class="traffic">' +
          '<button class="light l-red" data-w="close" title="关闭">' + D.icon('x') + '</button>' +
          '<button class="light l-yellow" data-w="min" title="最小化">' + D.icon('minus') + '</button>' +
          '<button class="light l-green" data-w="max" title="最大化">' + D.icon('plus') + '</button>' +
        '</div>' +
        '<div class="win-title">' + D.esc(appTitle(app, opts)) + '</div>' +
        '<div class="win-title-right"><span class="win-badge">dsh OS</span></div>' +
      '</div>' +
      '<div class="window-body"></div>' +
      '<div class="resize-handle"></div>');

    var win = {
      id: id, appId: app.id, el: el, body: q('.window-body', el),
      titleEl: q('.win-title', el), opts: opts,
      minimized: false, maximized: false, closing: false, restoreRect: null, onClose: null
    };
    D.setHTML(win.body, app.render(win));
    q('#windows').appendChild(el);
    windows.set(id, win);
    try { app.init(win); } catch (err) { console.error('[dsh OS] app init error:', app.id, err); }
    focusWin(win);
    bindWindow(win);
    renderDock();
    setTimeout(function () { el.classList.remove('opening'); }, 320);
    return win;
  }

  function focusWin(win) {
    if (!win || win.closing) return;
    windows.forEach(function (w) { w.el.classList.add('inactive'); });
    win.el.classList.remove('inactive');
    win.el.style.zIndex = ++zTop;
    activeWin = win;
    q('#mb-appname').textContent = D.appById[win.appId].name;
    updateDockDots();
  }

  function topmost() {
    var best = null;
    windows.forEach(function (w) { if (!w.closing && !w.minimized && (!best || +w.el.style.zIndex > +best.el.style.zIndex)) best = w; });
    return best;
  }

  function closeWin(win) {
    if (!win || win.closing) return;
    win.closing = true;
    if (win.onClose) { try { win.onClose(); } catch (e) { } }
    win.el.style.willChange = 'transform, opacity';
    win.el.style.transition = 'transform .2s ease, opacity .2s ease';
    win.el.style.transform = 'scale(.93)';
    win.el.style.opacity = '0';
    setTimeout(function () {
      win.el.remove(); windows.delete(win.id); renderDock(); updateDockHide();
      if (activeWin === win) {
        activeWin = null;
        var t = topmost();
        if (t) focusWin(t); else q('#mb-appname').textContent = '访达';
      }
    }, 210);
  }

  function minimizeWin(win) {
    if (!win || win.minimized) return;
    win.minimized = true;
    var r = win.el.getBoundingClientRect();
    var target = dock.getBoundingClientRect();
    win.el.style.transition = 'transform .34s cubic-bezier(.4,0,.7,.4), opacity .3s ease';
    win.el.style.transformOrigin = 'bottom left';
    win.el.style.transform = 'translate(' + ((target.left + target.width / 2 - r.left) / r.width * 100) + '%, ' +
      ((target.top - r.top) / r.height * 100) + '%) scale(.04)';
    win.el.style.opacity = '0';
    setTimeout(function () { win.el.style.display = 'none'; }, 350);
    renderDock(); updateDockHide();
    var t = topmost(); if (t) focusWin(t);
  }
  function restoreWin(win) {
    if (!win.minimized) return;
    win.minimized = false;
    win.el.style.display = '';
    win.el.style.transition = 'none';
    win.el.style.transform = 'scale(.9)';
    win.el.style.opacity = '0';
    requestAnimationFrame(function () {
      win.el.style.transition = 'transform .3s cubic-bezier(.2,.9,.3,1), opacity .25s ease';
      win.el.style.transform = '';
      win.el.style.opacity = '1';
    });
    focusWin(win); renderDock(); updateDockHide();
  }

  function maxRect() {
    return { l: 0, t: 28, w: window.innerWidth, h: window.innerHeight - 28 };
  }
  // 音乐应用全屏时隐藏 Dock，露出底部播放控制条
  function updateDockHide() {
    var hide = false;
    windows.forEach(function (w) {
      if (!w.closing && !w.minimized && w.maximized && w.appId === 'music') hide = true;
    });
    document.body.classList.toggle('dock-hidden', hide);
  }
  function maximizeWin(win) {
    if (!win.maximized) {
      win.restoreRect = {
        l: win.el.style.left, t: win.el.style.top, w: win.el.style.width, h: win.el.style.height
      };
      win.el.classList.add('animating');
      var r = maxRect();
      win.el.style.left = r.l + 'px'; win.el.style.top = r.t + 'px';
      win.el.style.width = r.w + 'px'; win.el.style.height = r.h + 'px';
      win.el.classList.add('is-max');
      win.maximized = true;
      setTimeout(function () { win.el.classList.remove('animating'); }, 320);
    } else {
      win.el.classList.add('animating');
      win.el.classList.remove('is-max');
      var rr = win.restoreRect;
      win.el.style.left = rr.l; win.el.style.top = rr.t; win.el.style.width = rr.w; win.el.style.height = rr.h;
      win.maximized = false;
      setTimeout(function () { win.el.classList.remove('animating'); }, 320);
    }
    updateDockHide();
    focusWin(win);
  }

  function bindWindow(win) {
    var el = win.el, bar = q('.titlebar', el);
    el.addEventListener('pointerdown', function () { focusWin(win); });
    q('.traffic', el).addEventListener('click', function (e) {
      var b = e.target.closest('[data-w]'); if (!b) return;
      e.stopPropagation();
      if (b.dataset.w === 'close') closeWin(win);
      if (b.dataset.w === 'min') minimizeWin(win);
      if (b.dataset.w === 'max') maximizeWin(win);
    });
    bar.addEventListener('dblclick', function (e) {
      if (e.target.closest('.traffic')) return;
      maximizeWin(win);
    });
    bar.addEventListener('pointerdown', function (e) {
      if (e.target.closest('button') || e.target.closest('.traffic') || win.maximized) return;
      e.preventDefault();
      var sx = e.clientX, sy = e.clientY;
      var ol = parseFloat(el.style.left) || 0, ot = parseFloat(el.style.top) || 0;
      el.style.transition = 'none'; focusWin(win);
      function mv(ev) {
        el.style.left = clamp(ol + ev.clientX - sx, 0, window.innerWidth - 120) + 'px';
        el.style.top = clamp(ot + ev.clientY - sy, 28, window.innerHeight - 45) + 'px';
      }
      function up() {
        document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up);
        el.style.transition = '';
      }
      document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up);
    });
    var handle = q('.resize-handle', el);
    handle.addEventListener('pointerdown', function (e) {
      if (win.maximized) return;
      e.preventDefault(); e.stopPropagation(); focusWin(win);
      var sx = e.clientX, sy = e.clientY;
      var ow = el.offsetWidth, oh = el.offsetHeight;
      el.style.transition = 'none';
      function mv(ev) {
        el.style.width = clamp(ow + ev.clientX - sx, 300, window.innerWidth - 20) + 'px';
        el.style.height = clamp(oh + ev.clientY - sy, 180, window.innerHeight - 70) + 'px';
      }
      function up() {
        document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up);
        el.style.transition = '';
      }
      document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up);
    });
  }

  /* ---------------- Dock ---------------- */
  function dockItemHtml(app) {
    var running = false;
    windows.forEach(function (w) { if (w.appId === app.id && !w.closing) running = true; });
    return '<div class="dock-item' + (running ? ' running' : '') + '" data-app="' + app.id + '">' +
      '<div class="dock-tip">' + D.esc(app.name) + '</div>' +
      '<div class="dimg">' + D.appIcon(app.icon) + '</div>' +
      '<div class="dock-dot"></div></div>';
  }
  var dockBuilt = false, dockMinKey = '';
  function renderDock() {
    /* 窗口打开/关闭只会改变 running 指示点：直接切类即可，避免重建整个 Dock
       （反复解析 10 个 SVG 图标 + 重建带阴影的层，正是开关应用卡顿的来源） */
    var mkey = '';
    windows.forEach(function (w) {
      if (w.minimized && !w.closing) mkey += w.id + '|' + (w.titleEl ? w.titleEl.textContent : '') + '~';
    });
    if (dockBuilt && mkey === dockMinKey) { updateDockDots(); return; }
    dockMinKey = mkey;
    var html = D.apps.filter(function (a) { return a.dock && !a.dockRight; })
      .map(dockItemHtml).join('');
    html += '<div class="dock-sep"></div>';
    windows.forEach(function (w) {
      if (!w.minimized || w.closing) return;
      html += '<div class="dock-item dock-min" data-restore="' + w.id + '">' +
        '<div class="dock-tip">' + D.esc(w.titleEl.textContent) + '</div>' +
        '<div class="dimg" style="padding:6px">' + D.appIcon(D.appById[w.appId].icon) + '</div></div>';
    });
    html += dockItemHtml(D.appById.trash);
    D.setHTML(dock, html);
    dockBuilt = true;
    dock.style.setProperty('--dock-size', state.dockSize + 'px');
  }
  function updateDockDots() {
    var running = {};
    windows.forEach(function (w) { if (!w.closing) running[w.appId] = true; });
    qa('.dock-item[data-app]', dock).forEach(function (it) {
      it.classList.toggle('running', !!running[it.dataset.app]);
    });
  }
  function bindDock() {
    dock.addEventListener('click', function (e) {
      var r = e.target.closest('[data-restore]');
      if (r) { var w = windows.get(r.dataset.restore); if (w) restoreWin(w); return; }
      var it = e.target.closest('[data-app]'); if (!it) return;
      it.classList.add('pressed');
      setTimeout(function () { it.classList.remove('pressed'); }, 150);
      var id = it.dataset.app;
      if (id === 'launchpad') showLaunchpad();
      else open(id);
    });
    /* Dock 放大效果：缓存图标中心坐标避免每帧强制回流；rAF 合并高频事件；
       缩放目标值交给 70ms 短过渡由合成器插值（不每帧重绘图标内容），
       既跟手又明显减轻软件渲染的负担 */
    var dockItems = [], dockCenters = [], dockRaf = 0, dockX = 0, dockLast = [];
    function cacheDockLayout() {
      dockItems = qa('.dock-item', dock);
      dockCenters = dockItems.map(function (it) {
        var r = it.getBoundingClientRect();
        return r.left + r.width / 2;
      });
      dockLast = [];
    }
    function applyDockMagnify() {
      dockRaf = 0;
      for (var i = 0; i < dockItems.length; i++) {
        var dist = Math.abs(dockX - dockCenters[i]);
        var scale = 1 + 0.62 * Math.max(0, 1 - dist / 130);
        if (scale < 1.004) scale = 1;
        if (dockLast[i] === scale) continue;
        dockLast[i] = scale;
        dockItems[i].style.transform = scale === 1 ? '' :
          'scale(' + scale.toFixed(3) + ') translateY(' + (-(scale - 1) * 18).toFixed(1) + 'px)';
      }
    }
    dock.addEventListener('pointerenter', function () {
      if (state.magnify) cacheDockLayout();
    });
    dock.addEventListener('pointermove', function (e) {
      if (!state.magnify) return;
      if (!dockItems.length || !dockItems[0].isConnected) cacheDockLayout();
      dockX = e.clientX;
      if (!dockRaf) dockRaf = requestAnimationFrame(applyDockMagnify);
    });
    dock.addEventListener('pointerleave', function () {
      if (dockRaf) { cancelAnimationFrame(dockRaf); dockRaf = 0; }
      dockLast = [];
      dockItems.forEach(function (it) { it.style.transform = ''; });
    });
    window.addEventListener('resize', function () { dockItems = []; });
    dock.addEventListener('contextmenu', function (e) {
      var it = e.target.closest('[data-app]'); if (!it) return;
      e.preventDefault();
      var id = it.dataset.app, app = D.appById[id];
      showContextMenu(e.clientX, e.clientY, [
        { t: '打开「' + app.name + '」', a: function () { open(id); } },
        { t: '显示简介', a: function () { toast(app.name, app.en + ' · ' + app.cat, 'info'); } },
        { sep: true },
        { t: '最小化全部窗口', a: minimizeAll },
        { t: '显示桌面', a: showDesktop }
      ]);
    });
  }
  function minimizeAll() { windows.forEach(function (w) { if (!w.minimized) minimizeWin(w); }); }
  function showDesktop() { windows.forEach(function (w) { if (!w.minimized) minimizeWin(w); }); }

  /* ---------------- Menu bar dropdown ---------------- */
  var MENUS = {
    brand: [
      { t: '关于 dsh OS', a: function () { open('about'); } },
      { sep: true },
      { t: '系统设置…', a: function () { open('settings'); } },
      { t: '系统恢复…', a: openRecovery },
      { t: 'App Store…', a: function () { toast('App Store', '应用商店暂未开放下载', 'appstore'); } },
      { sep: true },
      { t: '最近使用的项目', disabled: true },
      { sep: true },
      { t: '锁定屏幕', short: '⌃⌘Q', a: lockScreen },
      { t: '重新启动…', a: reboot },
      { t: '关机…', a: shutdown },
      { sep: true },
      { t: '退出登录 dsh…', a: logout }
    ],
    app: [
      { t: '关于 dsh OS', a: function () { open('about'); } },
      { sep: true },
      { t: '隐藏 dsh OS', short: '⌘H', a: minimizeAll },
      { t: '隐藏其他', a: function () { var a = activeWin; windows.forEach(function (w) { if (w !== a) minimizeWin(w); }); } },
      { sep: true },
      { t: '退出 dsh OS', a: shutdown }
    ],
    file: [
      { t: '新建访达窗口', short: '⌘N', a: function () { open('finder', { forceNew: true }); } },
      { t: '新建备忘录', a: function () { open('notes'); } },
      { t: '打开启动台', a: showLaunchpad },
      { sep: true },
      { t: '关闭窗口', short: '⌘W', a: function () { if (activeWin) closeWin(activeWin); } }
    ],
    edit: [
      { t: '撤销', short: '⌘Z', a: function () { document.execCommand('undo'); } },
      { t: '重做', short: '⇧⌘Z', a: function () { document.execCommand('redo'); } },
      { sep: true },
      { t: '剪切', short: '⌘X', a: function () { document.execCommand('cut'); } },
      { t: '拷贝', short: '⌘C', a: function () { document.execCommand('copy'); } },
      { t: '粘贴', short: '⌘V', a: function () { document.execCommand('paste'); } },
      { t: '全选', short: '⌘A', a: function () { document.execCommand('selectAll'); } }
    ],
    view: [
      { t: '显示启动台', a: showLaunchpad },
      { t: '聚焦搜索', short: '⌘空格', a: showSpotlight },
      { sep: true },
      { t: '切换深色模式', a: function () { setTheme(state.theme === 'dark' ? 'light' : 'dark'); } },
      { t: '显示 / 隐藏小组件', a: function () { state.widgets = !state.widgets; save(); applySettings(); } },
      { sep: true },
      { t: '显示桌面', a: showDesktop }
    ],
    window: [
      { t: '最小化', short: '⌘M', a: function () { if (activeWin) minimizeWin(activeWin); } },
      { t: '缩放', a: function () { if (activeWin) maximizeWin(activeWin); } },
      { sep: true },
      { t: '全部置于顶层', a: function () { windows.forEach(function (w) { if (!w.minimized) focusWin(w); }); } },
      { sep: true },
      { t: '（已打开的窗口）', disabled: true }
    ],
    help: [
      { t: 'dsh OS 帮助', a: function () { open('safari'); setTimeout(function () { toast('Safari', '在地址栏输入 dsh://guide 查看使用指南', 'safari'); }, 300); } },
      { t: '使用指南', a: function () { open('textedit', { title: '使用指南', content: 'Ctrl / ⌘ + 空格  聚焦搜索\n点击 Dock 打开应用\n在终端输入 help 查看命令\n系统设置中可更换壁纸与深浅色', fileMode: true }); } },
      { sep: true },
      { t: '关于 dsh OS', a: function () { open('about'); } }
    ]
  };
  function openDropdown(key, btn) {
    if (key === 'window') {
      var base = MENUS.window.slice(0, 5);
      var list = [];
      windows.forEach(function (w) { if (!w.closing) list.push({ t: w.titleEl.textContent, a: function (win) { return function () { if (win.minimized) restoreWin(win); focusWin(win); }; }(w) }); });
      currentMenuItems = list.length ? base.concat([{ sep: true }], list) : base.concat([{ t: '没有打开的窗口', disabled: true }]);
    } else currentMenuItems = MENUS[key];
    currentMenu = key;
    var dd = q('#dropdown');
    D.setHTML(dd, currentMenuItems.map(function (it, i) {
      if (it.sep) return '<div class="dd-sep"></div>';
      return '<div class="dd-row' + (it.disabled ? ' disabled' : '') + '" data-i="' + i + '">' +
        '<span>' + D.esc(it.t) + '</span>' + (it.short ? '<span class="short">' + it.short + '</span>' : '') + '</div>';
    }).join(''));
    var r = btn.getBoundingClientRect();
    dd.style.left = clamp(r.left, 4, window.innerWidth - 236) + 'px';
    dd.style.top = '29px';
    dd.classList.remove('hidden');
    qa('.mb-item').forEach(function (b) { b.classList.toggle('active', b === btn); });
  }
  function hideDropdown() {
    q('#dropdown').classList.add('hidden');
    qa('.mb-item').forEach(function (b) { b.classList.remove('active'); });
    currentMenu = null;
  }
  function bindMenuBar() {
    D.setHTML(q('#mb-brand'), D.brandMark());
    D.setHTML(q('#mb-battery'), D.icon('battery'));
    D.setHTML(q('#mb-wifi'), D.icon('wifi'));
    D.setHTML(q('#mb-bluetooth'), D.icon('bluetooth'));
    D.setHTML(q('#mb-search'), D.icon('search'));
    D.setHTML(q('#mb-control'), D.icon('control'));
    qa('.mb-item[data-menu], #mb-brand').forEach(function (b) {
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        var key = b.id === 'mb-brand' ? 'brand' : b.dataset.menu;
        if (currentMenu === key && !q('#dropdown').classList.contains('hidden')) hideDropdown();
        else openDropdown(key, b);
      });
      b.addEventListener('pointerenter', function () {
        if (currentMenu && currentMenu !== (b.id === 'mb-brand' ? 'brand' : b.dataset.menu)) {
          openDropdown(b.id === 'mb-brand' ? 'brand' : b.dataset.menu, b);
        }
      });
    });
    q('#dropdown').addEventListener('click', function (e) {
      var row = e.target.closest('.dd-row'); if (!row || row.classList.contains('disabled')) return;
      var it = currentMenuItems[+row.dataset.i];
      hideDropdown();
      if (it && it.a) setTimeout(it.a, 10);
    });
    q('#mb-search').addEventListener('click', function (e) { e.stopPropagation(); showSpotlight(); });
    q('#mb-wifi').addEventListener('click', function (e) { e.stopPropagation(); toggleControl(); });
    q('#mb-battery').addEventListener('click', function (e) { e.stopPropagation(); toggleControl(); });
    q('#mb-bluetooth').addEventListener('click', function (e) { e.stopPropagation(); toggleControl(); });
    q('#mb-control').addEventListener('click', function (e) { e.stopPropagation(); toggleControl(); });
    q('#mb-clock').addEventListener('click', function (e) { e.stopPropagation(); toggleNotif(); });
    q('#notif-clear').addEventListener('click', function () { notifications = []; renderNotifs(); });
  }

  /* ---------------- Context menu ---------------- */
  var ctxItems = null;
  function showContextMenu(x, y, items) {
    ctxItems = items;
    var cm = q('#contextmenu');
    D.setHTML(cm, items.map(function (it, i) {
      if (it.sep) return '<div class="dd-sep"></div>';
      return '<div class="dd-row' + (it.disabled ? ' disabled' : '') + '" data-i="' + i + '"><span>' + D.esc(it.t) + '</span>' +
        (it.short ? '<span class="short">' + it.short + '</span>' : '') + '</div>';
    }).join(''));
    cm.style.left = clamp(x, 4, window.innerWidth - 214) + 'px';
    cm.style.top = clamp(y, 30, window.innerHeight - items.length * 28 - 20) + 'px';
    cm.classList.remove('hidden');
  }
  function hideContextMenu() { q('#contextmenu').classList.add('hidden'); }
  q('#contextmenu').addEventListener('click', function (e) {
    var row = e.target.closest('.dd-row'); if (!row || row.classList.contains('disabled')) return;
    var it = ctxItems[+row.dataset.i]; hideContextMenu();
    if (it && it.a) setTimeout(it.a, 10);
  });

  /* ---------------- Desktop icons ---------------- */
  var DESK_ITEMS = [
    { n: 'Macintosh HD', ic: 'drive', a: function () { open('finder'); } },
    { n: '项目', ic: 'folder', a: function () { open('finder'); } },
    { n: '关于 dsh OS.txt', ic: 'file', a: function () { open('textedit', { title: '关于 dsh OS.txt', content: 'dsh OS 1.0.8\n\n一个运行在浏览器里的 macOS 风格桌面系统。\n纯 HTML / CSS / JavaScript，零依赖，可离线运行。', fileMode: true }); } },
    { n: '壁纸.png', ic: 'image', a: function () { open('photos'); } },
    { n: '使用指南.md', ic: 'file', a: function () { open('textedit', { title: '使用指南.md', content: '# dsh OS 使用指南\n\n⌘/Ctrl + 空格  聚焦搜索\n拖动标题栏移动窗口\n系统设置里可以换壁纸和主题\n终端输入 help 试试看', fileMode: true }); } }
  ];
  function renderDesktopIcons() {
    var box = q('#desktop-icons'), pos = D.store('deskpos') || [];
    D.setHTML(box, DESK_ITEMS.map(function (it, i) {
      var p = pos[i] || { x: 0, y: i * 90 };
      return '<div class="desk-icon" data-i="' + i + '" style="position:absolute;left:' + p.x + 'px;top:' + p.y + 'px">' +
        '<div class="di-img">' + D.fileIcon(it.ic) + '</div><div class="di-label">' + D.esc(it.n) + '</div></div>';
    }).join(''));
  }
  function bindDesktop() {
    var box = q('#desktop-icons'), drag = null;
    box.addEventListener('pointerdown', function (e) {
      var it = e.target.closest('.desk-icon'); if (!it) return;
      qa('.desk-icon', box).forEach(function (x) { x.classList.remove('selected'); });
      it.classList.add('selected');
      var sx = e.clientX, sy = e.clientY;
      var ol = parseFloat(it.style.left) || 0, ot = parseFloat(it.style.top) || 0;
      var moved = false;
      function mv(ev) {
        var nx = ol + ev.clientX - sx, ny = ot + ev.clientY - sy;
        if (Math.abs(ev.clientX - sx) > 3 || Math.abs(ev.clientY - sy) > 3) moved = true;
        it.style.left = clamp(nx, -80, box.clientWidth - 20) + 'px';
        it.style.top = clamp(ny, 0, box.clientHeight - 80) + 'px';
        if (moved) it.style.zIndex = 9;
      }
      function up() {
        document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up);
        if (moved) {
          var pos = qa('.desk-icon', box).map(function (x) { return { x: parseFloat(x.style.left) || 0, y: parseFloat(x.style.top) || 0 }; });
          D.store('deskpos', pos);
        }
      }
      document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up);
    });
    box.addEventListener('dblclick', function (e) {
      var it = e.target.closest('.desk-icon'); if (it) DESK_ITEMS[+it.dataset.i].a();
    });
    box.addEventListener('contextmenu', function (e) {
      var it = e.target.closest('.desk-icon');
      e.preventDefault();
      if (it) {
        var i = +it.dataset.i;
        showContextMenu(e.clientX, e.clientY, [
          { t: '打开', a: DESK_ITEMS[i].a },
          { t: '显示简介', a: function () { toast(DESK_ITEMS[i].n, '桌面项目 · dsh OS', 'info'); } },
          { sep: true },
          { t: '移到废纸篓', a: function () { toast('废纸篓', '当前版本暂不支持删除桌面项目', 'trash'); } }
        ]);
      } else desktopContext(e);
    });

    /* desktop background: right-click + rubber-band selection */
    desktop.addEventListener('contextmenu', function (e) {
      if (e.target.closest('.window') || e.target.closest('.desk-icon')) return;
      e.preventDefault(); desktopContext(e);
    });
    function desktopContext(e) {
      showContextMenu(e.clientX, e.clientY, [
        { t: '新建文件夹', a: function () { toast('访达', '已创建新文件夹（仅本次会话有效）', 'folder'); } },
        { t: '更改墙纸', a: function () { setWallpaper((state.wallpaper + 1) % 4); } },
        { t: '整理图标', a: function () { D.store('deskpos', null); renderDesktopIcons(); toast('桌面', '图标已整理', 'grid'); } },
        { sep: true },
        { t: '显示简介', a: function () { open('about'); } }
      ]);
    }
    var sel = q('#selection'), sx = 0, sy = 0, selecting = false;
    desktop.addEventListener('pointerdown', function (e) {
      if (e.target.closest('.window') || e.target.closest('.desk-icon') || e.target.closest('#widgets')) return;
      qa('.desk-icon', box).forEach(function (x) { x.classList.remove('selected'); });
      selecting = true; sx = e.clientX; sy = e.clientY;
      sel.style.display = 'block';
      sel.style.left = sx + 'px'; sel.style.top = sy + 'px';
      sel.style.width = '0px'; sel.style.height = '0px';
      hideDropdown(); hideContextMenu();
    });
    document.addEventListener('pointermove', function (e) {
      if (!selecting) return;
      var x = Math.min(sx, e.clientX), y = Math.min(sy, e.clientY);
      var w = Math.abs(e.clientX - sx), h = Math.abs(e.clientY - sy);
      sel.style.left = x + 'px'; sel.style.top = y + 'px';
      sel.style.width = w + 'px'; sel.style.height = h + 'px';
      qa('.desk-icon', box).forEach(function (it) {
        var r = it.getBoundingClientRect();
        it.classList.toggle('selected', r.left < x + w && r.right > x && r.top < y + h && r.bottom > y);
      });
    });
    document.addEventListener('pointerup', function () {
      if (!selecting) return;
      selecting = false; sel.style.display = 'none';
    });
  }

  /* ---------------- Widgets ---------------- */
  function renderWidgets() {
    D.setHTML(q('#widgets'), '<div class="widget"><div class="wg-label">时钟</div><div class="wg-clock" data-wg-clock>--:--</div><div class="wg-date" data-wg-date></div></div>' +
      '<div class="widget"><div class="wg-label">天气 · 本地</div><div class="wg-weather"><span style="color:#ffd60a">' + D.icon('sun') + '</span>' +
      '<div><div class="wg-temp">24°</div><div style="font-size:11px;opacity:.85">晴 · 舒适</div></div></div></div>' +
      '<div class="widget"><div class="wg-label">日历</div><div class="wg-cal"><div class="wg-cal-day" id="wg-day"></div>' +
      '<div class="wg-cal-meta" id="wg-meta"></div></div></div>');
    var d = new Date();
    q('#wg-day').textContent = d.getDate();
    D.setHTML(q('#wg-meta'), (d.getMonth() + 1) + ' 月 · ' + WD[d.getDay()] + '<br>今天没有日程');
  }

  /* ---------------- Spotlight ---------------- */
  var spotIdx = 0, spotResults = [];
  function showSpotlight() {
    hideDropdown(); hideContextMenu();
    q('#control').classList.add('hidden'); q('#notification').classList.add('hidden');
    q('#spotlight').classList.remove('hidden');
    D.setHTML(q('#spot-icon'), D.icon('search'));
    var inp = q('#spot-input'); inp.value = '';
    renderSpot('');
    setTimeout(function () { inp.focus(); }, 30);
  }
  function hideSpotlight() { q('#spotlight').classList.add('hidden'); }
  function renderSpot(v) {
    v = (v || '').trim().toLowerCase();
    var list = D.apps.filter(function (a) { return !a.special || a.id === 'launchpad'; });
    if (v) list = list.filter(function (a) {
      return (a.name + ' ' + a.en + ' ' + a.id + ' ' + a.cat).toLowerCase().indexOf(v) >= 0;
    });
    spotResults = list; spotIdx = 0;
    D.setHTML(q('#spot-results'), list.length ? list.map(function (a, i) {
      return '<div class="spot-res' + (i === 0 ? ' active' : '') + '" data-i="' + i + '">' +
        '<div class="sr-icon">' + D.appIcon(a.icon) + '</div><div class="sr-name">' + D.esc(a.name) + '</div>' +
        '<div class="sr-sub">' + D.esc(a.en) + ' · ' + D.esc(a.cat) + '</div></div>';
    }).join('') : '<div class="spot-empty">没有找到「' + D.esc(v) + '」相关的应用</div>');
  }
  function moveSpot(delta) {
    if (!spotResults.length) return;
    spotIdx = (spotIdx + delta + spotResults.length) % spotResults.length;
    qa('#spot-results .spot-res').forEach(function (r, i) { r.classList.toggle('active', i === spotIdx); });
    var el = q('#spot-results .spot-res.active'); if (el) el.scrollIntoView({ block: 'nearest' });
  }
  function launchSpot() {
    var a = spotResults[spotIdx]; if (!a) return;
    hideSpotlight();
    if (a.id === 'launchpad') showLaunchpad(); else open(a.id);
  }
  function bindSpotlight() {
    var inp = q('#spot-input');
    inp.addEventListener('input', function () { renderSpot(inp.value); });
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); moveSpot(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); moveSpot(-1); }
      else if (e.key === 'Enter') { e.preventDefault(); launchSpot(); }
      else if (e.key === 'Escape') hideSpotlight();
    });
    q('#spot-results').addEventListener('click', function (e) {
      var r = e.target.closest('.spot-res'); if (!r) return;
      spotIdx = +r.dataset.i; launchSpot();
    });
    q('#spotlight').addEventListener('pointerdown', function (e) {
      if (e.target.id === 'spotlight') hideSpotlight();
    });
  }

  /* ---------------- Launchpad ---------------- */
  function showLaunchpad() {
    hideDropdown(); hideSpotlight();
    q('#control').classList.add('hidden'); q('#notification').classList.add('hidden');
    q('#launchpad').classList.remove('hidden');
    D.setHTML(q('#lp-search-icon'), D.icon('search'));
    var inp = q('#lp-input'); inp.value = ''; renderLP('');
    setTimeout(function () { inp.focus(); }, 40);
  }
  function hideLaunchpad() { q('#launchpad').classList.add('hidden'); }
  function renderLP(v) {
    v = (v || '').trim().toLowerCase();
    var list = D.apps.filter(function (a) { return a.id !== 'launchpad' && a.id !== 'trash'; });
    if (v) list = list.filter(function (a) { return (a.name + ' ' + a.en + ' ' + a.id + ' ' + a.cat).toLowerCase().indexOf(v) >= 0; });
    D.setHTML(q('#lp-grid'), list.map(function (a) {
      return '<div class="lp-app" data-app="' + a.id + '"><div class="lp-img">' + D.appIcon(a.icon) + '</div>' +
        '<div class="lp-name">' + D.esc(a.name) + '</div></div>';
    }).join('') || '<div style="grid-column:1/-1;color:rgba(255,255,255,.7);text-align:center;padding:40px">没有找到应用</div>');
  }
  function bindLaunchpad() {
    q('#lp-input').addEventListener('input', function () { renderLP(q('#lp-input').value); });
    q('#lp-input').addEventListener('keydown', function (e) {
      if (e.key === 'Escape') hideLaunchpad();
      if (e.key === 'Enter') { var f = q('.lp-app'); if (f) { hideLaunchpad(); open(f.dataset.app); } }
    });
    q('#lp-grid').addEventListener('click', function (e) {
      var a = e.target.closest('.lp-app'); if (!a) return;
      hideLaunchpad(); setTimeout(function () { open(a.dataset.app); }, 160);
    });
    q('#launchpad').addEventListener('pointerdown', function (e) {
      if (e.target.id === 'launchpad' || e.target.className === 'lp-grid' || e.target.className === 'lp-dots') hideLaunchpad();
    });
  }

  /* ---------------- Control center / Notification center ---------------- */
  function toggleControl() {
    var c = q('#control'), show = c.classList.contains('hidden');
    q('#notification').classList.add('hidden');
    if (show) { renderControl(); c.classList.remove('hidden'); } else c.classList.add('hidden');
    hideDropdown();
  }
  function toggleNotif() {
    var n = q('#notification'), show = n.classList.contains('hidden');
    q('#control').classList.add('hidden');
    if (show) { renderNotifs(); n.classList.remove('hidden'); } else n.classList.add('hidden');
    hideDropdown();
  }
  function renderControl() {
    var dark = state.theme === 'dark';
    D.setHTML(q('#cc-grid'), '<div class="cc-tile"><div class="cc-toggle" data-cc="wifi"><div class="cc-ic">' + D.icon('wifi') + '</div><div>Wi‑Fi<div class="cc-sub">dsh-Network</div></div></div></div>' +
      '<div class="cc-tile"><div class="cc-toggle" data-cc="bt"><div class="cc-ic">' + D.icon('bluetooth') + '</div><div>蓝牙<div class="cc-sub">开启</div></div></div></div>' +
      '<div class="cc-tile"><div class="cc-toggle' + (dark ? '' : ' off') + '" data-cc="dark"><div class="cc-ic">' + D.icon(dark ? 'moon' : 'sun') + '</div><div>深色模式<div class="cc-sub">' + (dark ? '已开启' : '已关闭') + '</div></div></div></div>' +
      '<div class="cc-tile"><div class="cc-toggle" data-cc="focus"><div class="cc-ic">' + D.icon('moon') + '</div><div>专注模式<div class="cc-sub">勿扰</div></div></div></div>' +
      '<div class="cc-tile wide"><div class="cc-label"><span>' + D.icon('brightness') + ' 显示器亮度</span><span>' + state.brightness + '%</span></div>' +
      '<div class="cc-slider"><div class="bar" style="--val:' + state.brightness + '%">' + D.icon('sun') + '</div><input type="range" min="20" max="100" value="' + state.brightness + '" data-cc-range="brightness"></div></div>' +
      '<div class="cc-tile wide"><div class="cc-label"><span>' + D.icon('volume') + ' 声音</span><span>65%</span></div>' +
      '<div class="cc-slider"><div class="bar" style="--val:65%">' + D.icon('volume') + '</div><input type="range" min="0" max="100" value="65" data-cc-range="volume"></div></div>' +
      '<div class="cc-tile wide" style="display:flex;align-items:center;justify-content:space-between"><div><div style="font-size:12px;font-weight:600">dsh OS</div><div class="cc-sub">一切运行正常 · 版本 1.0.8</div></div>' +
      '<button class="btn" data-cc="settings">' + D.icon('gear') + ' 系统设置</button></div>');
  }
  function bindControl() {
    q('#control').addEventListener('click', function (e) {
      var t = e.target.closest('[data-cc]');
      if (t && t.dataset.cc === 'dark') { setTheme(state.theme === 'dark' ? 'light' : 'dark'); return; }
      if (t && t.dataset.cc === 'settings') { q('#control').classList.add('hidden'); open('settings'); return; }
      if (t && t.dataset.cc === 'wifi') { toast('Wi‑Fi', '已连接到 dsh-Network', 'wifi'); return; }
      if (t && t.dataset.cc === 'bt') { toast('蓝牙', '蓝牙设备列表为空', 'bluetooth'); return; }
      if (t && t.dataset.cc === 'focus') { toast('专注模式', '专注模式暂未启用勿扰', 'moon'); return; }
    });
    q('#control').addEventListener('input', function (e) {
      var r = e.target.closest('[data-cc-range]'); if (!r) return;
      var v = +r.value;
      r.parentNode.querySelector('.bar').style.setProperty('--val', v + '%');
      var label = r.closest('.cc-tile').querySelector('.cc-label span:last-child');
      if (label) label.textContent = v + '%';
      if (r.dataset.ccRange === 'brightness') { state.brightness = v; save(); applyBrightness(); }
    });
  }

  /* ---------------- Account login gate ---------------- */
  var LOGIN_USER = 'CIT-DSHOS';
  var LOGIN_PASS = '674213';
  var loginStep = 'user';

  // 苹果激活风格：多国语言用 SVG 描边逐个「写」出来，一个写完换下一个并循环
  function startLangAnimation() {
    var txt = q('#welcome-lang-text');
    if (!txt) return;
    var words = ['你好', 'Hello', 'Bonjour', 'Hola', 'こんにちは', '안녕하세요', 'Ciao', 'Olá', 'Привет'];
    var i = 0, timer = null;
    function writeOne() {
      var word = words[i % words.length];
      txt.textContent = word;
      var len;
      try { len = txt.getComputedTextLength() * 1.4; } catch (e) { len = word.length * 26 + 40; }
      if (!len || !isFinite(len)) len = word.length * 26 + 40;
      txt.style.strokeDasharray = len + ' ' + (len + 4);
      txt.style.strokeDashoffset = String(len);
      txt.style.fillOpacity = '0';
      // 强制重排后再开始动画，确保 dashoffset 起点生效
      void txt.getBoundingClientRect();
      txt.style.transition = 'stroke-dashoffset 1.15s cubic-bezier(.4,.05,.3,1), fill-opacity .5s ease .75s';
      txt.style.strokeDashoffset = '0';
      txt.style.fillOpacity = '1';
      i++;
      timer = setTimeout(writeOne, 2300);
    }
    writeOne();
    return function stop() { if (timer) clearTimeout(timer); };
  }

  // 首次登录欢迎页（苹果激活风格）：仅第一次进入时展示，点「开始登录」后进入账号登录
  function initWelcome() {
    var welcome = q('#welcome-gate');
    var login = q('#login-gate');
    if (!welcome) return;
    var params = new URLSearchParams(location.search);
    var skipLogin = params.get('nologin') === '1';
    var logged = false;
    try { logged = !!D.store('loggedIn'); } catch (e) { logged = false; }
    // ?welcome=1 强制重看欢迎页（无视已登录标记），方便随时回看首次体验
    var forceWelcome = params.get('welcome') === '1';
    var welcomed = false;
    try { welcomed = !!D.store('welcomed'); } catch (e) { welcomed = false; }

    D.setHTML(q('#welcome-logo'), D.logo('#1d1d1f'));
    if (skipLogin || (logged && !forceWelcome)) {
      // 已登录（或测试跳过）：崩溃自愈重启后按 dsh.loggedIn 直接恢复桌面
      welcome.classList.add('hidden');
      return;
    }
    if (welcomed && !forceWelcome) {
      // 非首次：直接进入登录页，并尝试受信任设备免密恢复
      welcome.classList.add('hidden');
      if (login) login.classList.remove('hidden');
      if (D.os && D.os.autoLogin) D.os.autoLogin();
      return;
    }
    // 首次：显示欢迎页，先隐藏登录页，启动多国语言描边动画
    welcome.classList.remove('hidden', 'fade');
    if (login) login.classList.add('hidden');
    var stopAnim = startLangAnimation();
    q('#welcome-start').addEventListener('click', function () {
      if (stopAnim) stopAnim();
      try { D.store('welcomed', true); } catch (e) { }
      // 清掉 URL 里的强制参数，避免下次普通刷新又弹欢迎页
      try {
        var u = new URL(location.href);
        if (u.searchParams.get('welcome') === '1') {
          u.searchParams.delete('welcome');
          history.replaceState(null, '', u.href);
        }
      } catch (e) { }
      // 关键：先把登录页显示出来（它在欢迎页下层），再淡出欢迎页。
      // 顺序反过来会在淡出的 600ms 里露出桌面（因为登录页此时还是 hidden）→ 闪现主界面。
      if (login) {
        login.classList.remove('hidden');
        login.classList.remove('fade');
        setTimeout(function () { q('#login-user').focus(); }, 60);
      }
      if (D.os && D.os.autoLogin) D.os.autoLogin();
      welcome.classList.add('fade');
      setTimeout(function () {
        welcome.classList.add('hidden');
        welcome.classList.remove('fade');
      }, 600);
    });
  }

  function loginFail(inputEl) {
    var err = q('#login-error');
    err.classList.remove('hidden');
    if (inputEl) {
      inputEl.classList.remove('shake');
      void inputEl.offsetWidth;
      inputEl.classList.add('shake');
      inputEl.value = '';
      setTimeout(function () { inputEl.focus(); }, 60);
    }
  }

  function initLogin() {
    var gate = q('#login-gate');
    if (!gate) return;
    var formUser = q('#login-step-user'), formPass = q('#login-step-pass'),
        formReg = q('#login-step-reg'), formReset = q('#login-step-reset');
    var inUser = q('#login-user'), inPass = q('#login-pass');
    var regUser = q('#reg-user'), regPass = q('#reg-pass'), regPass2 = q('#reg-pass2');
    var resetUser = q('#reset-user'), resetCode = q('#reset-code'),
        resetPass = q('#reset-pass'), resetPass2 = q('#reset-pass2');
    var userList = q('#login-user-list');
    var errEl = q('#login-error');
    var DEFAULT_ERR = '账号名或密码错误，请重新输入';
    var USER_RE = /^[A-Za-z0-9_.-]{2,24}$/;
    var pendingUser = '';

    // 登录框默认已显示（在开机动画之下），这里立即注入 logo 并聚焦，杜绝空窗。
    D.setHTML(q('#login-logo'), D.logo('#f5f5f7'));
    var params = new URLSearchParams(location.search);
    var already = false;
    try { already = !!D.store('loggedIn'); } catch (e) { already = false; }
    if (params.get('nologin') === '1' || already) {
      // 测试用途或已登录（含 Chromium 崩溃自愈重启）：直接进入桌面
      gate.classList.add('hidden');
      loginStep = 'done';
    } else {
      setTimeout(function () { inUser.focus(); }, 60);
    }

    function setErr(msg) { errEl.textContent = msg || DEFAULT_ERR; errEl.classList.remove('hidden'); }
    function clearErr() { errEl.classList.add('hidden'); errEl.textContent = DEFAULT_ERR; }
    /* Windows 11 风格的头部：头像 + 名称 + 副标题 */
    var avEl = q('#login-avatar'), titleEl = q('#login-title'), subEl = q('#login-subtitle');
    var PERSON_SVG = '<svg viewBox="0 0 48 48" width="84" height="84" aria-hidden="true"><circle cx="24" cy="17" r="9.5" fill="currentColor"/><path d="M8 41c1.6-9 8-13.4 16-13.4S38.4 32 40 41z" fill="currentColor"/></svg>';
    function setAvatarPerson() { if (avEl) avEl.innerHTML = PERSON_SVG; }
    function setAvatarInitial(name) {
      if (!avEl) return;
      var ch = (String(name || 'U').trim().charAt(0) || 'U').toUpperCase();
      avEl.innerHTML = '<span class="win-initial">' + D.esc(ch) + '</span>';
    }
    function setHead(title, sub) {
      if (titleEl) titleEl.textContent = title;
      if (subEl) subEl.textContent = sub;
    }
    function showStep(step) {
      [formUser, formPass, formReg, formReset].forEach(function (f) { if (f) f.classList.add('hidden'); });
      if (step === 'user' && formUser) { formUser.classList.remove('hidden'); loginStep = 'user'; setAvatarPerson(); setHead('dsh OS', '请输入账号名以继续'); inUser.focus(); }
      if (step === 'pass' && formPass) { formPass.classList.remove('hidden'); loginStep = 'pass'; setAvatarInitial(pendingUser); setHead(pendingUser || 'dsh OS', '请输入密码'); inPass.focus(); }
      if (step === 'reg' && formReg) { formReg.classList.remove('hidden'); loginStep = 'reg'; setAvatarPerson(); setHead('创建账号', '注册云端账号，资料将保存在服务器'); regUser.focus(); }
      if (step === 'reset' && formReset) { formReset.classList.remove('hidden'); loginStep = 'reset'; setAvatarPerson(); setHead('找回密码', '使用恢复码重置账号密码'); resetUser.focus(); }
      clearErr();
    }
    function setBusy(btn, busy, text) {
      if (!btn) return;
      btn.disabled = !!busy;
      /* Windows 箭头按钮只显示 → / 等待符号，其余按钮显示文字 */
      if (btn.classList.contains('win-arrow')) { btn.textContent = busy ? '…' : '→'; }
      else { btn.textContent = text; }
    }
    function offlineDemo(name, pass) {
      return String(name || '').toUpperCase() === LOGIN_USER && String(pass || '') === LOGIN_PASS;
    }
    function enterDesktop(uname, viaCloud) {
      clearErr();
      if (!viaCloud) {
        try { D.store('account', { username: uname || LOGIN_USER, offline: true }); } catch (e1) { }
      }
      try { D.store('loggedIn', true); D.store('welcomed', true); } catch (e2) { }
      gate.classList.add('fade');
      setTimeout(function () {
        gate.classList.add('hidden');
        gate.classList.remove('fade');
        loginStep = 'done';
        notify('登录成功', '欢迎回来，' + (uname || 'CIT'));
      }, 500);
      if (viaCloud && D.cloud) {
        D.cloud.syncAfterLogin().then(function (s) {
          if (!s) return;
          if (s.mode === 'pull') {
            var bits = [];
            if (s.stateApplied) bits.push('设置已恢复');
            if (s.wallpapersAdded) bits.push('恢复 ' + s.wallpapersAdded + ' 张壁纸');
            toast('云端同步', '已从云端恢复' + (bits.length ? '：' + bits.join('、') : ''), 'cloud');
          } else {
            var b2 = [];
            if (s.statePushed) b2.push('设置已上传');
            if (s.wallpapersUploaded) b2.push('上传 ' + s.wallpapersUploaded + ' 张壁纸');
            toast('云端同步', '已初始化云端数据' + (b2.length ? '：' + b2.join('、') : ''), 'cloud');
          }
        }).catch(function (err2) {
          toast('云端同步', '同步失败：' + (err2 && err2.message ? err2.message : err2), 'cloud');
        });
      }
    }

    formUser.addEventListener('submit', function (e) {
      e.preventDefault();
      var uname = (inUser.value || '').trim();
      if (!USER_RE.test(uname)) {
        setErr('账号名需为 2–24 位字母、数字、下划线、点或连字符');
        loginFail(inUser);
        return;
      }
      pendingUser = uname;
      clearErr();
      formUser.classList.add('hidden');
      formPass.classList.remove('hidden');
      loginStep = 'pass';
      setAvatarInitial(uname);
      setHead(uname, '请输入密码');
      setTimeout(function () { inPass.focus(); }, 60);
    });

    formPass.addEventListener('submit', function (e) {
      e.preventDefault();
      var uname = pendingUser, pass = (inPass.value || '').trim();
      var btn = formPass.querySelector('.login-btn');
      if (!pass) { setErr('请输入密码'); loginFail(inPass); return; }
      if (D.cloud && D.cloud.configured()) {
        setBusy(btn, true, '登录中…');
        D.cloud.login(uname, pass).then(function (res) {
          setBusy(btn, false, '进入系统');
          enterDesktop((res.user && res.user.username) || uname, true);
        }).catch(function (err) {
          setBusy(btn, false, '进入系统');
          if (err && err.network) {
            if (offlineDemo(uname, pass)) { enterDesktop(uname.toUpperCase(), false); return; }
            setErr('无法连接云端服务；离线模式仅支持内置账号 CIT-DSHOS / 674213');
            loginFail(inPass);
            return;
          }
          if (offlineDemo(uname, pass)) { enterDesktop(LOGIN_USER, false); return; }
          setErr(((err && err.message) || '账号或密码错误') + '，请重新输入');
          loginFail(inPass);
        });
      } else {
        if (offlineDemo(uname, pass)) {
          enterDesktop(LOGIN_USER, false);
        } else {
          setErr('当前离线（未配置云端后端），仅支持内置账号 CIT-DSHOS / 674213');
          loginFail(inPass);
        }
      }
    });

    if (formReg) {
      formReg.addEventListener('submit', function (e) {
        e.preventDefault();
        var uname = (regUser.value || '').trim(), p1 = regPass.value || '', p2 = regPass2.value || '';
        if (!D.cloud || !D.cloud.configured()) {
          setErr('未配置云端数据后端，暂时无法注册；可用内置账号离线进入');
          return;
        }
        if (!USER_RE.test(uname)) { setErr('账号名需为 2–24 位字母、数字、下划线、点或连字符'); loginFail(regUser); return; }
        if (p1.length < 6) { setErr('密码至少需要 6 位'); loginFail(regPass); return; }
        if (p1 !== p2) { setErr('两次输入的密码不一致'); loginFail(regPass2); return; }
        var btn = formReg.querySelector('.login-btn');
        setBusy(btn, true, '注册中…');
        D.cloud.register(uname, p1).then(function (res) {
          setBusy(btn, false, '注册并进入系统');
          enterDesktop((res.user && res.user.username) || uname, true);
        }).catch(function (err) {
          setBusy(btn, false, '注册并进入系统');
          setErr((err && err.message) || '注册失败，请稍后再试');
          loginFail(regPass2);
        });
      });
      q('#reg-back').addEventListener('click', function () {
        if (pendingUser) showStep('pass'); else showStep('user');
      });
    }

    q('#login-back').addEventListener('click', function () {
      pendingUser = '';
      inUser.value = '';
      showStep('user');
    });
    /* 右下角电源按钮（Windows 风格） */
    var gatePower = q('#gate-power');
    if (gatePower) gatePower.addEventListener('click', function (e) {
      e.stopPropagation();
      shutdown();
    });
    var regBtn = q('#login-register');
    if (regBtn) regBtn.addEventListener('click', function () {
      showStep('reg');
      regUser.value = pendingUser || '';
      regPass.value = ''; regPass2.value = '';
      regUser.focus();
    });

    // 输入时隐藏错误提示
    [inUser, inPass, regUser, regPass, regPass2, resetUser, resetCode, resetPass, resetPass2].forEach(function (el) {
      if (!el) return;
      el.addEventListener('input', function () { errEl.classList.add('hidden'); el.classList.remove('shake'); });
    });

    /* 多用户切换：内网列出云端已注册账号，点击即切到该账号密码步骤 */
    function loadUserList() {
      if (!userList || !D.cloud || !D.cloud.listUsers) return;
      D.cloud.listUsers().then(function (users) {
        if (!users || !users.length) return;
        userList.innerHTML = '';
        users.slice(0, 6).forEach(function (u) {
          var chip = document.createElement('button');
          chip.type = 'button';
          chip.className = 'win-user-chip';
          var b = document.createElement('b'); b.textContent = u.username;
          var s = document.createElement('span'); s.textContent = '切换';
          chip.appendChild(b); chip.appendChild(s);
          chip.addEventListener('click', function () {
            pendingUser = u.username;
            inUser.value = u.username;
            formUser.classList.add('hidden');
            formPass.classList.remove('hidden');
            loginStep = 'pass';
            setAvatarInitial(u.username);
            setHead(u.username, '请输入密码');
            clearErr();
            setTimeout(function () { inPass.focus(); }, 60);
          });
          userList.appendChild(chip);
        });
        userList.hidden = false;
      });
    }
    loadUserList();

    var forgotBtn = q('#login-forgot');
    if (forgotBtn) forgotBtn.addEventListener('click', function () {
      showStep('reset');
      resetUser.value = pendingUser || '';
      resetCode.value = ''; resetPass.value = ''; resetPass2.value = '';
      resetUser.focus();
    });
    var resetBack = q('#reset-back');
    if (resetBack) resetBack.addEventListener('click', function () { showStep('user'); });
    if (formReset) formReset.addEventListener('submit', function (e) {
      e.preventDefault();
      var u = (resetUser.value || '').trim(), c = (resetCode.value || '').trim();
      var p1 = resetPass.value || '', p2 = resetPass2.value || '';
      if (!USER_RE.test(u)) { setErr('账号名需为 2–24 位字母、数字、下划线、点或连字符'); loginFail(resetUser); return; }
      if (!c) { setErr('请输入恢复码（见宿主机 D 盘 recovery-codes.txt）'); loginFail(resetCode); return; }
      if (p1.length < 6) { setErr('新密码至少需要 6 位'); loginFail(resetPass); return; }
      if (p1 !== p2) { setErr('两次输入的新密码不一致'); loginFail(resetPass2); return; }
      var btn = formReset.querySelector('.login-btn');
      setBusy(btn, true, '重置中…');
      D.cloud.resetPassword(u, c, p1).then(function (res) {
        setBusy(btn, false, '重置密码');
        showStep('user');
        inUser.value = u;
        setErr('密码已重置，请用新密码登录（新恢复码：' + ((res && res.recoveryCode) || '') + '，已写入 D 盘）');
      }).catch(function (err) {
        setBusy(btn, false, '重置密码');
        setErr((err && err.message) || '重置失败，请检查恢复码');
        loginFail(resetCode);
      });
    });

    /* 受信任设备自动恢复登录：Live 系统重启后免输密码，失败则正常显示登录表单 */
    os.autoLogin = function () {
      if (!D.cloud || !D.cloud.tryAutoLogin) return Promise.resolve(null);
      return D.cloud.tryAutoLogin().then(function (user) {
        if (user && user.username) {
          enterDesktop(user.username, true);
          notify('自动登录', '已恢复账号 ' + user.username);
          return user;
        }
        return null;
      });
    };
  }

  /* ---------------- Boot / Lock / Power / Recovery ---------------- */
  function openRecovery() {
    if (D.recovery && D.recovery.show) D.recovery.show({ reason: 'manual' });
  }
  function logout() {
    hideDropdown(); hideSpotlight(); hideLaunchpad();
    q('#control').classList.add('hidden'); q('#notification').classList.add('hidden');
    q('#lockscreen').classList.add('hidden');
    try { D.store('loggedIn', false); D.store('account', null); } catch (e) { }
    if (D.cloud && D.cloud.logout) { try { D.cloud.logout(); } catch (e) { } }
    loginStep = 'user';
    var gate = q('#login-gate');
    if (!gate) { location.reload(); return; }
    var fu = q('#login-step-user'), fp = q('#login-step-pass');
    var iu = q('#login-user'), ip = q('#login-pass'), err = q('#login-error');
    if (fu) fu.classList.remove('hidden');
    if (fp) fp.classList.add('hidden');
    if (iu) iu.value = '';
    if (ip) ip.value = '';
    if (err) err.classList.add('hidden');
    gate.classList.remove('hidden', 'fade');
    setTimeout(function () { if (iu) iu.focus(); }, 80);
    toast('dsh OS', '已退出登录，请重新输入账号密码', 'user');
  }
  function boot() {
    var el = q('#boot');
    if (!el) return;
    D.setHTML(q('#boot-logo'), D.logo('#f5f5f7'));
    var params = new URLSearchParams(location.search);
    if (safeMode || !state.boot || params.get('noboot') === '1' || params.get('recovery') === '1') {
      el.classList.add('hidden');
      return;
    }
    setTimeout(function () { q('#boot-bar').style.width = '100%'; }, 60);
    var done = false;
    function finish() {
      if (done) return; done = true;
      el.classList.add('fade');
      setTimeout(function () { el.remove(); }, 750);
    }
    el.addEventListener('click', finish);
    setTimeout(finish, 2650);
  }
  function lockScreen() {
    hideDropdown(); hideSpotlight(); hideLaunchpad();
    q('#control').classList.add('hidden'); q('#notification').classList.add('hidden');
    D.setHTML(q('#lock-user'), '<div class="lock-avatar">dsh</div><div class="lock-name">dsh</div>');
    q('#lockscreen').classList.remove('hidden');
    tickClock();
  }
  function unlock() { q('#lockscreen').classList.add('hidden'); }
  function reboot() {
    hideDropdown();
    var el = q('#boot');
    if (!el) { location.reload(); return; }
    el.classList.remove('hidden', 'fade');
    q('#boot-bar').style.width = '0';
    setTimeout(function () { q('#boot-bar').style.width = '100%'; }, 60);
    setTimeout(function () { location.reload(); }, 2400);
  }
  function shutdown() {
    hideDropdown();
    var el = document.createElement('div');
    el.id = 'shutdown';
    el.style.cssText = 'position:fixed;inset:0;z-index:13000;background:#000;color:#888;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:14px;font-size:14px';
    D.setHTML(el, '<div style="width:54px;height:54px;opacity:.5">' + D.icon('power') + '</div><div>现在可以关闭这个标签页了</div><div style="font-size:11px;opacity:.6">点击任意位置重新开机</div>');
    document.body.appendChild(el);
    el.addEventListener('click', function () { el.remove(); });
  }

  /* ---------------- Global events ---------------- */
  function bindGlobal() {
    document.addEventListener('pointerdown', function (e) {
      if (!e.target.closest('#dropdown')) hideDropdown();
      if (!e.target.closest('#contextmenu')) hideContextMenu();
      if (!e.target.closest('#control') && !e.target.closest('#mb-control') && !e.target.closest('#mb-wifi') &&
        !e.target.closest('#mb-battery') && !e.target.closest('#mb-bluetooth')) q('#control').classList.add('hidden');
      if (!e.target.closest('#notification') && !e.target.closest('#mb-clock')) q('#notification').classList.add('hidden');
    });
    document.addEventListener('keydown', function (e) {
      var meta = e.ctrlKey || e.metaKey;
      if (meta && e.code === 'Space') { e.preventDefault(); showSpotlight(); return; }
      if (meta && (e.key === 'w' || e.key === 'W') && activeWin) { e.preventDefault(); closeWin(activeWin); return; }
      if (meta && (e.key === 'm' || e.key === 'M') && activeWin) { e.preventDefault(); minimizeWin(activeWin); return; }
      if (e.key === 'Escape') {
        hideSpotlight(); hideLaunchpad(); hideDropdown(); hideContextMenu();
        q('#control').classList.add('hidden'); q('#notification').classList.add('hidden');
        unlock();
      }
    });
    window.addEventListener('resize', function () {
      windows.forEach(function (w) {
        if (w.maximized) {
          var r = maxRect();
          w.el.style.left = r.l + 'px'; w.el.style.top = r.t + 'px';
          w.el.style.width = r.w + 'px'; w.el.style.height = r.h + 'px';
        }
      });
    });
    q('#lockscreen').addEventListener('click', unlock);
  }

  /* ---------------- Init ---------------- */
  function init() {
    var bootInfo = { safe: false, resetNotice: false };
    if (D.recovery && D.recovery.arm) {
      try { bootInfo = D.recovery.arm() || bootInfo; } catch (e) { console.warn('[dsh OS] recovery arm failed:', e); }
    }
    safeMode = !!bootInfo.safe;
    applySettings();
    renderWidgets();
    renderDesktopIcons();
    renderDock();
    renderNotifs();
    bindMenuBar();
    bindDock();
    bindDesktop();
    bindSpotlight();
    bindLaunchpad();
    bindControl();
    bindGlobal();
    initLogin();
    initWelcome();
    boot();
    /* 虚拟机内自动探测宿主机云端后端；连接成功后更新登录页提示 */
    if (D.cloud && D.cloud.pickServer) {
      D.cloud.pickServer().then(function (u) {
        var foot = q('.login-foot');
        if (u && foot) foot.textContent = 'DSH OS | 云端账号已连接，请用注册账号登录';
      });
    }
    /* 预取真实设备信息（Linux Live 桥接可用时），供「关于本机」与终端使用 */
    if (window.dshNative && window.dshNative.call) {
      window.dshNative.call('sysInfo').then(function (r) {
        if (r && r.ok) D.sysInfo = r;
      }).catch(function () { });
    }
    tickClock();
    setInterval(tickClock, 1000);

    /* URL params: ?open=finder,settings,terminal&noboot=1 */
    try {
      var params = new URLSearchParams(location.search);
      if (params.get('open')) {
        params.get('open').split(',').forEach(function (id, i) {
          setTimeout(function () { if (D.appById[id.trim()]) open(id.trim()); }, 420 + i * 200);
        });
      }
      if (params.get('theme') === 'dark') setTheme('dark');
      if (params.get('wp') && !safeMode) setWallpaper(+params.get('wp'));
    } catch (err) { }

    if (safeMode) {
      setTimeout(function () { toast('安全模式', '已停用启动动画、桌面小组件与自定义壁纸，本次会话结束后自动恢复', 'power'); }, 600);
    } else if (bootInfo.resetNotice) {
      setTimeout(function () { toast('系统恢复', '已恢复默认设置，壁纸图库仍然保留', 'gear'); }, 600);
    }
    if (D.recovery && D.recovery.markReady) {
      try { D.recovery.markReady(); } catch (e) { }
    }

    setTimeout(function () {
      notify('欢迎使用 dsh OS', '桌面已准备就绪 · Ctrl / ⌘ + 空格 打开聚焦搜索');
    }, 3200);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window.DSH);
