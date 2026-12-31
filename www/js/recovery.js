/* ============================================================
   dsh OS — 系统恢复与崩溃兜底
   - 崩溃后弹出恢复界面（正常启动 / 安全模式 / 重置设置 / 诊断）
   - 启动看门狗：前端脚本整体未启动时也能进入恢复界面
   - 全局未捕获错误记录，供恢复界面展示与复制
   ============================================================ */
window.DSH = window.DSH || {};
(function (D) {
  'use strict';

  var KEY_GUARD = 'dsh.bootguard';
  var KEY_LOG = 'dsh.crashlog';
  var KEY_NOTICE = 'dsh.recoveryNotice';
  var overlay = null;
  var shown = false;
  var current = { reason: '', detail: '' };
  var wired = false;
  var watchdogTimer = null;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function lsGet(k) {
    try { var s = localStorage.getItem(k); return s ? JSON.parse(s) : null; } catch (e) { return null; }
  }
  function lsSet(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { }
  }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) { } }
  function isLoggedIn() {
    try {
      var raw = localStorage.getItem('dsh.loggedIn');
      if (raw === null) return false;
      var v = JSON.parse(raw);
      return v === true || v === 1 || v === '1' || v === 'true';
    } catch (e) { return false; }
  }
  function fmtTime(ts) {
    try {
      var d = new Date(ts);
      function p(n) { return n < 10 ? '0' + n : '' + n; }
      return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
    } catch (e) { return String(ts || ''); }
  }

  /* ---------------- 错误日志 ---------------- */
  function loadLog() {
    var list = lsGet(KEY_LOG);
    return Array.isArray(list) ? list : [];
  }
  function logError(msg, src, stack) {
    var list = loadLog();
    list.unshift({
      t: Date.now(),
      msg: String(msg || '未知错误').slice(0, 500),
      src: String(src || '').slice(0, 200),
      stack: String(stack || '').slice(0, 1200)
    });
    if (list.length > 10) list.length = 10;
    lsSet(KEY_LOG, list);
  }
  function clearLog() { lsDel(KEY_LOG); }

  /* ---------------- 启动守卫（连续快速启动判定崩溃循环） ---------------- */
  function readGuard() {
    var g = lsGet(KEY_GUARD);
    return (g && typeof g === 'object') ? g : { streak: 0, last: 0, reason: '' };
  }
  function writeGuard(g) { lsSet(KEY_GUARD, g); }
  function noteBoot() {
    var g = readGuard();
    var now = Date.now();
    if (now - (g.last || 0) < 15000) g.streak = (g.streak || 0) + 1;
    else g.streak = 1;
    g.last = now;
    writeGuard(g);
    // 稳定运行 25 秒后清零，避免正常刷新被误判成崩溃循环
    setTimeout(function () {
      var cur = readGuard();
      if (cur.last === now && cur.streak > 0) { cur.streak = 0; writeGuard(cur); }
    }, 25000);
    return g;
  }
  function clearGuard() { lsDel(KEY_GUARD); }

  /* ---------------- 恢复界面 ---------------- */
  var REASONS = {
    crash: { title: '上一次会话意外退出', desc: '桌面进程没有正常关闭，系统已自动重启并进入恢复模式。' },
    loop: { title: '系统连续多次启动失败', desc: '检测到短时间内的连续异常启动，已暂停自动恢复以保护你的数据。' },
    error: { title: '系统遇到了一个严重错误', desc: '桌面脚本运行时发生未捕获的异常，恢复界面已接管当前会话。' },
    'boot-timeout': { title: '桌面未能正常启动', desc: '启动脚本在预期时间内没有完成加载，你可以重新加载或恢复默认设置。' },
    boot: { title: 'dsh OS 恢复模式', desc: '已从启动菜单进入恢复模式，可以在这里修复系统或安全启动。' },
    manual: { title: 'dsh OS 恢复', desc: '选择一个选项来修复或重新启动系统。' }
  };

  function diagnosticsHtml() {
    var log = loadLog();
    var env = 'UA: ' + navigator.userAgent + '\n屏幕: ' + screen.width + ' × ' + screen.height +
      '\n时间: ' + fmtTime(Date.now()) + '\n登录状态: ' + (isLoggedIn() ? '已登录' : '未登录') +
      '\n当前地址: ' + location.href;
    var lines = log.length ? log.map(function (x) {
      return '[' + fmtTime(x.t) + '] ' + x.msg + (x.src ? '  (' + x.src + ')' : '') + (x.stack ? '\n' + x.stack : '');
    }).join('\n\n') : '暂无错误记录';
    return '<details class="rec-details" id="rec-details"><summary>诊断信息</summary>' +
      '<pre class="rec-pre" id="rec-env">' + esc(env) + '</pre>' +
      '<pre class="rec-pre rec-pre-log" id="rec-log">' + esc(lines) + '</pre>' +
      '<div class="rec-diag-actions"><button type="button" class="rec-mini" id="rec-copy">复制诊断信息</button>' +
      '<button type="button" class="rec-mini" id="rec-clear">清空错误记录</button></div></details>';
  }

  function buildOverlay(reason, detail) {
    var info = REASONS[reason] || REASONS.manual;
    var el = document.createElement('div');
    el.id = 'recovery';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', 'dsh OS 恢复');
    var logo = (typeof D.logo === 'function') ? D.logo('#f5f5f7') : '<span class="rec-logo-text">dsh</span>';
    el.innerHTML =
      '<div class="rec-card">' +
        '<div class="rec-logo">' + logo + '</div>' +
        '<div class="rec-overline">dsh OS · 系统恢复</div>' +
        '<h1 class="rec-title">' + esc(info.title) + '</h1>' +
        '<p class="rec-desc">' + esc(info.desc) + '</p>' +
        (detail ? '<div class="rec-reason"><span>错误信息</span><code>' + esc(String(detail).slice(0, 600)) + '</code></div>' : '') +
        '<div class="rec-note">你的应用设置与壁纸图库仍保存在本机。' +
          '当前登录状态：<b>' + (isLoggedIn() ? '已登录，继续后将直接进入桌面' : '未登录，继续后将返回登录页') + '</b></div>' +
        '<div class="rec-actions">' +
          '<button type="button" class="rec-btn primary" id="rec-normal">正常启动</button>' +
          '<button type="button" class="rec-btn" id="rec-safe">安全模式启动</button>' +
          '<button type="button" class="rec-btn" id="rec-reset">恢复默认设置</button>' +
          '<button type="button" class="rec-btn" id="rec-restart">重新启动</button>' +
        '</div>' +
        diagnosticsHtml() +
        '<div class="rec-foot">DSH OS · 恢复模式 · 安全模式将停用启动动画、桌面小组件与自定义壁纸</div>' +
      '</div>';
    return el;
  }

  function show(opts) {
    opts = opts || {};
    var reason = opts.reason || 'manual';
    var detail = opts.detail || '';
    current.reason = reason; current.detail = detail;
    if (reason !== 'manual') logError(opts.detail || (REASONS[reason] ? REASONS[reason].title : reason), 'recovery:' + reason);
    if (shown && overlay) {
      // 已显示：只刷新错误信息
      var box = overlay.querySelector('.rec-reason');
      if (detail && box) box.querySelector('code').textContent = String(detail).slice(0, 600);
      return;
    }
    shown = true;
    var bootEl = document.getElementById('boot');
    if (bootEl) bootEl.classList.add('hidden');
    var existing = document.getElementById('recovery');
    if (existing) existing.remove();
    overlay = buildOverlay(reason, detail);
    document.body.appendChild(overlay);
    requestAnimationFrame(function () { overlay.classList.add('in'); });

    function cleanUrl() {
      try {
        var u = new URL(location.href);
        u.searchParams.delete('recovery'); u.searchParams.delete('reason');
        return u.pathname + (u.searchParams.toString() ? '?' + u.searchParams.toString() : '') + u.hash;
      } catch (e) { return location.pathname; }
    }
    function normalReload() {
      clearGuard();
      try { location.replace(cleanUrl()); } catch (e) { location.reload(); }
    }
    function safeReload() {
      clearGuard();
      try { sessionStorage.setItem('dsh.safe', '1'); } catch (e) { }
      try { location.replace(cleanUrl()); } catch (e) { location.reload(); }
    }
    function resetSettings() {
      try {
        localStorage.removeItem('dsh.state');
        localStorage.removeItem('dsh.deskpos');
        localStorage.removeItem('dsh.bootguard');
        localStorage.removeItem('dsh.crashlog');
        sessionStorage.setItem('dsh.resetNotice', '1');
      } catch (e) { }
      try { location.replace(cleanUrl()); } catch (e) { location.reload(); }
    }
    var b;
    b = overlay.querySelector('#rec-normal'); if (b) b.addEventListener('click', normalReload);
    b = overlay.querySelector('#rec-safe'); if (b) b.addEventListener('click', safeReload);
    b = overlay.querySelector('#rec-reset'); if (b) b.addEventListener('click', resetSettings);
    b = overlay.querySelector('#rec-restart'); if (b) b.addEventListener('click', function () { clearGuard(); location.reload(); });
    b = overlay.querySelector('#rec-copy'); if (b) b.addEventListener('click', function () {
      var env = overlay.querySelector('#rec-env').textContent + '\n\n' + overlay.querySelector('#rec-log').textContent;
      var ok = false;
      try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(env); ok = true; } } catch (e) { }
      if (!ok) {
        try {
          var ta = document.createElement('textarea');
          ta.value = env; ta.style.cssText = 'position:fixed;left:-9999px';
          document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); ok = true;
        } catch (e) { }
      }
      b.textContent = ok ? '已复制' : '复制失败';
      setTimeout(function () { b.textContent = '复制诊断信息'; }, 1800);
    });
    b = overlay.querySelector('#rec-clear'); if (b) b.addEventListener('click', function () {
      clearLog();
      var lg = overlay.querySelector('#rec-log'); if (lg) lg.textContent = '暂无错误记录';
    });
  }

  function hide() {
    if (overlay) { overlay.remove(); overlay = null; }
    shown = false;
  }

  /* ---------------- 全局错误捕获 ---------------- */
  function onError(e) {
    try {
      if (!e) return;
      if (e.target && e.target !== window) return; // 资源加载错误不弹恢复
      var msg = e.message || e.error && e.error.message || '脚本错误';
      var src = (e.filename || '') + (e.lineno ? ':' + e.lineno : '');
      if (src.indexOf('recovery.js') >= 0) return; // 恢复模块自身不触发
      var isScript = !e.filename || /\/js\/|\.js(\?|$)/.test(e.filename || '');
      if (!isScript) return;
      logError(msg, src, e.error && e.error.stack);
      if (!shown) setTimeout(function () { if (!shown) show({ reason: 'error', detail: msg + (src ? ' @ ' + src : '') }); }, 80);
    } catch (err) { }
  }
  function onRejection(e) {
    try {
      var r = e && e.reason;
      var msg = (r && (r.message || r)) ? String(r.message || r) : '未处理的 Promise 异常';
      var stack = r && r.stack ? String(r.stack) : '';
      logError(msg, 'unhandledrejection', stack);
      // Promise 异常数量少且不一定致命，只记录；由真实崩溃或多次错误触发界面
    } catch (err) { }
  }

  function arm() {
    // 清空上一次启动残留的恢复参数（隐藏后再清，避免刷新重复弹出）
    if (wired) return;
    wired = true;
    window.addEventListener('error', onError, true);
    window.addEventListener('unhandledrejection', onRejection);

    // 启动看门狗：18 秒内桌面脚本仍未就绪则弹出恢复界面
    try {
      watchdogTimer = setTimeout(function () {
        if (!window.__dshReady && !shown) {
          show({
            reason: 'boot-timeout',
            detail: 'apps.js / os.js 在 18 秒内未完成初始化（可能脚本加载失败或运行环境异常）'
          });
        }
      }, 18000);
    } catch (e) { }

    // 启动守卫与 URL 恢复参数
    var p = {};
    try {
      var sp = new URLSearchParams(location.search);
      p.recovery = sp.get('recovery');
      p.reason = sp.get('reason');
    } catch (e) { }
    var g = noteBoot();
    var reason = '';
    if (p.recovery === '1') reason = p.reason || 'crash';
    else if (g.streak >= 3) reason = 'loop';
    var safe = false;
    try { safe = sessionStorage.getItem('dsh.safe') === '1'; } catch (e) { }
    if (safe) { try { sessionStorage.removeItem('dsh.safe'); } catch (e) { } }

    var resetNotice = false;
    try {
      if (sessionStorage.getItem('dsh.resetNotice') === '1') { sessionStorage.removeItem('dsh.resetNotice'); resetNotice = true; }
    } catch (e) { }

    if (reason) {
      var detail = '';
      if (reason === 'loop') detail = '15 秒内连续启动 ' + g.streak + ' 次仍未稳定运行';
      setTimeout(function () { show({ reason: reason, detail: detail }); }, 60);
    }
    return { safe: safe, resetNotice: resetNotice, streak: g.streak };
  }

  function markReady() {
    window.__dshReady = true;
    if (watchdogTimer) { clearTimeout(watchdogTimer); watchdogTimer = null; }
  }

  D.recovery = {
    show: show,
    hide: hide,
    arm: arm,
    markReady: markReady,
    logError: logError,
    clearLog: clearLog,
    clearGuard: clearGuard,
    isLoggedIn: isLoggedIn,
    loadLog: loadLog,
    isShown: function () { return shown; }
  };
})(window.DSH);
