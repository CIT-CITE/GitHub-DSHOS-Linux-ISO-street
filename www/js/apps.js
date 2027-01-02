/* ============================================================
   dsh OS — Built-in applications
   ============================================================ */
window.DSH = window.DSH || {};
(function (D) {
  'use strict';

  function q(s, r) { return (r || document).querySelector(s); }
  function qa(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function store(k, v) {
    try {
      if (v === undefined) { var s = localStorage.getItem('dsh.' + k); return s ? JSON.parse(s) : null; }
      localStorage.setItem('dsh.' + k, JSON.stringify(v));
      return v;
    } catch (e) { return null; }
  }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function nowTime() { var d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }

  /* Safe arithmetic evaluator — no eval / Function (works under extension CSP) */
  function calcExpr(str) {
    var clean = String(str || '').replace(/\s+/g, '');
    if (!clean || !/^[\d+\-*/().]+$/.test(clean)) return null;
    var t = clean.match(/\d+(?:\.\d+)?|[+\-*/()]/g);
    if (!t || t.join('') !== clean) return null;
    var i = 0;
    function factor() {
      if (t[i] === '+') { i++; return factor(); }
      if (t[i] === '-') { i++; var v = factor(); return v === null ? null : -v; }
      if (t[i] === '(') { i++; var v = expr(); if (v === null || t[i] !== ')') return null; i++; return v; }
      if (t[i] === undefined || !/^\d/.test(t[i])) return null;
      return parseFloat(t[i++]);
    }
    function term() {
      var v = factor(); if (v === null) return null;
      while (t[i] === '*' || t[i] === '/') {
        var op = t[i++], r = factor(); if (r === null) return null;
        if (op === '/' && r === 0) return null;
        v = op === '*' ? v * r : v / r;
      }
      return v;
    }
    function expr() {
      var v = term(); if (v === null) return null;
      while (t[i] === '+' || t[i] === '-') {
        var op = t[i++], r = term(); if (r === null) return null;
        v = op === '+' ? v + r : v - r;
      }
      return v;
    }
    var result = expr();
    if (i !== t.length || result === null || !isFinite(result)) return null;
    return Math.round(result * 1e10) / 1e10;
  }

  /* ==========================================================
     Photo library — 12 built-in gradient photos, shared by
     Finder gallery, Photos app and the wallpaper picker.
     ========================================================== */
  var GRADS = [
    'linear-gradient(135deg,#ff9a9e,#fecfef)', 'linear-gradient(135deg,#a18cd1,#fbc2eb)',
    'linear-gradient(135deg,#84fab0,#8fd3f4)', 'linear-gradient(135deg,#fccb90,#d57eeb)',
    'linear-gradient(135deg,#e0c3fc,#8ec5fc)', 'linear-gradient(135deg,#f6d365,#fda085)',
    'linear-gradient(135deg,#5ee7df,#b490ca)', 'linear-gradient(135deg,#c1dfc4,#deecdd)',
    'linear-gradient(135deg,#ffecd2,#fcb69f)', 'linear-gradient(135deg,#30cfd0,#330867)',
    'linear-gradient(135deg,#a8edea,#fed6e3)', 'linear-gradient(135deg,#ff6e7f,#bfe9ff)'
  ];
  var PHOTO_NAMES = [
    '樱花', '薰衣草', '薄荷海', '黄昏', '云端', '日落',
    '极光', '晨雾', '沙丘', '深海', '春晓', '晚霞'
  ];

  /* ==========================================================
     Finder
     ========================================================== */
  var FILES = {
    home: [
      { n: '应用程序', t: 'folder', to: 'apps' },
      { n: '文稿', t: 'folder', to: 'docs' },
      { n: '图片', t: 'folder', to: 'pics' },
      { n: '下载', t: 'folder', to: 'down' },
      { n: '音乐', t: 'folder', to: 'music' },
      { n: '关于 dsh OS.txt', t: 'file', c: 'dsh OS 1.0.8\n\n一个运行在浏览器里的 macOS 风格桌面系统。\n由 HTML + CSS + JavaScript 手工打造，零外部依赖，可离线运行。\n\n祝你玩得开心。' },
      { n: '使用指南.md', t: 'file', c: '# dsh OS 使用指南\n\n- 点击 Dock 图标打开应用\n- 拖动窗口标题栏移动窗口，拖动右下角调整大小\n- 红 / 黄 / 绿按钮分别用于关闭 / 最小化 / 最大化\n- ⌘(Ctrl) + 空格 打开聚焦搜索\n- 点击菜单栏右侧图标打开控制中心与通知中心\n- 在「系统设置」里可切换深浅色与壁纸\n- 终端里输入 help 查看可用命令' },
      { n: '壁纸.png', t: 'image' }
    ],
    apps: [
      { n: 'Safari 浏览器', t: 'app', app: 'safari' }, { n: '备忘录', t: 'app', app: 'notes' },
      { n: '终端', t: 'app', app: 'terminal' }, { n: '计算器', t: 'app', app: 'calculator' },
      { n: '系统设置', t: 'app', app: 'settings' }, { n: '照片', t: 'app', app: 'photos' },
      { n: '音乐', t: 'app', app: 'music' }, { n: '日历', t: 'app', app: 'calendar' },
      { n: '文本编辑', t: 'app', app: 'textedit' }, { n: '关于本机', t: 'app', app: 'about' }
    ],
    docs: [
      { n: '项目计划.txt', t: 'file', c: '2026 项目计划\n\nQ1  设计 dsh OS 界面\nQ2  完成内置应用\nQ3  打包发布\nQ4  一起看极光' },
      { n: '灵感收集.txt', t: 'file', c: '· 毛玻璃\n· 流畅动效\n· 深浅色\n· 让桌面有呼吸感' },
      { n: '备忘录.txt', t: 'file', c: '记得给 Finder 加上返回按钮。' }
    ],
    pics: [
      { n: '日落.png', t: 'image' }, { n: '海浪.png', t: 'image' },
      { n: '山峦.png', t: 'image' }, { n: '极光.png', t: 'image' }, { n: '城市.png', t: 'image' }
    ],
    down: [{ n: 'dsh OS 源码说明.txt', t: 'file', c: '全部代码均为静态文件：\nindex.html / css/style.css / js/*.js\n可直接用浏览器打开，也可作为 Firefox 扩展加载。' }],
    music: [{ n: '播放列表.txt', t: 'file', c: '午夜漫游 / 橙光 / 云端 / 玻璃海 / 像素雨 / 晚风' }]
  };
  var PATH_NAME = { home: '个人', apps: '应用程序', docs: '文稿', pics: '图片', down: '下载', music: '音乐', gallery: '图库', wallpaper: '更换壁纸' };

  function finderGallery() {
    return '<div class="fg-wrap">' + GRADS.map(function (g, i) {
      return '<div class="fg-photo" data-gi="' + i + '" title="' + PHOTO_NAMES[i] + '"><i style="background:' + g + '"></i><span>' + PHOTO_NAMES[i] + '</span></div>';
    }).join('') + '</div>';
  }
  function finderWallpaper() {
    var s = D.os.state;
    var user = (D.wallpapers ? D.wallpapers.list() : []);
    return '<div class="fg-note">' + D.icon('wallpaper') + ' 点击任意照片，直接设为桌面壁纸</div>' +
      '<div class="fg-wrap">' + GRADS.map(function (g, i) {
        var on = s.customWallpaper === g;
        return '<div class="fg-photo' + (on ? ' on' : '') + '" data-wpi="' + i + '" title="' + PHOTO_NAMES[i] + '">' +
          '<i style="background:' + g + '"></i><span>' + PHOTO_NAMES[i] + '</span><b class="fg-check">' + D.icon('check') + '</b></div>';
      }).join('') + '</div>' +
      '<div class="fg-note" style="margin-top:20px">' + D.icon('image') + ' 我的图片 · 在「系统设置 → 墙纸」添加本机图片</div>' +
      (user.length ? '<div class="fg-wrap">' + user.map(function (r) {
        var on2 = s.customWallpaperId === r.id;
        return '<div class="fg-photo' + (on2 ? ' on' : '') + '" data-userwp="' + esc(r.id) + '" title="' + esc(r.name) + '">' +
          '<i style="background-size:cover;background-position:center;background-image:url(' + esc(r.data) + ')"></i><span>' + esc(r.name) + '</span><b class="fg-check">' + D.icon('check') + '</b></div>';
      }).join('') + '</div>' : '<div class="fg-empty">还没有添加自己的图片</div>');
  }

  function finderGrid(key, filter) {
    var list = FILES[key] || FILES.home;
    if (filter) list = list.filter(function (f) { return f.n.toLowerCase().indexOf(filter.toLowerCase()) >= 0; });
    if (!list.length) return '<div class="empty-state" style="grid-column:1/-1">' + D.icon('search') + '<span>没有找到项目</span></div>';
    return list.map(function (f, i) {
      var ic = f.t === 'folder' ? 'folder' : f.t === 'image' ? 'image' : f.t === 'app' ? 'app' : 'file';
      var icon = f.t === 'app' ? D.appIcon(f.app === 'about' ? 'about' : f.app) : D.fileIcon(ic);
      return '<div class="file-item" data-i="' + i + '" data-key="' + key + '">' +
        '<div class="fi">' + icon + '</div><div class="fn">' + esc(f.n) + '</div></div>';
    }).join('');
  }

  var finder = {
    id: 'finder', name: '访达', en: 'Finder', icon: 'finder', cat: '实用工具', w: 740, h: 460, dock: true,
    render: function () {
      return '<div class="finder">' +
        '<div class="side">' +
        '<div class="side-group">个人收藏</div>' +
        '<div class="side-row active" data-go="home">' + D.icon('home') + '个人</div>' +
        '<div class="side-row" data-go="apps">' + D.icon('grid') + '应用程序</div>' +
        '<div class="side-row" data-go="docs">' + D.icon('doc') + '文稿</div>' +
        '<div class="side-row" data-go="pics">' + D.icon('image') + '图片</div>' +
        '<div class="side-row" data-go="gallery">' + D.icon('grid') + '图库</div>' +
        '<div class="side-row" data-go="wallpaper">' + D.icon('wallpaper') + '更换壁纸</div>' +
        '<div class="side-row" data-go="down">' + D.icon('download') + '下载</div>' +
        '<div class="side-row" data-go="music">' + D.icon('music') + '音乐</div>' +
        '<div class="side-group">位置</div>' +
        '<div class="side-row" data-go="home">' + D.icon('drive') + 'Macintosh HD</div>' +
        '<div class="side-row" data-go="home">' + D.icon('network') + '网络</div>' +
        '<div class="side-group">标签</div>' +
        '<div class="side-row"><span style="width:9px;height:9px;border-radius:50%;background:#ff3b30"></span>重要</div>' +
        '<div class="side-row"><span style="width:9px;height:9px;border-radius:50%;background:#0a84ff"></span>工作</div>' +
        '</div>' +
        '<div class="finder-main">' +
        '<div class="finder-bar">' +
        '<button class="fb-btn" data-act="back">' + D.icon('chevronL') + '</button>' +
        '<button class="fb-btn" data-act="fwd">' + D.icon('chevronR') + '</button>' +
        '<div class="fb-path">个人</div>' +
        '<input class="fb-search" placeholder="搜索" autocomplete="off">' +
        '</div>' +
        '<div class="finder-grid">' + finderGrid('home') + '</div>' +
        '<div class="finder-status">8 个项目 · 可用空间 128 GB</div>' +
        '</div></div>';
    },
    init: function (win) {
      var body = win.body, key = 'home', hist = ['home'], hi = 0, filter = '';
      function go(k) {
        if (k !== key) { hist = hist.slice(0, hi + 1); hist.push(k); hi = hist.length - 1; }
        key = k; filter = '';
        var s = q('.fb-search', body); if (s) s.value = '';
        q('.fb-path', body).textContent = PATH_NAME[k] || '个人';
        var grid = q('.finder-grid', body), stat = q('.finder-status', body);
        if (k === 'gallery') { D.setHTML(grid, finderGallery()); stat.textContent = '图库 · 12 张照片'; }
        else if (k === 'wallpaper') { D.setHTML(grid, finderWallpaper()); stat.textContent = '点击照片，直接设为桌面壁纸'; }
        else {
          D.setHTML(grid, finderGrid(k));
          stat.textContent = (FILES[k] || []).length + ' 个项目 · 可用空间 128 GB';
        }
        qa('.side-row[data-go]', body).forEach(function (r) { r.classList.toggle('active', r.dataset.go === k); });
      }
      body.addEventListener('click', function (e) {
        var row = e.target.closest('.side-row[data-go]');
        if (row) { go(row.dataset.go); return; }
        var wpi = e.target.closest('.fg-photo[data-wpi]');
        if (wpi) {
          var wi = +wpi.dataset.wpi;
          D.os.setCustomWallpaper(GRADS[wi]);
          qa('.fg-photo', body).forEach(function (x) { x.classList.toggle('on', x === wpi); });
          D.os.toast('墙纸', '已把「' + PHOTO_NAMES[wi] + '」设为桌面背景', 'image');
          return;
        }
        var uwp = e.target.closest('.fg-photo[data-userwp]');
        if (uwp) {
          if (D.os.setWallpaperImage(uwp.dataset.userwp)) {
            qa('.fg-photo', body).forEach(function (x) { x.classList.toggle('on', x === uwp); });
          }
          return;
        }
        var btn = e.target.closest('[data-act]');
        if (btn) {
          if (btn.dataset.act === 'back' && hi > 0) { hi--; key = hist[hi]; go(key); }
          if (btn.dataset.act === 'fwd' && hi < hist.length - 1) { hi++; key = hist[hi]; go(key); }
          return;
        }
        var item = e.target.closest('.file-item');
        qa('.file-item', body).forEach(function (x) { x.classList.remove('selected'); });
        if (item) item.classList.add('selected');
      });
      body.addEventListener('dblclick', function (e) {
        var gp = e.target.closest('.fg-photo[data-gi]');
        if (gp) { D.os.open('photos'); return; }
        var item = e.target.closest('.file-item'); if (!item) return;
        var list = (FILES[item.dataset.key] || []).filter(function (f) {
          return !filter || f.n.toLowerCase().indexOf(filter.toLowerCase()) >= 0;
        });
        var f = list[+item.dataset.i]; if (!f) return;
        if (f.t === 'folder') go(f.to);
        else if (f.t === 'app') D.os.open(f.app);
        else if (f.t === 'image') D.os.open('photos');
        else if (f.t === 'file') D.os.open('textedit', { title: f.n, content: f.c, fileMode: true });
      });
      var search = q('.fb-search', body);
      search.addEventListener('input', function () {
        if (key === 'gallery' || key === 'wallpaper') return;
        filter = search.value.trim();
        var list = (FILES[key] || []).filter(function (f) { return f.n.toLowerCase().indexOf(filter.toLowerCase()) >= 0; });
        D.setHTML(q('.finder-grid', body), finderGrid(key, filter));
        q('.finder-status', body).textContent = list.length + ' 个项目';
      });
    }
  };

  /* ==========================================================
     Safari
     ========================================================== */
  function docPage(title, bodyHtml) {
    return '<div class="doc-page"><h1>' + esc(title) + '</h1>' +
      '<p style="color:var(--text-3);font-size:12px;margin-top:0">dsh://' + esc(title) + ' · 本地页面</p>' + bodyHtml + '</div>';
  }
  var SAFARI_PAGES = {
    start: function () {
      var cards = [
        { t: '使用指南', s: '快速上手 dsh OS', i: 'note', p: 'guide' },
        { t: '关于本机', s: '版本与硬件信息', i: 'about', p: 'about' },
        { t: '系统状态', s: '运行环境一览', i: 'display', p: 'status' },
        { t: '聚焦搜索', s: '⌘ + 空格', i: 'search', p: 'spotlight' },
        { t: '系统设置', s: '外观与壁纸', i: 'settings', p: 'settings' },
        { t: '终端', s: '输入 help', i: 'terminal', p: 'terminal' }
      ];
      return '<div class="sp-hello"><h1>你好，欢迎来到 dsh OS</h1><p>一个住在浏览器里的桌面世界</p></div>' +
        '<div class="sp-search" data-spfocus role="button" tabindex="0">' + D.icon('search') + '<span>搜索网页或输入网址，支持中文关键词，回车打开</span></div>' +
        '<div class="sp-quick"><b>真实上网 · 点一下试试</b><div class="sp-quick-row">' +
        [{ n: '百度', u: 'https://www.baidu.com' }, { n: '哔哩哔哩', u: 'https://www.bilibili.com' }, { n: '知乎', u: 'https://www.zhihu.com' }, { n: '淘宝', u: 'https://www.taobao.com' }, { n: '凤凰网', u: 'https://www.ifeng.com' }].map(function (s) {
          return '<span class="sp-quick-item" data-web="' + s.u + '">' + s.n + '</span>';
        }).join('') + '</div></div>' +
        '<div class="sp-cards">' + cards.map(function (c) {
          return '<div class="sp-card" data-page="' + c.p + '"><div class="sc-ic">' +
            (c.i === 'about' || c.i === 'settings' || c.i === 'terminal' ? D.appIcon(c.i) : '<span style="color:var(--accent)">' + D.icon(c.i) + '</span>') +
            '</div><b>' + c.t + '</b><small>' + c.s + '</small></div>';
        }).join('') + '</div>';
    },
    guide: function () {
      return docPage('使用指南',
        '<h2>开始使用</h2><p>点击底部 <b>Dock</b> 上的图标即可打开应用；窗口可以拖动标题栏移动，拖动右下角调整大小。红、黄、绿三个按钮分别是关闭、最小化、最大化。</p>' +
        '<h2>快捷键</h2><p><span class="kbd">Ctrl / ⌘ + 空格</span> 打开聚焦搜索　<span class="kbd">Ctrl / ⌘ + W</span> 关闭窗口　<span class="kbd">Ctrl / ⌘ + M</span> 最小化　<span class="kbd">Esc</span> 关闭面板</p>' +
        '<h2>个性化</h2><p>在「系统设置 → 墙纸」中可以切换默认壁纸、内置照片，或点「添加图片」从本机上传自己的 JPG / PNG / WebP 图片（自动压缩并离线保存在本机）。深色模式、Dock 大小也在系统设置中调整。</p>' +
        '<h2>上网</h2><p>打开「Safari 浏览器」，首页点一下<b>真实上网</b>里的网站即可在窗口内打开真实网页；也可以在顶部地址栏输入网址（如 <code>www.baidu.com</code>），按回车或点工具栏的 <code>›</code> 按钮打开；输入中文关键词会打开原生搜索结果页（由 Bing 提供），点击结果可在窗口内继续浏览。若个别网站拒绝内嵌显示，点工具栏的 🌐 按钮在新标签页打开。</p>' +
        '<h2>系统恢复</h2><p>桌面意外崩溃时会自动弹出恢复界面，可正常启动、进入安全模式、恢复默认设置或复制诊断信息。也可以在菜单栏 dsh OS 菜单里打开「系统恢复…」。</p>' +
        '<h2>终端</h2><p>打开「终端」输入 <code>help</code> 查看所有命令，试试 <code>neofetch</code>、<code>theme dark</code>、<code>open music</code>。</p>');
    },
    about: function () {
      return docPage('关于 dsh OS',
        '<h2>dsh OS 1.0.8</h2><p>一套用原生 HTML、CSS 与 JavaScript 编写的网页桌面环境，界面致敬 macOS。没有框架、没有构建步骤、没有外部资源，双击 <code>index.html</code> 即可运行。</p>' +
        '<h2>可以做什么</h2><ul><li>多窗口管理：拖拽、缩放、最小化、层级</li><li>12 个内置应用与 Launchpad 启动台</li><li>聚焦搜索、通知中心、控制中心、桌面小组件</li><li>浅色 / 深色主题与 4 套壁纸</li><li>作为 Firefox 扩展安装后接管新标签页</li></ul>');
    },
    status: function () {
      var d = new Date();
      return docPage('系统状态',
        '<h2>运行环境</h2><div class="about-specs">' +
        '<div class="spec-row"><span>浏览器</span><b>' + esc(navigator.userAgent.split(') ')[0].slice(0, 60)) + '</b></div>' +
        '<div class="spec-row"><span>语言</span><b>' + esc(navigator.language) + '</b></div>' +
        '<div class="spec-row"><span>屏幕</span><b>' + screen.width + ' × ' + screen.height + '</b></div>' +
        '<div class="spec-row"><span>本地时间</span><b>' + d.toLocaleString('zh-CN') + '</b></div>' +
        '<div class="spec-row"><span>主题</span><b id="st-theme"></b></div>' +
        '<div class="spec-row"><span>已打开窗口</span><b id="st-wins"></b></div></div>' +
        '<p>状态会在每次打开页面时刷新。</p>');
    },
    spotlight: function () {
      return docPage('聚焦搜索', '<h2>一切，随手可得</h2><p>按下 <span class="kbd">Ctrl / ⌘ + 空格</span>，输入应用名称，用方向键选择后回车打开。也可以点击菜单栏的放大镜图标。</p>');
    }
  };

  var safari = {
    id: 'safari', name: 'Safari 浏览器', en: 'Safari', icon: 'safari', cat: '网络', w: 800, h: 520, dock: true,
    render: function () {
      return '<div class="safari"><div class="safari-bar">' +
        '<button class="fb-btn" data-nav="back">' + D.icon('chevronL') + '</button>' +
        '<button class="fb-btn" data-nav="fwd">' + D.icon('chevronR') + '</button>' +
        '<div class="safari-url" contenteditable="true" spellcheck="false" data-url>' + D.icon('lock') + '<span>dsh://start</span></div>' +
        '<button class="fb-btn" data-nav="go" title="打开输入的网址">' + D.icon('chevronR') + '</button>' +
        '<button class="fb-btn" data-nav="ext" data-extbtn style="display:none" title="在新标签页打开当前网页">' + D.icon('globe') + '</button>' +
        '<button class="fb-btn" data-nav="refresh">' + D.icon('refresh') + '</button>' +
        '</div><div class="safari-page">' + SAFARI_PAGES.start() + '</div></div>';
    },
    init: function (win) {
      var body = win.body, page = 'start', webUrl = null;
      // 在线版同源代理：把第三方页面经 /proxy 加载并注入链接改写脚本，
      // 使站内链接在当前 iframe 内导航、不再弹出新标签页。扩展/file 环境无代理则回退直连。
      var proxyReady = false;
      function b64url(s) {
        try { return btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
        catch (err) { return ''; }
      }
      // 用 path 编码（/p/<base64url>）而非查询参数，避免 ?url= 污染目标站 SPA 路由
      function toProxy(u) {
        return location.origin + '/p/' + b64url(u);
      }
      try {
        fetch(toProxy('https://www.baidu.com'), { method: 'GET' })
          .then(function (r) { proxyReady = r.ok; })
          .catch(function () { proxyReady = false; });
      } catch (err) { proxyReady = false; }
      // 从代理 URL（新 /p/ 或旧 /proxy?url=）中解出真实目标地址
      function unwrapProxy(href) {
        try {
          var m = /\/p\/([A-Za-z0-9_-]+)/.exec(href);
          if (m) return decodeURIComponent(escape(atob(m[1].replace(/-/g, '+').replace(/_/g, '/'))));
          var m2 = /[?&]url=([^&]+)/.exec(href);
          return m2 ? decodeURIComponent(m2[1]) : href;
        } catch (err) { return href; }
      }
      // 动态应用页（视频播放/商品详情/SPA 路由）：服务端无浏览器指纹会触发反爬（412/空白），
      // 必须跨域直连 iframe（由浏览器带真实指纹请求），页面才能完整显示。
      // 静态内容页（门户/新闻/搜索）走同源轻量代理，站内链接可在窗口内导航。
      var DIRECT_RE = /bilibili\.com\/(video|bangumi\/play|live)\/|item\.taobao\.com|detail\.tmall\.com|item\.jd\.com|v\.qq\.com|iqiyi\.com\/v_|youku\.com\/v_show|movie\.douban\.com\/subject/;
      function needDirect(u) {
        try { var a = new URL(u); return DIRECT_RE.test(a.hostname.toLowerCase() + a.pathname); }
        catch (err) { return DIRECT_RE.test(u); }
      }
      // 需要真正新标签页的极少数场景（登录墙）：直连也是空白，才降级到新标签页。
      var NEW_TAB_RE = /login\.taobao\.com|login\.jd\.com|passport\./;
      function needNewTabOnly(u) {
        try { return NEW_TAB_RE.test(new URL(u).hostname.toLowerCase()); }
        catch (err) { return false; }
      }
      // 统一历史栈：{kind:'page',p} 内部页 / {kind:'web',url,embed} 外部网页 / {kind:'search',q} 搜索结果页
      var hist = [{ kind: 'page', p: 'start' }], hi = 0;
      var searchCache = {};
      function cur() { return hist[hi]; }
      function updateNav() {
        var back = q('[data-nav="back"]', body), fwd = q('[data-nav="fwd"]', body);
        if (back) back.disabled = hi <= 0;
        if (fwd) fwd.disabled = hi >= hist.length - 1;
      }
      function push(entry) {
        hist = hist.slice(0, hi + 1);
        hist.push(entry);
        hi = hist.length - 1;
        updateNav();
      }
      function clearWeb() {
        webUrl = null;
        var eb = q('[data-extbtn]', body);
        if (eb) eb.style.display = 'none';
      }
      // 纯渲染：内部页
      function renderPage(p) {
        clearWeb();
        page = p;
        D.setHTML(q('.safari-page', body), SAFARI_PAGES[p]());
        setUrlDisplay('dsh://' + p);
        q('.safari-page', body).scrollTop = 0;
        if (p === 'status') {
          var t = q('#st-theme', body), w = q('#st-wins', body);
          if (t) t.textContent = D.os.state.theme === 'dark' ? '深色' : '浅色';
          if (w) w.textContent = D.os.windows.size + ' 个';
        }
      }
      // 导航到内部页（入栈）
      function nav(p) {
        if (!SAFARI_PAGES[p]) return;
        push({ kind: 'page', p: p });
        renderPage(p);
      }
      // 渲染历史中的某一项（不改动历史）
      function render(entry) {
        if (entry.kind === 'page') renderPage(entry.p);
        else if (entry.kind === 'search') renderSearchView(entry.q);
        else if (entry.embed) showWeb(entry.url, false);
        else showFallback(entry.url, false);
      }
      /* ---------- 搜索：地址栏输入中文关键词 → 原生搜索结果页 ---------- */
      function searchViaBackend(q) {
        function fromFetch() {
          if (!/^https?:$/.test(location.protocol)) return Promise.resolve({ ok: false, error: 'no-search-backend' });
          return fetch('/search?q=' + encodeURIComponent(q))
            .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
            .catch(function (e) { return { ok: false, error: String((e && e.message) || e) }; });
        }
        if (window.dshNative && window.dshNative.call) {
          try {
            return window.dshNative.call('webSearch', q).then(function (r) {
              if (r && r.ok && r.results) return r;
              return fromFetch();
            }).catch(function () { return fromFetch(); });
          } catch (e) { return fromFetch(); }
        }
        return fromFetch();
      }
      function renderSearchView(query) {
        clearWeb();
        page = 'search';
        var eq = encodeURIComponent(query);
        setUrlDisplay('dsh://search?q=' + query);
        var area = q('.safari-page', body);
        area.scrollTop = 0;
        D.setHTML(area, '<div class="srp"><div class="srp-head">' +
          '<div class="srp-icon">' + D.icon('search') + '</div>' +
          '<div class="srp-query">' + esc(query) + '</div>' +
          '<div class="srp-sub" data-srp-sub>正在搜索网页…</div></div>' +
          '<div class="srp-list" data-srp-list><div class="srp-loading">正在获取搜索结果，请稍候…</div></div></div>');
        var listEl = q('[data-srp-list]', area), subEl = q('[data-srp-sub]', area);
        function paint(res) {
          if (!(cur() && cur().kind === 'search' && cur().q === query)) return;
          if (!res || !res.ok) {
            var errMsg = (res && res.error) || '搜索服务暂时不可用';
            subEl.textContent = '搜索失败';
            D.setHTML(listEl,
              '<div class="srp-empty"><b>无法获取搜索结果</b><p>' + esc(errMsg) + '</p>' +
              '<div class="srp-empty-actions">' +
              '<button type="button" class="sf-btn primary" data-srp-ext="https://www.bing.com/search?q=' + eq + '">用 Bing 搜索</button>' +
              '<button type="button" class="sf-btn" data-srp-ext="https://www.baidu.com/s?wd=' + eq + '">用百度搜索</button>' +
              '<button type="button" class="sf-btn" data-srp-retry>重试</button></div></div>');
            return;
          }
          var list = res.results || [];
          subEl.textContent = '约 ' + list.length + ' 条结果 · 由 ' + (res.engine || 'Bing') + ' 提供';
          if (!list.length) {
            D.setHTML(listEl, '<div class="srp-empty"><b>没有找到相关结果</b><p>换一个关键词试试，或点击下方按钮在浏览器中搜索。</p>' +
              '<div class="srp-empty-actions"><button type="button" class="sf-btn primary" data-srp-ext="https://www.bing.com/search?q=' + eq + '">用 Bing 搜索</button>' +
              '<button type="button" class="sf-btn" data-srp-ext="https://www.baidu.com/s?wd=' + eq + '">用百度搜索</button></div></div>');
            return;
          }
          D.setHTML(listEl, list.map(function (r, i) {
            var host = '';
            try { host = new URL(r.url).hostname.replace(/^www\./, ''); } catch (e) { }
            return '<div class="srp-item">' +
              '<div class="srp-site"><span class="srp-num">' + (i + 1) + '</span><span class="srp-host">' + esc(host) + '</span>' +
              '<button type="button" class="srp-open" data-srp-url="' + esc(r.url) + '" title="在窗口内打开"><span>' + D.icon('chevronR') + '</span>打开</button></div>' +
              '<a class="srp-title" href="' + esc(r.url) + '" data-srp-url="' + esc(r.url) + '">' + esc(r.title) + '</a>' +
              '<div class="srp-desc">' + esc(r.desc || '') + '</div></div>';
          }).join('') + '<div class="srp-foot">搜索结果来自 ' + esc(res.engine || 'Bing') + ' · 点击结果将在 Safari 窗口内打开</div>');
        }
        if (searchCache[query]) { paint(searchCache[query]); return; }
        searchViaBackend(query).then(function (res) {
          searchCache[query] = res;
          paint(res);
        }).catch(function (e) {
          paint({ ok: false, error: String((e && e.message) || e) });
        });
      }
      function doSearch(raw, pushHist) {
        var kw = String(raw || '').trim();
        if (!kw) return;
        if (pushHist !== false) push({ kind: 'search', q: kw });
        renderSearchView(kw);
      }
      updateNav();
      body.addEventListener('click', function (e) {
        var sp = e.target.closest('[data-spfocus]');
        if (sp) { url.focus(); return; }
        var srpUrl = e.target.closest('[data-srp-url]');
        if (srpUrl) {
          e.preventDefault();
          visitWeb(srpUrl.dataset.srpUrl);
          return;
        }
        var srpExt = e.target.closest('[data-srp-ext]');
        if (srpExt) { openExternal(srpExt.dataset.srpExt); return; }
        var srpRetry = e.target.closest('[data-srp-retry]');
        if (srpRetry) {
          var cq = cur();
          if (cq && cq.kind === 'search') { delete searchCache[cq.q]; renderSearchView(cq.q); }
          return;
        }
        var wb = e.target.closest('[data-web]');
        if (wb) { visitWeb(wb.dataset.web); return; }
        var card = e.target.closest('.sp-card');
        if (card) {
          var p = card.dataset.page;
          if (p === 'settings' || p === 'terminal') D.os.open(p); else if (p === 'spotlight') D.os.spotlight(); else nav(p);
          return;
        }
        var b = e.target.closest('[data-nav]');
        if (b) {
          var a = b.dataset.nav;
          if (a === 'back' && hi > 0) { hi--; updateNav(); render(cur()); }
          if (a === 'fwd' && hi < hist.length - 1) { hi++; updateNav(); render(cur()); }
          if (a === 'go') { url.focus(); submitUrl(); }
          if (a === 'refresh') {
            var c = cur();
            if (c.kind === 'web') {
              if (c.embed) render(c); else render(c);
            } else if (c.kind === 'search') {
              delete searchCache[c.q];
              renderSearchView(c.q);
            } else renderPage(c.p);
          }
          if (a === 'ext' && webUrl) openExternal(webUrl);
        }
      });
      var url = q('[data-url]', body);
      function selectAllUrl() {
        try {
          var r = document.createRange();
          r.selectNodeContents(url);
          var sel = window.getSelection();
          sel.removeAllRanges();
          sel.addRange(r);
        } catch (err) { }
      }
      // 点击地址栏时确定性聚焦并全选（避免点到锁图标时焦点丢失）
      url.addEventListener('mousedown', function (e) {
        e.preventDefault();
        url.focus();
        selectAllUrl();
      });
      // 键盘 Tab 或程序化聚焦时同样全选，直接输入即可替换
      url.addEventListener('focus', selectAllUrl);
      // 导航后重建地址栏结构：用户全选输入会移除内部 span，统一重建避免对 null 赋值报错
      function setUrlDisplay(text) {
        var box = q('[data-url]', body);
        if (box) D.setHTML(box, D.icon('lock') + '<span>' + esc(text) + '</span>');
      }
      // 把输入解析为真实网址（http(s):// 开头，或裸域名如 example.com）
      function parseExternalUrl(raw) {
        var s = raw.trim();
        if (/^https?:\/\/\S+/i.test(s)) return s;
        if (/^[a-z0-9][a-z0-9-]*(\.[a-z0-9-]+)+(:\d+)?(\/\S*)?$/i.test(s)) return 'https://' + s;
        return null;
      }
      // 已知禁止被 iframe 内嵌的站点（X-Frame-Options / CSP frame-ancestors）
      var NO_EMBED = ['zhihu.com', 'weibo.com', 'jd.com', 'douyin.com', 'xiaohongshu.com', '163.com', 'qq.com', 'sina.com', 'sohu.com', 'github.com', 'twitter.com', 'facebook.com', 'youtube.com'];
      function noEmbed(target) {
        try {
          var host = new URL(target).hostname.toLowerCase();
          return NO_EMBED.some(function (d) { return host === d || host.endsWith('.' + d); });
        } catch (err) { return false; }
      }
      // 只有百度和知乎走「新标签页打开」，其他网站优先在窗口内 iframe 内嵌显示
      var NEW_TAB_ONLY = ['baidu.com', 'zhihu.com'];
      function needNewTab(target) {
        try {
          var host = new URL(target).hostname.toLowerCase();
          return NEW_TAB_ONLY.some(function (d) { return host === d || host.endsWith('.' + d); });
        } catch (err) { return false; }
      }
      // 一键复制网址（任何环境都能用，包括被沙箱的预览面板）
      function copyUrl(target) {
        var done = false;
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(target); done = true;
          }
        } catch (err) { }
        if (!done) {
          try {
            var ta = document.createElement('textarea');
            ta.value = target;
            ta.style.cssText = 'position:fixed;left:-9999px';
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            ta.remove();
            done = true;
          } catch (err) { }
        }
        D.os.toast('Safari', done ? '网址已复制，粘贴到浏览器地址栏即可访问' : '请手动复制：' + target, 'globe');
      }
      // 显示「禁止内嵌」降级卡片：真实链接 + 一键复制 + 新标签页按钮
      function showFallback(target, pushHist) {
        if (pushHist !== false) push({ kind: 'web', url: target, embed: false });
        webUrl = target;
        var area = q('.safari-page', body);
        while (area.firstChild) area.removeChild(area.firstChild);
        var wrap = document.createElement('div');
        wrap.className = 'sp-web';
        var card = document.createElement('div');
        card.className = 'sp-fallback';
        var isNewTab = needNewTab(target) || needDirect(target);
        var isApp = needDirect(target);
        D.setHTML(card,
          '<div class="sf-ic">' + D.icon('globe') + '</div>' +
          '<h2>' + (isNewTab ? '已在新标签页打开' : '该网站禁止在窗口内显示') + '</h2>' +
          '<p>' + (isApp
            ? '视频、商品等页面需要在浏览器中独立打开才能正常播放和显示，已在新标签页为你打开：'
            : isNewTab
              ? '该网站已在新标签页打开真实网页。你也可以点下面的链接重新访问：'
              : '该网站设置了安全策略，不允许被其他网页内嵌。请任选一种方式访问真实网页：') + '</p>' +
          '<a class="sf-link" href="' + esc(target) + '" target="_blank" rel="noopener">' + esc(target) + '</a>');
        var actions = document.createElement('div');
        actions.className = 'sf-actions';
        var b1 = document.createElement('button');
        b1.className = 'sf-btn primary'; b1.type = 'button'; b1.textContent = '在新标签页打开';
        b1.addEventListener('click', function () { openExternal(target); });
        var b2 = document.createElement('button');
        b2.className = 'sf-btn'; b2.type = 'button'; b2.textContent = '复制网址';
        b2.addEventListener('click', function () { copyUrl(target); });
        actions.appendChild(b1); actions.appendChild(b2);
        card.appendChild(actions);
        var tip = document.createElement('p');
        tip.className = 'sf-tip';
        tip.textContent = '如果在内嵌预览面板中打开被拦截，请把上面的链接复制到 Edge / Firefox 地址栏访问。';
        card.appendChild(tip);
        wrap.appendChild(card);
        area.appendChild(wrap);
        setUrlDisplay(target);
        var eb = q('[data-extbtn]', body);
        if (eb) eb.style.display = '';
        url.blur();
      }
      // 在窗口内 iframe 显示网页（所有可内嵌站点都走这里，绝不甩新标签页）
      function showWeb(target, pushHist) {
        if (pushHist !== false) push({ kind: 'web', url: target, embed: true });
        webUrl = target;
        var area = q('.safari-page', body);
        while (area.firstChild) area.removeChild(area.firstChild);
        var wrap = document.createElement('div');
        wrap.className = 'sp-web';
        var f = document.createElement('iframe');
        f.className = 'sp-frame';
        // 动态应用页（视频/商品）：服务端无浏览器指纹会 412/空白 → 跨域直连 iframe，
        // 由浏览器带真实指纹请求，页面完整显示且独立渲染进程不会拖垮桌面。
        // 静态内容页（门户/新闻/搜索）：走同源轻量代理，注入脚本把站内链接改写为代理地址，
        // 于是点视频/新闻就在当前窗口内导航，不弹新标签页。
        var direct = needDirect(target);
        var usingProxy = proxyReady && !direct;
        f.setAttribute('src', usingProxy ? toProxy(target) : target);
        f.setAttribute('referrerpolicy', 'no-referrer');
        // 直连的第三方页面加 sandbox 禁弹窗；代理页同源且由注入脚本改写链接，绝不能加
        // sandbox（否则触发 unload 权限违规导致白屏/卡死）。
        if (!usingProxy) f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-modals allow-presentation');
        // 页面内导航同步到地址栏
        f.addEventListener('load', function () {
          try {
            var href = f.contentWindow.location.href;
            if (href && href !== 'about:blank') {
              var real = usingProxy ? unwrapProxy(href) : href;
              if (real !== target) {
                webUrl = real;
                setUrlDisplay(real);
                if (cur() && cur().kind === 'web') cur().url = real;
              }
            }
          } catch (err) { }
        });
        wrap.appendChild(f);
        var note = document.createElement('div');
        note.className = 'sp-web-note';
        note.appendChild(document.createTextNode('若显示「拒绝访问」，请点'));
        var btn = document.createElement('button');
        btn.className = 'sp-web-open';
        btn.type = 'button';
        btn.textContent = '在新标签页打开';
        btn.addEventListener('click', function () { openExternal(target); });
        note.appendChild(btn);
        note.appendChild(document.createTextNode('。'));
        var btn2 = document.createElement('button');
        btn2.className = 'sp-web-open'; btn2.type = 'button'; btn2.textContent = '复制网址';
        btn2.addEventListener('click', function () { copyUrl(target); });
        note.appendChild(btn2);
        wrap.appendChild(note);
        area.appendChild(wrap);
        setUrlDisplay(target);
        var eb = q('[data-extbtn]', body);
        if (eb) eb.style.display = '';
        url.blur();
      }
      // 统一入口：仅百度/知乎（用户指定）与登录墙走新标签页；其他一律窗口内 iframe 打开
      function visitWeb(target) {
        if (needNewTab(target) || needNewTabOnly(target)) {
          openExternal(target);
          showFallback(target);
          return;
        }
        if (noEmbed(target)) showFallback(target);
        else showWeb(target);
      }
      // 代理页内点击视频/商品等动态链接时，注入脚本通过 postMessage 请求桌面在窗口内
      // 用跨域直连 iframe 打开（浏览器带真实指纹可完整显示），而不是弹新标签页。
      // 仅接受同源代理页发来的、符合约定格式的消息，避免伪造。
      function onDshNav(e) {
        try {
          if (!e || e.origin !== location.origin) return;
          var d = e.data;
          if (!d || typeof d.__dshOpenDirect !== 'string') return;
          var u = d.__dshOpenDirect;
          if (!/^https?:\/\//i.test(u)) return;
          showWeb(u);
        } catch (err) { }
      }
      window.addEventListener('message', onDshNav);
      var prevClose = win.onClose;
      win.onClose = function () {
        window.removeEventListener('message', onDshNav);
        if (prevClose) { try { prevClose(); } catch (e2) { } }
      };
      // Electron 桌面版检测：UA 含 "Electron"（主进程 setWindowOpenHandler 会接管 window.open）
      function isDesktop() {
        return /Electron/i.test(navigator.userAgent);
      }
      function anchorOpen(target) {
        try {
          var a = document.createElement('a');
          a.href = target;
          a.target = '_blank';
          a.rel = 'noopener';
          document.body.appendChild(a);
          a.click();
          a.remove();
          return true;
        } catch (err) { return false; }
      }
      function openExternal(target) {
        var done = false;
        // Windows 桌面版：主进程 setWindowOpenHandler 会把 window.open 转交系统浏览器，
        // 但返回 deny 让 window.open 得到 null。此时网页已打开，绝不能回退 anchorOpen，
        // 否则同一个链接会被主进程打开两次（两个标签页）。
        if (isDesktop()) {
          try { window.open(target, '_blank'); done = true; } catch (err) { }
          D.os.toast('Safari', done ? ('已在新标签页中打开：' + target)
            : '打开失败，请直接复制网址到浏览器地址栏：' + target, 'globe');
          url.blur();
          return;
        }
        // 扩展环境：优先用 tabs.create（不经弹窗拦截，无需权限）
        try {
          if (typeof browser !== 'undefined' && browser && browser.tabs && browser.tabs.create) {
            var p = browser.tabs.create({ url: target });
            if (p && p.catch) p.catch(function () { anchorOpen(target); });
            done = true;
          }
        } catch (err) { done = false; }
        // 网页环境：先试 window.open，再回退锚点点击
        if (!done) {
          try { var w = window.open(target, '_blank'); if (w) done = true; } catch (err) { }
        }
        if (!done) done = anchorOpen(target);
        D.os.toast('Safari', done ? ('已在新标签页中打开：' + target)
          : '打开失败，请直接复制网址到浏览器地址栏：' + target, 'globe');
        url.blur();
      }
      function submitUrl() {
        var raw = url.textContent.trim();
        var v = raw.toLowerCase().replace(/^dsh:\/\//, '').replace(/\/$/, '');
        var map = { '首页': 'start', 'start': 'start', '关于': 'about', 'about': 'about', '指南': 'guide', '使用指南': 'guide', 'guide': 'guide', '状态': 'status', 'status': 'status', '聚焦': 'spotlight', 'spotlight': 'spotlight' };
        var ext = parseExternalUrl(raw);
        if (ext) { visitWeb(ext); return; }
        if (map[v]) nav(map[v]);
        else if (v) {
          // 关键词（含中文）→ 原生搜索结果页，不再把百度直接塞进 iframe 导致空白
          doSearch(raw.trim());
        } else url.blur();
      }
      url.addEventListener('keydown', function (e) {
        // 中文输入法组词期间不处理（输入法回车只提交组词，不触发导航）
        if (e.isComposing || e.keyCode === 229) return;
        if (e.key === 'Enter') {
          e.preventDefault();
          submitUrl();
        }
      });
    }
  };

  /* ==========================================================
     Notes
     ========================================================== */
  var defaultNotes = [
    { t: '欢迎使用 dsh OS', c: '这是一份可以直接编辑的备忘录。\n\n· 左侧切换笔记\n· 点右上角 + 新建\n· 内容会自动保存在本机\n\n试着改几个字，然后关掉窗口再打开看看。', d: '今天' },
    { t: '设计灵感', c: '毛玻璃、柔和阴影、圆角、留白。\n让界面像呼吸一样自然。\n\n参考：macOS 菜单栏 / Dock / 通知中心', d: '昨天' },
    { t: '待办清单', c: '□ 换个壁纸\n□ 试试终端的 neofetch\n□ 用聚焦搜索打开应用\n□ 把窗口排得整整齐齐', d: '11月28日' }
  ];
  var notes = {
    id: 'notes', name: '备忘录', en: 'Notes', icon: 'notes', cat: '效率', w: 680, h: 460, dock: true,
    render: function () {
      return '<div class="notes"><div class="notes-list">' +
        '<div class="notes-list-head"><b>备忘录</b><button class="fb-btn" data-add>' + D.icon('plus') + '</button></div>' +
        '<div class="notes-items" data-items></div></div>' +
        '<div class="notes-editor"><div class="notes-date" data-date></div>' +
        '<div class="notes-area" contenteditable="true" spellcheck="false" data-area></div></div></div>';
    },
    init: function (win) {
      var body = win.body, list = store('notes') || defaultNotes.slice(), cur = 0, saveTimer;
      function listRender() {
        D.setHTML(q('[data-items]', body), list.map(function (n, i) {
          return '<div class="note-item ' + (i === cur ? 'active' : '') + '" data-i="' + i + '">' +
            '<div class="nt">' + esc(n.t || '新建备忘录') + '</div><div class="np">' + esc((n.c || '').split('\n')[0].slice(0, 26) || '无附加文本') + '</div></div>';
        }).join(''));
      }
      function open(i) {
        cur = i;
        var n = list[i];
        q('[data-area]', body).textContent = n.c || '';
        q('[data-date]', body).textContent = (n.d || '今天') + ' ' + nowTime();
        listRender();
      }
      q('[data-items]', body).addEventListener('click', function (e) {
        var it = e.target.closest('.note-item'); if (it) open(+it.dataset.i);
      });
      q('[data-add]', body).addEventListener('click', function () {
        list.unshift({ t: '新建备忘录', c: '', d: '今天' }); store('notes', list); open(0);
        D.os.toast('备忘录', '已新建一份备忘录', 'note');
      });
      q('[data-area]', body).addEventListener('input', function () {
        var v = q('[data-area]', body).textContent;
        list[cur].c = v; list[cur].t = (v.split('\n')[0] || '新建备忘录').slice(0, 22);
        clearTimeout(saveTimer);
        saveTimer = setTimeout(function () { store('notes', list); listRender(); }, 350);
      });
      open(0);
    }
  };

  /* ==========================================================
     Terminal
     ========================================================== */
  var terminal = {
    id: 'terminal', name: '终端', en: 'Terminal', icon: 'terminal', cat: '实用工具', w: 660, h: 400, dock: true,
    render: function () {
      return '<div class="terminal"><div class="term-head">dsh@dsos — -zsh — 80×24</div>' +
        '<div class="term-out" data-out></div>' +
        '<div class="term-line"><span class="term-prompt">dsh@dsos ~ %</span>' +
        '<input id="term-input" type="text" autocomplete="off" spellcheck="false" autofocus></div></div>';
    },
    init: function (win) {
      var body = win.body, out = q('[data-out]', body), input = q('#term-input', body), hist = [], hidx = 0;
      function print(html) { D.appendHTML(out, html + '\n'); out.scrollTop = out.scrollHeight; }
      function cmdline(s) { print('<span class="t-green">dsh@dsos</span> <span class="t-blue">~</span> % <span class="t-cmd">' + esc(s) + '</span>'); }
      var HELP = [
        ['help', '显示所有命令'], ['ls', '列出当前目录'], ['cd <目录>', '切换目录'],
        ['pwd', '显示当前路径'], ['date', '显示日期时间'], ['whoami', '我是谁'],
        ['echo <文本>', '输出文本'], ['open <应用>', '打开应用，如 open music'],
        ['theme dark|light', '切换外观'], ['wallpaper 0-3', '更换壁纸'],
        ['neofetch', '系统信息'], ['calc <表达式>', '计算，如 calc 12*8'],
        ['notify <文本>', '发送一条通知'], ['clear', '清屏'], ['about', '关于 dsh OS'], ['exit', '关闭终端']
      ];
      var cmds = {
        help: function () { return '<span class="t-yellow">可用命令：</span>\n' + HELP.map(function (h) { return '  <span class="t-green">' + h[0] + '</span>' + ' '.repeat(Math.max(1, 20 - h[0].length)) + '<span class="t-dim">' + h[1] + '</span>'; }).join('\n'); },
        ls: function () { return '<span class="t-blue">Applications   Documents   Downloads   Music   Pictures   Desktop   README.txt</span>'; },
        pwd: function () { return '/Users/dsh'; },
        cd: function (a) { return a ? '<span class="t-dim">（虚拟文件系统）已切换到 ~/' + esc(a) + '</span>' : '/Users/dsh'; },
        date: function () { return new Date().toLocaleString('zh-CN', { dateStyle: 'full', timeStyle: 'medium' }); },
        whoami: function () { return 'dsh'; },
        echo: function (a) { return esc(a); },
        uname: function () {
          var si = D.sysInfo;
          if (si && si.kernel) return 'dsh-kernel 1.0.8 (' + si.kernel + (si.distro ? ' · ' + si.distro : '') + (si.live ? ' · Live' : '') + ')';
          return window.dshNative ? 'dsh-kernel 1.0.8 Linux Live' : 'dsh-kernel 1.0.8 Web Edition';
        },
        uptime: function () { return 'up since ' + new Date().toLocaleDateString('zh-CN') + ', 1 user'; },
        about: function () { return 'dsh OS 1.0.8 — 一个住在浏览器里的桌面系统。'; },
        clear: function () { D.setHTML(out, ''); return null; },
        open: function (a) {
          var ids = { finder: 'finder', safari: 'safari', notes: 'notes', music: '音乐', photos: '照片', 照片: 'photos', 音乐: 'music', 日历: 'calendar', calendar: 'calendar', 计算器: 'calculator', calculator: 'calculator', 设置: 'settings', settings: 'settings', 终端: 'terminal', terminal: 'terminal', 文本编辑: 'textedit', textedit: 'textedit', about: 'about', 关于本机: 'about' };
          var id = ids[a];
          if (!id) return '<span class="t-red">未找到应用：' + esc(a || '') + '</span> <span class="t-dim">（试试 open music）</span>';
          D.os.open(id); return '<span class="t-dim">正在打开 ' + esc(a) + ' …</span>';
        },
        theme: function (a) {
          if (a !== 'dark' && a !== 'light') return '<span class="t-red">用法：theme dark | theme light</span>';
          D.os.setTheme(a); return '<span class="t-green">外观已切换为 ' + (a === 'dark' ? '深色' : '浅色') + '</span>';
        },
        wallpaper: function (a) {
          if (!/^[0-3]$/.test(a || '')) return '<span class="t-red">用法：wallpaper 0 | 1 | 2 | 3</span>';
          D.os.setWallpaper(+a); return '<span class="t-green">已更换壁纸 #' + a + '</span>';
        },
        neofetch: function () {
          var si = D.sysInfo || {};
          var host = si.model ? ((si.vendor ? si.vendor + ' ' : '') + si.model) :
            (window.dshNative ? 'Linux Live' : 'Browser Runtime');
          var osLine = si.distro ? ('dsh OS 1.0.8 · ' + si.distro + (si.live ? ' (Live)' : '')) :
            (window.dshNative ? 'dsh OS 1.0.8 (Linux Live)' : 'dsh OS 1.0.8 (Web)');
          var kernel = si.kernel || 'dsh-kernel 1.0.8';
          var cpu = si.cpu ? (si.cpu + (si.cores ? ' · ' + si.cores + ' 核' : '')) : '';
          var mem = si.memTotalMB ? ((si.memTotalMB / 1024).toFixed(1) + ' GB') : '';
          return '<span class="t-blue">      .--.      </span>  <span class="t-green">dsh@dsos</span>\n' +
            '<span class="t-blue">     |o_o |     </span>  <span class="t-dim">----------------</span>\n' +
            '<span class="t-blue">     |:_/ |     </span>  <span class="t-yellow">OS</span>: ' + esc(osLine) + '\n' +
            '<span class="t-blue">    //   \\ \\    </span>  <span class="t-yellow">Host</span>: ' + esc(host) + '\n' +
            '<span class="t-blue">   (|     | )   </span>  <span class="t-yellow">Kernel</span>: ' + esc(kernel) + '\n' +
            (cpu ? '<span class="t-blue">   /\\_   _/`\\   </span>  <span class="t-yellow">CPU</span>: ' + esc(cpu) + '\n' : '') +
            (mem ? '                <span class="t-yellow">Memory</span>: ' + esc(mem) + '\n' : '') +
            '<span class="t-blue">   \\___)=(___/   </span>  <span class="t-yellow">Theme</span>: ' + (D.os.state.theme === 'dark' ? 'Dark' : 'Light') + '\n' +
            '                <span class="t-yellow">Apps</span>: ' + D.apps.length;
        },
        calc: function (a) {
          var v = calcExpr(a);
          if (v === null) return '<span class="t-red">表达式无效 · 只允许数字与 + - * / ( )</span>';
          return '<span class="t-green">' + esc(String(v)) + '</span>';
        },
        notify: function (a) { D.os.notify('终端', a || '来自终端的一条消息'); return '<span class="t-dim">通知已发送</span>'; },
        exit: function () { setTimeout(function () { D.os.close(win); }, 120); return '<span class="t-dim">bye</span>'; }
      };
      function run(line) {
        var s = line.trim(); if (!s) return;
        cmdline(s); hist.push(s); hidx = hist.length;
        var parts = s.split(/\s+/), c = parts.shift().toLowerCase(), a = parts.join(' ');
        if (cmds[c]) { var r = cmds[c](a); if (r !== null) print(r); }
        else print('<span class="t-dim">zsh: command not found: ' + esc(c) + '</span> <span class="t-dim">（输入 help 查看命令）</span>');
      }
      print('<span class="t-dim">Last login: ' + new Date().toLocaleString('zh-CN') + ' on ttys001</span>');
      print('欢迎使用 <span class="t-green">dsh OS</span> 终端，输入 <span class="t-yellow">help</span> 查看命令，试试 <span class="t-yellow">neofetch</span>。\n');
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { run(input.value); input.value = ''; }
        else if (e.key === 'ArrowUp') { e.preventDefault(); if (hidx > 0) input.value = hist[--hidx]; }
        else if (e.key === 'ArrowDown') { e.preventDefault(); if (hidx < hist.length - 1) input.value = hist[++hidx]; else { hidx = hist.length; input.value = ''; } }
        else if (e.key === 'l' && e.ctrlKey) { e.preventDefault(); D.setHTML(out, ''); }
      });
      body.addEventListener('click', function (e) { if (!e.target.closest('.term-out')) input.focus(); });
      setTimeout(function () { input.focus(); }, 60);
    }
  };

  /* ==========================================================
     Calculator
     ========================================================== */
  var calculator = {
    id: 'calculator', name: '计算器', en: 'Calculator', icon: 'calculator', cat: '实用工具', w: 280, h: 380, dock: true,
    render: function () {
      var keys = [
        ['AC', 'fn', 'ac'], ['±', 'fn', 'neg'], ['%', 'fn', 'pct'], ['÷', 'op', '/'],
        ['7', '', '7'], ['8', '', '8'], ['9', '', '9'], ['×', 'op', '*'],
        ['4', '', '4'], ['5', '', '5'], ['6', '', '6'], ['−', 'op', '-'],
        ['1', '', '1'], ['2', '', '2'], ['3', '', '3'], ['+', 'op', '+'],
        ['0', 'zero', '0'], ['.', '', '.'], ['=', 'op', '=']
      ];
      return '<div class="calc"><div class="calc-display" data-disp>0</div><div class="calc-grid">' +
        keys.map(function (k) { return '<button class="calc-btn ' + k[1] + '" data-k="' + k[2] + '">' + k[0] + '</button>'; }).join('') +
        '</div></div>';
    },
    init: function (win) {
      var body = win.body, disp = q('[data-disp]', body), expr = '', done = false;
      function show(v) { disp.textContent = String(v).length > 12 ? Number(v).toExponential(6) : v; }
      function press(k) {
        if (k === 'ac') { expr = ''; done = false; show('0'); return; }
        if (k === 'neg') { if (expr && /^-?[\d.]+$/.test(expr)) { expr = expr.charAt(0) === '-' ? expr.slice(1) : '-' + expr; show(expr); } return; }
        if (k === 'pct') {
          var pv = calcExpr(expr || '0');
          if (pv === null) { show('错误'); expr = ''; }
          else { expr = String(pv / 100); show(expr); done = true; }
          return;
        }
        if (k === '=') {
          var rv = calcExpr(expr);
          if (rv === null) { show('错误'); expr = ''; }
          else { expr = String(rv); show(expr); done = true; }
          qa('.calc-btn.op', body).forEach(function (b) { b.classList.remove('active'); });
          return;
        }
        if ('+-*/'.indexOf(k) >= 0) {
          if (expr && '+-*/'.indexOf(expr.slice(-1)) >= 0) expr = expr.slice(0, -1);
          expr += k; done = false; show(expr.replace(/\*/g, '×').replace(/\//g, '÷').replace(/-/g, '−').replace(/\+/g, '+')); return;
        }
        if (done) { expr = ''; done = false; }
        if (k === '.' && (expr.split(/[+\-*/]/).pop().indexOf('.') >= 0)) return;
        if (expr === '0') expr = k; else expr += k;
        show(expr.replace(/\*/g, '×').replace(/\//g, '÷').replace(/-/g, '−'));
      }
      body.addEventListener('click', function (e) {
        var b = e.target.closest('.calc-btn'); if (!b) return;
        press(b.dataset.k);
        if ('+-*/'.indexOf(b.dataset.k) >= 0) {
          qa('.calc-btn.op', body).forEach(function (x) { x.classList.remove('active'); });
          b.classList.add('active');
        } else qa('.calc-btn.op', body).forEach(function (x) { x.classList.remove('active'); });
      });
      function onKey(e) {
        var k = e.key, map = { '/': '/', '*': '*', '-': '-', '+': '+', 'Enter': '=', '=': '=', 'Escape': 'ac', 'Backspace': 'back', '%': 'pct', '.': '.' };
        if (/^[0-9]$/.test(k)) press(k);
        else if (map[k]) { e.preventDefault(); press(map[k]); }
        if (k === 'Backspace') { e.preventDefault(); expr = expr.slice(0, -1); show(expr || '0'); }
      }
      win.el.addEventListener('keydown', onKey);
      win.el.tabIndex = 0;
    }
  };

  /* ==========================================================
     System Settings
     ========================================================== */
  var settings = {
    id: 'settings', name: '系统设置', en: 'System Settings', icon: 'settings', cat: '系统', w: 720, h: 500, dock: true,
    render: function () {
      return '<div class="settings"><div class="side">' +
        '<div class="side-row" data-cat="appearance">' + D.icon('sun') + '外观</div>' +
        '<div class="side-row" data-cat="wallpaper">' + D.icon('wallpaper') + '墙纸</div>' +
        '<div class="side-row" data-cat="dock">' + D.icon('grid') + 'Dock 与菜单栏</div>' +
        '<div class="side-row" data-cat="network">' + D.icon('network') + '网络</div>' +
        '<div class="side-row" data-cat="bluetooth">' + D.icon('bluetooth') + '蓝牙</div>' +
        '<div class="side-row" data-cat="storage">' + D.icon('drive') + '存储</div>' +
        '<div class="side-row" data-cat="hardware">' + D.icon('display') + '硬件自检</div>' +
        '<div class="side-row" data-cat="cloud">' + D.icon('cloud') + '账号与云端</div>' +
        '<div class="side-row" data-cat="general">' + D.icon('gear') + '通用</div>' +
        '<div class="side-group">系统</div>' +
        '<div class="side-row" data-cat="about">' + D.icon('info') + '关于本机</div>' +
        '</div><div class="set-main" data-main></div></div>';
    },
    init: function (win) {
      var body = win.body, main = q('[data-main]', body), s = D.os.state;
      var wpPickerOpen = false;
      // 桌面版原生桥（仅 Electron 桌面版注入）；浏览器/扩展版没有
      var nativeBridge = (typeof window !== 'undefined' && window.dshNative && window.dshNative.call) ? window.dshNative : null;
      var wifiState = { networks: [], status: null, net: null, loading: false, error: '' };
      var btState = { devices: [], loading: false, error: '' };
      var hwState = { items: [], summary: '', loading: false, error: '' };
      var persistState = { data: null, loading: false, error: '' };
      var sysState = { data: D.sysInfo || null, loading: false, error: '' };
      var wpBusy = false;
      var cloudLogin = { msg: '', busy: false };
      function ncall(method) {
        if (!nativeBridge) return Promise.resolve({ ok: false, error: 'not-desktop' });
        var args = Array.prototype.slice.call(arguments, 1);
        try { return nativeBridge.call.apply(nativeBridge, [method].concat(args)); }
        catch (err) { return Promise.resolve({ ok: false, error: String(err) }); }
      }
      function noDesktopNote(title, desc) {
        return '<h2>' + title + '</h2><div class="set-sub">' + desc + '</div>' +
          '<div class="native-note">' + D.icon('info') +
          '<div><b>此功能需要 dsh OS 桌面版</b>' +
          '<p>出于安全限制，浏览器和浏览器扩展无法访问 WiFi 与蓝牙硬件，因此这里无法真正连接。' +
          '在 Windows 11 桌面版中，这一面板会显示真实的附近网络与蓝牙设备，并可直接连接。</p>' +
          '<p class="nn-hint">安装桌面版后，打开「系统设置 → ' + title + '」即可使用。</p></div></div>';
      }
      function pane(cat) {
        qa('.side-row', body).forEach(function (r) { r.classList.toggle('active', r.dataset.cat === cat); });
        if (cat === 'appearance') return '<h2>外观</h2><div class="set-sub">选择适合你眼睛的界面风格</div>' +
          '<div class="set-card">' +
          '<div class="set-row"><div><div class="sr-t">外观模式</div><div class="sr-d">浅色 / 深色，实时生效</div></div>' +
          '<div class="set-seg" data-seg="theme"><button data-v="light">浅色</button><button data-v="dark">深色</button></div></div>' +
          '<div class="set-row"><div><div class="sr-t">强调色</div><div class="sr-d">按钮、选中状态与进度条</div></div>' +
          '<div class="set-seg" data-seg="accent"><button data-v="#0a84ff" style="color:#0a84ff">●</button><button data-v="#af52de" style="color:#af52de">●</button><button data-v="#30d158" style="color:#30d158">●</button><button data-v="#ff9f0a" style="color:#ff9f0a">●</button></div></div>' +
          '</div>' +
          '<div class="set-card"><div class="set-row"><div><div class="sr-t">动态壁纸色调</div><div class="sr-d">桌面背景会随深浅模式自动微调</div></div><div class="switch on"></div></div></div>';
        if (cat === 'wallpaper') {
          var user = D.wallpapers ? D.wallpapers.list() : [];
          var activeRec = (s.customWallpaperId && D.wallpapers && D.wallpapers.active) ? D.wallpapers.active() : null;
          var curName = activeRec ? activeRec.name : (s.customWallpaper ? '内置照片' : '#' + (s.wallpaper + 1));
          var curDesc = activeRec ? ('来自「我的图片」' + (activeRec.width ? ' · ' + activeRec.width + '×' + activeRec.height : '')) :
            (s.customWallpaper ? '来自内置照片图库' : '也可以在终端里输入 wallpaper 0-3');
          return '<h2>墙纸</h2><div class="set-sub">挑一张今天的桌面背景，或添加自己的图片</div>' +
          '<div class="wp-picks">' + [0, 1, 2, 3].map(function (i) {
            var on = !s.customWallpaper && !s.customWallpaperId && s.wallpaper === i;
            return '<div class="wp-pick ' + (on ? 'on' : '') + '" data-wp="' + i + '"><div class="wp' + i + '"></div><span>' + ['日落橙', '星云蓝', '暮光粉', '深夜蓝'][i] + '</span></div>';
          }).join('') + '</div>' +
          '<div class="wp-local"><div class="wp-local-head"><div><div class="sr-t">我的图片</div><div class="sr-d">从本机添加 JPG / PNG / WebP 图片，自动压缩并保存在本机；登录云端账号后会同步到宿主机</div></div>' +
          '<button class="btn primary" data-act="addfile">' + D.icon('plus') + ' 添加图片</button></div>' +
          '<div class="wp-user-grid">' + (user.length ? user.map(function (r) {
            var on2 = s.customWallpaperId === r.id;
            return '<div class="wp-user' + (on2 ? ' on' : '') + '" data-userwp="' + esc(r.id) + '" title="' + esc(r.name) + '">' +
              '<i style="background-image:url(' + esc(r.data) + ')"></i>' +
              '<button type="button" class="wp-del" data-wpdel="' + esc(r.id) + '" title="删除这张图片">' + D.icon('x') + '</button>' +
              '<span>' + esc(r.name) + '</span></div>';
          }).join('') : '<div class="wp-user-empty">' + D.icon('image') + '<span>还没有自己的图片，点右上角「添加图片」从本机选择</span></div>') + '</div>' +
          '<input type="file" class="wp-file" data-wpfile accept="image/*" multiple style="display:none">' +
          '</div>' +
          '<div class="wp-local"><div class="wp-local-head"><div><div class="sr-t">内置照片图库</div><div class="sr-d">12 张离线渐变照片</div></div>' +
          '<button class="btn" data-act="addphoto">' + (wpPickerOpen ? '收起' : '展开') + '</button></div>' +
          '<div class="wp-photo-grid' + (wpPickerOpen ? '' : ' hidden') + '">' + GRADS.map(function (g, i) {
            var on3 = s.customWallpaper === g;
            return '<div class="wp-photo' + (on3 ? ' on' : '') + '" data-localwp="' + i + '" title="' + PHOTO_NAMES[i] + '"><i style="background:' + g + '"></i><span>' + PHOTO_NAMES[i] + '</span></div>';
          }).join('') + '</div></div>' +
          '<div class="set-card" style="margin-top:18px"><div class="set-row"><div><div class="sr-t">当前壁纸</div><div class="sr-d" data-localwp-desc>' + esc(curDesc) + '</div></div><b style="font-size:12px" data-localwp-cur>' + esc(curName) + '</b></div></div>';
        }
        if (cat === 'dock') return '<h2>Dock 与菜单栏</h2><div class="set-sub">调整程序坞的外观与行为</div>' +
          '<div class="set-card">' +
          '<div class="set-row"><div><div class="sr-t">Dock 大小</div><div class="sr-d">' + s.dockSize + ' px</div></div>' +
          '<input type="range" min="40" max="72" value="' + s.dockSize + '" data-range="dockSize" style="width:190px"></div>' +
          '<div class="set-row"><div><div class="sr-t">放大效果</div><div class="sr-d">鼠标经过时放大图标</div></div>' +
          '<div class="switch ' + (s.magnify ? 'on' : '') + '" data-sw="magnify"></div></div>' +
          '<div class="set-row"><div><div class="sr-t">显示运行指示器</div><div class="sr-d">正在运行的应用下方显示小圆点</div></div>' +
          '<div class="switch ' + (s.dots ? 'on' : '') + '" data-sw="dots"></div></div>' +
          '<div class="set-row"><div><div class="sr-t">菜单栏显示秒数</div></div>' +
          '<div class="switch ' + (s.seconds ? 'on' : '') + '" data-sw="seconds"></div></div>' +
          '</div>';
        if (cat === 'network') {
          if (!nativeBridge) return noDesktopNote('网络', '查看附近的 WiFi 网络并连接');
          var st = wifiState.status || {};
          var net = wifiState.net || {};
          return '<h2>网络</h2><div class="set-sub">WiFi 连接管理与联网状态</div>' +
            '<div class="set-card">' +
            '<div class="set-row"><div><div class="sr-t">Wi-Fi</div><div class="sr-d">' +
            (st.connected ? '已连接到 ' + esc(st.ssid || '') + (st.signal ? ' · 信号 ' + esc(st.signal) : '') : '未连接') + '</div></div>' +
            '<div class="switch ' + (st.connected ? 'on' : '') + '" data-net="toggle" title="点击断开 / 重新连接 WiFi"></div></div>' +
            (st.ip ? '<div class="set-row"><div><div class="sr-t">IP 地址</div><div class="sr-d">' + esc(st.ip) + '</div></div></div>' : '') +
            '<div class="set-row"><div><div class="sr-t">互联网</div><div class="sr-d">' +
            (net.online === undefined ? '正在检测…' : (net.online ? '已连接互联网' : '未连接互联网' + (net.detail ? '（' + esc(net.detail) + '）' : ''))) +
            '</div></div><button class="btn" data-net="check">重新检测</button></div>' +
            '</div>' +
            '<div class="set-card"><div class="nw-head"><b>附近的网络</b>' +
            '<button class="btn" data-net="refresh">刷新</button></div>' +
            '<div class="nw-list" data-nwlist>' + (wifiState.loading ? '<div class="nw-empty">正在扫描…</div>' :
              wifiState.networks.length ? wifiState.networks.map(function (n) {
                var on = st.connected && n.ssid === st.ssid;
                return '<div class="nw-item"><div class="nw-ic">' + D.icon('network') + '</div>' +
                  '<div class="nw-info"><b>' + esc(n.ssid) + '</b><small>' + esc(n.auth || '') + (n.signal ? ' · ' + esc(n.signal) : '') + '</small></div>' +
                  (on ? '<span class="nw-on">已连接</span>' : '<button class="btn" data-net="conn" data-ssid="' + esc(n.ssid) + '">连接</button>') +
                  '</div>';
              }).join('') : '<div class="nw-empty">没有发现网络</div>') +
            '</div></div>' +
            (wifiState.error ? '<div class="nw-err">' + esc(wifiState.error) + '</div>' : '') +
            '<button class="btn" data-net="settings">打开 Windows 网络设置…</button>';
        }
        if (cat === 'bluetooth') {
          if (!nativeBridge) return noDesktopNote('蓝牙', '查看蓝牙设备并连接');
          return '<h2>蓝牙</h2><div class="set-sub">蓝牙设备管理</div>' +
            '<div class="set-card"><div class="nw-head"><b>已配对设备</b>' +
            '<button class="btn" data-bt="refresh">刷新</button></div>' +
            '<div class="nw-list" data-btlist>' + (btState.loading ? '<div class="nw-empty">正在读取…</div>' :
              btState.devices.length ? btState.devices.map(function (d) {
                return '<div class="nw-item"><div class="nw-ic">' + D.icon('bluetooth') + '</div>' +
                  '<div class="nw-info"><b>' + esc(d.name) + '</b><small>' + (d.connected ? '已连接' : esc(d.status || '已配对')) + '</small></div></div>';
              }).join('') : '<div class="nw-empty">暂无已配对设备，点下方按钮添加</div>') +
            '</div></div>' +
            (btState.error ? '<div class="nw-err">' + esc(btState.error) + '</div>' : '') +
            '<button class="btn primary" data-bt="settings">' + D.icon('bluetooth') + ' 打开 Windows 蓝牙设置（配对新设备）…</button>';
        }
        if (cat === 'storage') {
          if (!nativeBridge) return '<h2>存储</h2><div class="set-sub">持久化与设置保存</div>' +
            '<div class="native-note">' + D.icon('info') + '<div><b>持久化检测需要本地桥接</b>' +
            '<p>dsh OS Linux 版与桌面版会通过本地桥接检测 persistence 分区是否在位；当前浏览器环境无法读取磁盘分区。</p></div></div>';
          var pd = persistState.data || {};
          var loadingP = persistState.loading;
          var badgeTxt = loadingP ? '检测中…' : (pd.enabled ? '已启用' : '未启用');
          var badgeCls = loadingP ? 'warn' : (pd.enabled ? 'ok' : 'warn');
          return '<h2>存储</h2><div class="set-sub">系统持久化与设置保存状态</div>' +
            '<div class="set-card">' +
            '<div class="set-row"><div><div class="sr-t">持久化存储</div><div class="sr-d">' +
            (loadingP ? '正在检测 persistence 分区…' : (pd.enabled
              ? '已检测到持久化分区，设置、壁纸图库与登录状态重启后仍会保留'
              : '当前为纯内存 Live 模式，重启后设置、壁纸与登录状态会丢失')) +
            '</div></div><span class="hw-badge ' + badgeCls + '">' + badgeTxt + '</span></div>' +
            (pd.device ? '<div class="set-row"><div><div class="sr-t">持久化分区</div><div class="sr-d">' + esc(pd.device) + (pd.mountpoint ? ' → ' + esc(pd.mountpoint) : '') + '</div></div></div>' : '') +
            '<div class="set-row"><div><div class="sr-t">如何启用</div><div class="sr-d">' + esc(pd.hint || '把 ISO 烧录到 U 盘后，在 U 盘上创建一个卷标为 persistence 的 ext4 分区，并在分区根目录放置 persistence.conf（内容为 / union 并换行），下次用它启动即可自动启用持久化。') + '</div></div></div>' +
            '<div class="set-row"><div><div class="sr-t">重新检测</div><div class="sr-d">插拔持久化 U 盘后可以重新检测</div></div><button class="btn" data-persist="refresh">' + D.icon('refresh') + ' 重新检测</button></div>' +
            '</div>' +
            (persistState.error ? '<div class="nw-err">' + esc(persistState.error) + '</div>' : '') +
            '<div class="set-card"><div class="set-row"><div><div class="sr-t">设置保存在哪里</div><div class="sr-d">界面设置存在 localStorage，自定义壁纸图片存在 IndexedDB 图库，两者都位于本机 Chromium 配置目录。</div></div></div></div>';
        }
        if (cat === 'hardware') {
          if (!nativeBridge) return noDesktopNote('硬件自检', '检查无线网卡、显卡驱动、声卡与蓝牙状态');
          var hwItems = hwState.items || [];
          function hwLabel(st) { return st === 'ok' ? '正常' : (st === 'error' ? '异常' : '注意'); }
          return '<h2>硬件自检</h2><div class="set-sub">检查无线网卡、显卡驱动、声卡、蓝牙与固件，给出 DSH 风格的处理建议</div>' +
            '<div class="set-card"><div class="set-row"><div><div class="sr-t">检测概览</div><div class="sr-d">' +
            (hwState.loading ? '正在检测硬件…' : esc(hwState.summary || '点击右侧按钮开始检测')) +
            '</div></div><button class="btn" data-hw="refresh">' + D.icon('refresh') + ' 重新检测</button></div></div>' +
            (hwState.loading ? '<div class="nw-empty" style="padding:18px">正在检测…</div>' :
              hwItems.length ? '<div class="hw-list">' + hwItems.map(function (it) {
                var st = it.status || 'ok';
                return '<div class="hw-item ' + st + '"><span class="hw-dot"></span><div class="hw-main">' +
                  '<div class="hw-title"><b>' + esc(it.name) + '</b><span class="hw-badge ' + st + '">' + hwLabel(st) + '</span></div>' +
                  '<div class="hw-detail">' + esc(it.detail || '') + '</div>' +
                  (it.hint ? '<div class="hw-hint">' + esc(it.hint) + '</div>' : '') +
                  '</div></div>';
              }).join('') + '</div>' : '') +
            (hwState.error ? '<div class="nw-err">' + esc(hwState.error) + '</div>' : '');
        }
        if (cat === 'cloud') {
          var cs = (D.cloud && D.cloud.state) ? D.cloud.state() : { effectiveBase: '', baseUrl: '', token: '', username: '', autoSync: true, lastSync: 0 };
          var acc = null; try { acc = D.store('account'); } catch (eAcc) { acc = null; }
          var localName = (acc && acc.username) || '';
          var statusBadge = cs.token ? '<span class="hw-badge ok">已连接云端</span>'
            : (cs.effectiveBase ? '<span class="hw-badge warn">未登录云端</span>' : '<span class="hw-badge warn">离线本机</span>');
          var html = '<h2>账号与云端</h2><div class="set-sub">账号、系统设置与「我的图片」壁纸保存在宿主机数据后端，换设备登录同一账号即可恢复</div>' +
            '<div class="set-card">' +
            '<div class="set-row"><div><div class="sr-t">数据后端地址</div><div class="sr-d">' +
            (cs.effectiveBase ? esc(cs.effectiveBase) + (cs.baseUrl ? '' : '（当前页面默认）') : '未配置，当前为离线本机模式') +
            '</div></div>' + statusBadge + '</div>' +
            '<div class="cl-form"><input class="cl-input" data-cl="base" type="text" spellcheck="false" placeholder="例如 https://innothing-alt.serveousercontent.com/api/dsh" value="' + esc(cs.baseUrl || '') + '">' +
            '<button class="btn" data-cl="savebase">保存地址</button></div>' +
            '</div>';
          if (cs.token) {
            html += '<div class="set-card">' +
              '<div class="set-row"><div><div class="sr-t">云端账号</div><div class="sr-d">' + esc(cs.username) + ' · 已登录' + (cs.username.toUpperCase() === 'CIT-DSHOS' ? '（内置账号）' : '') + '</div></div><span class="hw-badge ok">已连接</span></div>' +
              '<div class="set-row"><div><div class="sr-t">上次同步</div><div class="sr-d">' + (cs.lastSync ? esc(new Date(cs.lastSync).toLocaleString()) : '尚未同步') + '</div></div></div>' +
              '<div class="set-row"><div><div class="sr-t">自动同步</div><div class="sr-d">设置或壁纸变化后约 3 秒自动上传到云端</div></div><div class="switch ' + (cs.autoSync ? 'on' : '') + '" data-cl="autosync"></div></div>' +
              '<div class="set-row"><div><div class="sr-t">立即同步</div><div class="sr-d">上传本机设置与壁纸，或从云端恢复（恢复时保留本机已有图片）</div></div><div class="cl-btns"><button class="btn primary" data-cl="push">' + D.icon('cloud') + ' 上传到云端</button><button class="btn" data-cl="pull">' + D.icon('download') + ' 从云端恢复</button></div></div>' +
              '<div class="set-row"><div><div class="sr-t">退出云端账号</div><div class="sr-d">仅清除云端登录令牌，本机数据与桌面保持不变</div></div><button class="btn" data-cl="logout">退出云端</button></div>' +
              '</div>';
          } else {
            html += '<div class="set-card">' +
              '<div class="set-row"><div><div class="sr-t">本机账号</div><div class="sr-d">' + (localName ? '本机账号 ' + esc(localName) : '尚未登录账号') + ' · 设置与壁纸只保存在本机浏览器中，清除浏览器数据或重启 Live 系统后会丢失</div></div><span class="hw-badge warn">未连接云端</span></div>' +
              '<div class="cl-form cl-form-col"><input class="cl-input" data-cl="user" type="text" spellcheck="false" placeholder="云端账号名（登录或注册）" value="' + esc(localName && localName.toUpperCase() !== 'CIT-DSHOS' ? localName : '') + '">' +
              '<input class="cl-input" data-cl="pass" type="password" placeholder="密码（至少 6 位）">' +
              '<div class="cl-btns"><button class="btn primary" data-cl="login">登录云端</button><button class="btn" data-cl="register">注册新账号并绑定</button></div></div>' +
              '</div>';
          }
          html += (cloudLogin.msg ? '<div class="nw-err">' + esc(cloudLogin.msg) + '</div>' : '') +
            '<div class="set-card"><div class="set-row"><div><div class="sr-t">数据存在哪里</div><div class="sr-d">宿主机上的 SQLite 数据库与壁纸文件（dsh-cloud-data 目录）；密码只保存 PBKDF2 加盐哈希，不保存明文。壁纸与设置按账号隔离。</div></div></div></div>';
          return html;
        }
        if (cat === 'general') return '<h2>通用</h2><div class="set-sub">系统行为、启动选项与恢复</div>' +
          '<div class="set-card">' +
          '<div class="set-row"><div><div class="sr-t">开机动画</div><div class="sr-d">下次刷新页面时播放启动画面</div></div>' +
          '<div class="switch ' + (s.boot ? 'on' : '') + '" data-sw="boot"></div></div>' +
          '<div class="set-row"><div><div class="sr-t">桌面小组件</div></div>' +
          '<div class="switch ' + (s.widgets ? 'on' : '') + '" data-sw="widgets"></div></div>' +
          '</div>' +
          '<div class="set-card"><div class="set-row"><div><div class="sr-t">重新启动</div><div class="sr-d">重新播放开机动画，保留登录状态</div></div><button class="btn" data-act="reboot">' + D.icon('restart') + ' 重新启动</button></div>' +
          '<div class="set-row"><div><div class="sr-t">锁定屏幕</div></div><button class="btn" data-act="lock">锁定</button></div>' +
          '<div class="set-row"><div><div class="sr-t">退出登录</div><div class="sr-d">清除登录状态，返回账号登录页；崩溃自愈重启后也会按它决定回到桌面还是登录页</div></div><button class="btn" data-act="logout">退出登录</button></div>' +
          '<div class="set-row"><div><div class="sr-t">系统恢复</div><div class="sr-d">打开崩溃恢复界面：正常启动、安全模式、重置设置或复制诊断信息</div></div><button class="btn" data-act="recovery">' + D.icon('power') + ' 打开恢复界面</button></div>' +
          '<div class="set-row"><div><div class="sr-t">重置所有设置</div><div class="sr-d">恢复默认外观、壁纸与 Dock（我的图片图库会保留）</div></div><button class="btn" data-act="reset">重置</button></div></div>';
        if (cat === 'about') {
          var sd = sysState.data || {};
          var isLinux = sd.platform === 'linux';
          var edition = isLinux ? 'Linux Live Edition' : 'Web Edition';
          var rows = [];
          rows.push(['芯片', sd.cpu ? (sd.cpu + (sd.cores ? ' · ' + sd.cores + ' 核' : '')) :
            (nativeBridge ? (sysState.loading ? '正在读取…' : '未知') : 'dsh Engine (Web Runtime)')]);
          if (sd.memTotalMB) rows.push(['内存', (sd.memTotalMB / 1024).toFixed(1) + ' GB（可用 ' + (sd.memAvailMB / 1024).toFixed(1) + ' GB）']);
          else rows.push(['内存', nativeBridge ? (sysState.loading ? '正在读取…' : '未知') : '浏览器可用内存']);
          if (sd.diskTotalGB) rows.push(['启动磁盘', (sd.live ? 'Live ISO · ' : '') + sd.diskTotalGB + ' GB（可用 ' + sd.diskFreeGB + ' GB）']);
          else rows.push(['启动磁盘', 'Macintosh HD']);
          rows.push(['显示屏', screen.width + ' × ' + screen.height]);
          if (sd.kernel) rows.push(['内核', sd.kernel]);
          if (sd.model || sd.vendor) rows.push(['机型', ((sd.vendor || '') + ' ' + (sd.model || '')).trim()]);
          rows.push(['序列号', 'DSH-OS-2026-001']);
          return '<h2>关于本机</h2><div class="set-sub">dsh OS 1.0.8 · ' + edition + '</div>' +
            '<div class="about-hero"><div class="ah-logo">' + D.logo('#0a84ff') + '</div><h1>dsh OS</h1><p>版本 1.0.8（内部版本 26A001）</p></div>' +
            '<div class="about-specs">' + rows.map(function (r) {
              return '<div class="spec-row"><span>' + esc(r[0]) + '</span><b>' + esc(r[1]) + '</b></div>';
            }).join('') + '</div>' +
            '<button class="btn primary" data-act="about">' + D.icon('info') + ' 更多信息…</button>';
        }
        return '';
      }
      function updateSeg() {
        qa('[data-seg] button', main).forEach(function (b) {
          var seg = b.parentNode.dataset.seg;
          b.classList.toggle('on', String(s[seg]) === b.dataset.v);
        });
      }
      function show(cat) {
        D.setHTML(main, pane(cat)); updateSeg();
        if (cat === 'network' && nativeBridge) { loadWifi(); }
        if (cat === 'bluetooth' && nativeBridge) { loadBt(); }
        if (cat === 'storage' && nativeBridge) { loadPersistence(); }
        if (cat === 'hardware' && nativeBridge) { loadHardware(); }
        if (cat === 'about' && nativeBridge) { loadSysInfo(); }
      }
      function checkNet() {
        ncall('netCheck').then(function (r) {
          wifiState.net = r && r.ok ? { online: r.online, detail: r.detail } : { online: false, detail: '检测失败' };
          if (activeCat === 'network') { D.setHTML(main, pane('network')); updateSeg(); }
        }).catch(function () {
          wifiState.net = { online: false, detail: '检测失败' };
          if (activeCat === 'network') { D.setHTML(main, pane('network')); updateSeg(); }
        });
      }
      function loadWifi() {
        wifiState.loading = true; wifiState.error = '';
        ncall('wifiStatus').then(function (st) {
          wifiState.status = st && st.ok ? st : null; return ncall('wifiScan');
        }).then(function (r) {
          wifiState.loading = false;
          if (r && r.ok) { wifiState.networks = r.networks || []; }
          else { wifiState.error = (r && r.error) || '扫描失败'; wifiState.networks = []; }
          // 只重绘列表区域，避免闪烁
          if (activeCat === 'network') { D.setHTML(main, pane('network')); updateSeg(); }
          checkNet();
        }).catch(function (e) {
          wifiState.loading = false; wifiState.error = String(e);
          if (activeCat === 'network') { D.setHTML(main, pane('network')); updateSeg(); }
          checkNet();
        });
      }
      function loadBt() {
        btState.loading = true; btState.error = '';
        ncall('btDevices').then(function (r) {
          btState.loading = false;
          if (r && r.ok) { btState.devices = r.devices || []; }
          else { btState.error = (r && r.error) || '读取失败'; btState.devices = []; }
          if (activeCat === 'bluetooth') { D.setHTML(main, pane('bluetooth')); updateSeg(); }
        }).catch(function (e) {
          btState.loading = false; btState.error = String(e);
          if (activeCat === 'bluetooth') { D.setHTML(main, pane('bluetooth')); updateSeg(); }
        });
      }
      function loadPersistence() {
        persistState.loading = true; persistState.error = '';
        if (activeCat === 'storage') { D.setHTML(main, pane('storage')); updateSeg(); }
        ncall('persistenceStatus').then(function (r) {
          persistState.loading = false;
          if (r && r.ok) { persistState.data = r; }
          else {
            persistState.data = null;
            persistState.error = '当前平台暂不支持持久化检测' + (r && r.error ? '（' + r.error + '）' : '');
          }
          if (activeCat === 'storage') { D.setHTML(main, pane('storage')); updateSeg(); }
        }).catch(function (e) {
          persistState.loading = false; persistState.error = String(e);
          if (activeCat === 'storage') { D.setHTML(main, pane('storage')); updateSeg(); }
        });
      }
      function loadHardware() {
        hwState.loading = true; hwState.error = '';
        if (activeCat === 'hardware') { D.setHTML(main, pane('hardware')); updateSeg(); }
        ncall('hardwareCheck').then(function (r) {
          hwState.loading = false;
          if (r && r.ok) {
            hwState.items = r.items || [];
            hwState.summary = r.summary || '';
            hwState.error = '';
          } else {
            hwState.items = []; hwState.summary = '';
            hwState.error = '当前平台暂不支持硬件自检' + (r && r.error ? '（' + r.error + '）' : '');
          }
          if (activeCat === 'hardware') { D.setHTML(main, pane('hardware')); updateSeg(); }
        }).catch(function (e) {
          hwState.loading = false; hwState.error = String(e);
          if (activeCat === 'hardware') { D.setHTML(main, pane('hardware')); updateSeg(); }
        });
      }
      function loadSysInfo() {
        if (!nativeBridge || sysState.loading || sysState.data) return;
        sysState.loading = true;
        ncall('sysInfo').then(function (r) {
          sysState.loading = false;
          if (r && r.ok) { sysState.data = r; D.sysInfo = r; }
          if (activeCat === 'about') { D.setHTML(main, pane('about')); updateSeg(); }
        }).catch(function () { sysState.loading = false; });
      }
      var activeCat = 'appearance';
      show('appearance');
      body.addEventListener('click', function (e) {
        var row = e.target.closest('.side-row[data-cat]');
        if (row) { activeCat = row.dataset.cat; show(activeCat); return; }
        var netBtn = e.target.closest('[data-net]');
        if (netBtn) {
          var na = netBtn.dataset.net;
          if (na === 'refresh') { loadWifi(); return; }
          if (na === 'check') { wifiState.net = { online: undefined }; D.setHTML(main, pane('network')); updateSeg(); checkNet(); return; }
          if (na === 'settings') { ncall('wifiOpenSettings'); return; }
          if (na === 'toggle') {
            // 开关：已连接则断开，未连接则打开系统 WiFi 设置选择网络
            var connectedNow = !!(wifiState.status && wifiState.status.connected);
            if (connectedNow) {
              netBtn.classList.remove('on');
              ncall('wifiDisconnect').then(function (r) {
                D.os.toast('Wi-Fi', r && r.ok ? '已断开 WiFi' : '断开失败', 'network');
                loadWifi();
              });
            } else {
              D.os.toast('Wi-Fi', '已打开 Windows 网络设置，请选择一个网络', 'network');
              ncall('wifiOpenSettings');
            }
            return;
          }
          if (na === 'conn') {
            var ssid = netBtn.dataset.ssid;
            var pwd = null;
            if (ssid) pwd = window.prompt('连接到 ' + ssid + '\n输入网络密码（若已保存过可留空）：', '');
            if (pwd === null) return;
            netBtn.textContent = '连接中…'; netBtn.disabled = true;
            ncall('wifiConnect', ssid, pwd).then(function (r) {
              D.os.toast('网络', r && r.ok ? ('已连接到 ' + ssid) : ('连接失败：' + ((r && r.error) || '未知错误')), 'network');
              loadWifi();
            });
            return;
          }
        }
        var btBtn = e.target.closest('[data-bt]');
        if (btBtn) {
          var ba = btBtn.dataset.bt;
          if (ba === 'refresh') { loadBt(); return; }
          if (ba === 'settings') { ncall('btOpenSettings'); return; }
        }
        var seg = e.target.closest('[data-seg] button');
        if (seg) {
          var key = seg.parentNode.dataset.seg, v = seg.dataset.v;
          if (key === 'theme') D.os.setTheme(v); else { D.os.state.accent = v; D.os.save(); D.os.applySettings(); }
          updateSeg(); return;
        }
        var wp = e.target.closest('[data-wp]');
        if (wp) {
          D.os.setWallpaper(+wp.dataset.wp);
          show('wallpaper');
          return;
        }
        var add = e.target.closest('[data-act="addphoto"]');
        if (add) {
          wpPickerOpen = !wpPickerOpen;
          show('wallpaper');
          return;
        }
        var addFile = e.target.closest('[data-act="addfile"]');
        if (addFile) {
          var finp = q('[data-wpfile]', main);
          if (finp) finp.click();
          return;
        }
        var wpDel = e.target.closest('[data-wpdel]');
        if (wpDel) {
          var did = wpDel.dataset.wpdel;
          D.wallpapers.remove(did).then(function () { if (activeCat === 'wallpaper') show('wallpaper'); });
          return;
        }
        var userWp = e.target.closest('[data-userwp]');
        if (userWp) {
          if (D.os.setWallpaperImage(userWp.dataset.userwp)) show('wallpaper');
          return;
        }
        var local = e.target.closest('[data-localwp]');
        if (local) {
          var gi = +local.dataset.localwp;
          D.os.setCustomWallpaper(GRADS[gi]);
          show('wallpaper');
          return;
        }
        var hwBtn = e.target.closest('[data-hw]');
        if (hwBtn) { loadHardware(); return; }
        var pBtn = e.target.closest('[data-persist]');
        if (pBtn) { loadPersistence(); return; }
        var clBtn = e.target.closest('button[data-cl], .switch[data-cl]');
        if (clBtn) {
          var cla = clBtn.dataset.cl;
          var csNow = (D.cloud && D.cloud.state) ? D.cloud.state() : {};
          var clDone = function (msg) {
            cloudLogin.busy = false;
            cloudLogin.msg = msg || '';
            if (activeCat === 'cloud') show('cloud');
          };
          if (!D.cloud) { clDone('云端模块未加载'); return; }
          if (cla === 'savebase') {
            var inpBase = q('[data-cl="base"]', main);
            try {
              var eff = D.cloud.setBaseUrl(inpBase ? inpBase.value : '');
              clDone(eff ? '云端地址已保存：' + eff : '已清空自定义地址，使用当前页面默认配置');
            } catch (errB) { clDone(errB && errB.message ? errB.message : String(errB)); }
            return;
          }
          if (cla === 'autosync') {
            D.cloud.setAutoSync(!csNow.autoSync);
            cloudLogin.msg = !csNow.autoSync ? '已开启自动同步' : '已关闭自动同步';
            if (activeCat === 'cloud') show('cloud');
            return;
          }
          if (cla === 'login' || cla === 'register') {
            var uEl = q('[data-cl="user"]', main), pEl = q('[data-cl="pass"]', main);
            var cu = uEl ? uEl.value.trim() : '', cp = pEl ? pEl.value : '';
            if (!D.cloud.configured()) { clDone('请先填写并保存数据后端地址'); return; }
            if (!cu || !cp) { clDone('请输入云端账号名和密码'); return; }
            cloudLogin.msg = cla === 'login' ? '正在登录云端…' : '正在注册云端账号…';
            if (activeCat === 'cloud') show('cloud');
            var pr = cla === 'login' ? D.cloud.login(cu, cp) : D.cloud.register(cu, cp);
            pr.then(function (res) {
              var nm = (res && res.user && res.user.username) || cu;
              try { D.store('account', { username: nm, cloud: true }); } catch (e1) { }
              cloudLogin.msg = '云端账号 ' + nm + ' 已连接，正在同步…';
              if (activeCat === 'cloud') show('cloud');
              return D.cloud.syncAfterLogin().then(function (s) {
                var txt = s && s.mode === 'pull' ? '已从云端恢复数据' : '已把本机数据初始化到云端';
                clDone('云端账号 ' + nm + ' 已连接：' + txt);
                if (D.os && D.os.notify) D.os.notify('云端账号', nm + ' · ' + txt);
              });
            }).catch(function (err) { clDone((err && err.message) || '操作失败'); });
            return;
          }
          if (cla === 'push') {
            cloudLogin.msg = '正在上传到云端…';
            if (activeCat === 'cloud') show('cloud');
            D.cloud.push().then(function (s) {
              clDone('上传完成：设置已上传' + (s && s.wallpapersUploaded ? '，新上传 ' + s.wallpapersUploaded + ' 张壁纸' : ''));
            }).catch(function (err) { clDone((err && err.message) || '上传失败'); });
            return;
          }
          if (cla === 'pull') {
            cloudLogin.msg = '正在从云端恢复…';
            if (activeCat === 'cloud') show('cloud');
            D.cloud.pull().then(function (s) {
              var bits = [];
              if (s && s.stateApplied) bits.push('已恢复设置');
              if (s && s.wallpapersAdded) bits.push('恢复 ' + s.wallpapersAdded + ' 张壁纸');
              clDone('恢复完成' + (bits.length ? '：' + bits.join('、') : '：云端没有可恢复的新数据'));
            }).catch(function (err) { clDone((err && err.message) || '恢复失败'); });
            return;
          }
          if (cla === 'logout') {
            var oldName = csNow.username || '';
            D.cloud.logout().then(function () {
              try { D.store('account', oldName ? { username: oldName, offline: true } : null); } catch (e2) { }
              clDone('已退出云端账号，本机数据保留');
            }).catch(function () {
              try { D.store('account', oldName ? { username: oldName, offline: true } : null); } catch (e3) { }
              clDone('已退出云端账号，本机数据保留');
            });
            return;
          }
        }
        var sw = e.target.closest('[data-sw]');
        if (sw) { var k = sw.dataset.sw; s[k] = !s[k]; sw.classList.toggle('on', s[k]); D.os.save(); D.os.applySettings(); return; }
        var act = e.target.closest('[data-act]');
        if (act) {
          var a = act.dataset.act;
          if (a === 'reboot') D.os.reboot();
          if (a === 'lock') D.os.lock();
          if (a === 'logout') D.os.logout();
          if (a === 'recovery') D.os.recovery();
          if (a === 'about') D.os.open('about');
          if (a === 'reset') { D.os.reset(); show('appearance'); D.os.toast('系统设置', '已恢复默认设置，我的图片图库仍然保留', 'gear'); }
        }
      });
      main.addEventListener('change', function (e) {
        var inp = e.target.closest('[data-wpfile]');
        if (!inp) return;
        var files = Array.prototype.slice.call(inp.files || []);
        if (!files.length) return;
        if (wpBusy) { D.os.toast('墙纸', '正在处理上一批图片，请稍候', 'image'); return; }
        wpBusy = true;
        var okCount = 0, failList = [];
        D.os.toast('墙纸', '正在处理 ' + files.length + ' 张图片…', 'image');
        var chain = Promise.resolve();
        files.forEach(function (f) {
          chain = chain.then(function () {
            return D.wallpapers.addFile(f).then(function () { okCount++; })
              .catch(function (err) { failList.push((f.name || '图片') + '：' + (err && err.message ? err.message : err)); });
          });
        });
        chain.then(function () {
          wpBusy = false;
          inp.value = '';
          if (activeCat === 'wallpaper') show('wallpaper');
          if (okCount > 0) D.os.toast('墙纸', '已添加 ' + okCount + ' 张图片' + (failList.length ? '，' + failList.length + ' 张失败' : '') + '，最后一张已设为桌面壁纸', 'wallpaper');
          else if (failList.length) D.os.toast('墙纸', failList[0], 'info');
        });
      });
      main.addEventListener('input', function (e) {
        var r = e.target.closest('[data-range]'); if (!r) return;
        s[r.dataset.range] = +r.value; D.os.save(); D.os.applySettings();
        var d = r.parentNode.querySelector('.sr-d'); if (d) d.textContent = r.value + ' px';
      });
    }
  };

  /* ==========================================================
     Photos
     ========================================================== */
  var photos = {
    id: 'photos', name: '照片', en: 'Photos', icon: 'photos', cat: '媒体', w: 700, h: 480, dock: true,
    render: function () {
      return '<div class="photos"><div class="photos-head">图库 · 12 张照片</div><div class="photo-grid">' +
        GRADS.map(function (g, i) { return '<div class="photo" data-i="' + i + '"><i style="background:' + g + '"></i><b>' + PHOTO_NAMES[i] + '</b></div>'; }).join('') +
        '</div></div>';
    },
    init: function (win) {
      var body = win.body;
      body.addEventListener('click', function (e) {
        var lb = e.target.closest('.lightbox');
        if (lb) { lb.remove(); return; }
        var p = e.target.closest('.photo'); if (!p) return;
        var i = +p.dataset.i;
        var el = document.createElement('div');
        el.className = 'lightbox';
        D.setHTML(el, '<div class="lb-img" style="background:' + GRADS[i] + '"></div><div class="lb-txt">' + PHOTO_NAMES[i] + ' · 照片 ' + (i + 1) + ' / 12 · 点击任意处关闭</div>');
        body.appendChild(el);
      });
    }
  };

  /* ==========================================================
     Music
     ========================================================== */
  var TRACKS = [
    { n: '午夜漫游', a: 'dsh Studio', d: '3:42', g: 'linear-gradient(135deg,#2b3a8f,#b06fae)' },
    { n: '橙光', a: 'Sunset Club', d: '4:08', g: 'linear-gradient(135deg,#f09358,#c05a5a)' },
    { n: '云端', a: 'Aerial', d: '2:56', g: 'linear-gradient(135deg,#5ac8fa,#0a5fe0)' },
    { n: '玻璃海', a: 'Blue Hour', d: '5:21', g: 'linear-gradient(135deg,#43cea2,#185a9d)' },
    { n: '像素雨', a: 'Lo-Fi Lab', d: '3:15', g: 'linear-gradient(135deg,#8e2de2,#4a00e0)' },
    { n: '晚风', a: 'dsh Studio', d: '4:33', g: 'linear-gradient(135deg,#ff6e7f,#bfe9ff)' }
  ];

  /* ---------- Built-in Web Audio synthesizer ----------
     Every track is generated live from notes — no audio files, no network,
     so it works offline, under file:// and inside the Firefox extension. */
  var SCALE_MIN = [0, 2, 3, 5, 7, 8, 10];
  var SCALE_MAJ = [0, 2, 4, 5, 7, 9, 11];
  /* melody steps: [step within 4 bars (16ths), scale degree, length in 16ths] */
  var MEL1 = [
    [0, 0, 4], [4, 2, 2], [6, 3, 2], [8, 4, 4], [12, 3, 2], [14, 2, 2],
    [16, 1, 4], [20, 3, 2], [22, 4, 2], [24, 5, 4], [28, 4, 2], [30, 3, 2],
    [32, 2, 4], [36, 4, 2], [38, 5, 2], [40, 6, 4], [44, 5, 2], [46, 4, 2],
    [48, 3, 4], [52, 2, 2], [54, 1, 2], [56, 0, 4], [60, 2, 2], [62, 3, 2]
  ];
  var MEL2 = [
    [0, 4, 2], [2, 3, 2], [4, 2, 4], [8, 1, 2], [10, 2, 2], [12, 3, 4],
    [16, 5, 2], [18, 4, 2], [20, 3, 4], [24, 2, 2], [26, 1, 2], [28, 0, 4],
    [32, 3, 2], [34, 4, 2], [36, 5, 4], [40, 6, 2], [42, 5, 2], [44, 4, 4],
    [48, 2, 2], [50, 3, 2], [52, 4, 4], [56, 5, 2], [58, 4, 2], [60, 2, 4]
  ];
  var MEL3 = [
    [0, 0, 6], [6, 2, 2], [8, 3, 4], [12, 4, 2], [14, 3, 2], [16, 2, 6],
    [22, 4, 2], [24, 5, 4], [28, 6, 2], [30, 5, 2], [32, 4, 6], [38, 3, 2],
    [40, 2, 4], [44, 1, 2], [46, 2, 2], [48, 3, 6], [54, 5, 2], [56, 4, 4], [60, 2, 4]
  ];
  var SONGS = [
    { bpm: 82,  root: 57, scale: SCALE_MIN, minor: true,  wave: 'triangle', drums: true,  chords: [0, -4, -7, -5], mel: MEL1 },
    { bpm: 104, root: 60, scale: SCALE_MAJ, minor: false, wave: 'square',   drums: true,  chords: [0, 5, 7, 5],   mel: MEL2 },
    { bpm: 72,  root: 65, scale: SCALE_MAJ, minor: false, wave: 'sine',     drums: false, chords: [0, -5, -7, -3], mel: MEL3 },
    { bpm: 90,  root: 62, scale: SCALE_MIN, minor: true,  wave: 'triangle', drums: true,  chords: [0, -3, -5, -7], mel: MEL1 },
    { bpm: 96,  root: 64, scale: SCALE_MIN, minor: true,  wave: 'square',   drums: true,  chords: [0, -4, -2, -5], mel: MEL2 },
    { bpm: 86,  root: 55, scale: SCALE_MAJ, minor: false, wave: 'sine',     drums: true,  chords: [0, 5, 3, -2],   mel: MEL3 }
  ];

  var Synth = (function () {
    var ctx = null, master = null, noise = null, timer = null;
    var active = null, paused = null, level = 0.6;

    function ensure() {
      if (ctx) return ctx;
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC(); } catch (e) { return null; }
      master = ctx.createGain();
      master.gain.value = level * 0.6;
      master.connect(ctx.destination);
      var len = Math.floor(ctx.sampleRate * 1);
      noise = ctx.createBuffer(1, len, ctx.sampleRate);
      var data = noise.getChannelData(0);
      for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      return ctx;
    }
    function hz(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }
    function tone(freq, t, dur, type, vol, attack, release) {
      if (!ctx || !master) return;
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + (attack || 0.02));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur + (release || 0.12));
      o.connect(g); g.connect(master);
      o.start(t); o.stop(t + dur + (release || 0.12) + 0.02);
      o.onended = function () { try { o.disconnect(); g.disconnect(); } catch (e) {} };
    }
    function drum(kind, t) {
      if (!ctx || !master || !noise) return;
      if (kind === 'h') {
        var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        s.buffer = noise; f.type = 'highpass'; f.frequency.value = 7200;
        g.gain.setValueAtTime(0.07, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
        s.connect(f); f.connect(g); g.connect(master);
        s.start(t); s.stop(t + 0.06);
        s.onended = function () { try { s.disconnect(); f.disconnect(); g.disconnect(); } catch (e) {} };
      } else if (kind === 'k') {
        var o = ctx.createOscillator(), g2 = ctx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(150, t);
        o.frequency.exponentialRampToValueAtTime(48, t + 0.11);
        g2.gain.setValueAtTime(0.34, t);
        g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
        o.connect(g2); g2.connect(master);
        o.start(t); o.stop(t + 0.18);
        o.onended = function () { try { o.disconnect(); g2.disconnect(); } catch (e) {} };
      } else {
        var s2 = ctx.createBufferSource(), f2 = ctx.createBiquadFilter(), g3 = ctx.createGain();
        s2.buffer = noise; f2.type = 'bandpass'; f2.frequency.value = 1800; f2.Q.value = 0.8;
        g3.gain.setValueAtTime(0.18, t);
        g3.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
        s2.connect(f2); f2.connect(g3); g3.connect(master);
        s2.start(t); s2.stop(t + 0.15);
        s2.onended = function () { try { s2.disconnect(); f2.disconnect(); g3.disconnect(); } catch (e) {} };
      }
    }
    function schedule(a, step, t) {
      var song = a.song, beat = 60 / song.bpm, six = beat / 4;
      var chordRoot = song.root + song.chords[Math.floor(step / 16) % song.chords.length];
      var third = song.minor ? 3 : 4;
      if (step % 16 === 0) {
        [0, third, 7, song.minor ? 10 : 11].forEach(function (off, i) {
          tone(hz(chordRoot + off), t, beat * 3.2, 'sine', 0.032 - i * 0.004, 0.35, 0.7);
        });
      }
      if (step % 8 === 0) tone(hz(chordRoot - 24), t, beat * 1.3, 'triangle', 0.15, 0.01, 0.22);
      else if (step % 8 === 6) tone(hz(chordRoot - 17), t, beat * 0.4, 'triangle', 0.08, 0.01, 0.12);
      for (var i = 0; i < song.mel.length; i++) {
        if (song.mel[i][0] !== step) continue;
        var deg = song.mel[i][1], len = song.scale.length;
        var semi = song.scale[deg % len] + 12 * Math.floor(deg / len);
        tone(hz(song.root + 12 + semi), t, song.mel[i][2] * six * 0.92,
          song.wave, song.wave === 'square' ? 0.075 : 0.13, 0.015, 0.1);
      }
      if (song.drums) {
        if (step % 16 === 0 || step % 16 === 10) drum('k', t);
        if (step % 16 === 4 || step % 16 === 12) drum('s', t);
        if (step % 2 === 0) drum('h', t);
      }
    }
    function tick() {
      if (!active || !ctx) return;
      while (active.nextTime < ctx.currentTime + 0.2) {
        schedule(active, active.step, active.nextTime);
        active.nextTime += (60 / active.song.bpm) / 4;
        active.step = (active.step + 1) % 64;
      }
    }
    return {
      supported: function () { return !!(window.AudioContext || window.webkitAudioContext); },
      play: function (song) {
        if (!ensure()) return false;
        if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
        master.gain.setTargetAtTime(level * 0.6, ctx.currentTime, 0.05);
        if (active && active.song === song) return true;
        var from = (paused && paused.song === song) ? paused.step : 0;
        active = { song: song, nextTime: ctx.currentTime + 0.06, step: from };
        paused = null;
        if (!timer) timer = setInterval(tick, 25);
        return true;
      },
      pause: function () {
        if (active) paused = { song: active.song, step: active.step };
        active = null;
        if (ctx && master) master.gain.setTargetAtTime(0, ctx.currentTime, 0.04);
        if (timer) { clearInterval(timer); timer = null; }
      },
      volume: function (v) {
        level = Math.max(0, Math.min(1, v));
        if (ctx && master && active) master.gain.setTargetAtTime(level * 0.6, ctx.currentTime, 0.05);
      },
      playing: function () { return !!active; }
    };
  })();

  var VIEWS = {
    recent:  { title: '最近添加', icon: 'music',   list: function () { return TRACKS.map(function (_, i) { return i; }); } },
    favs:    { title: '喜欢的歌曲', icon: 'heart',   list: function (f) { return f; } },
    radio:   { title: '深夜电台', icon: 'sparkles', list: function () { return [0, 2, 3, 5]; } },
    focus:   { title: '专注时刻', icon: 'sparkles', list: function () { return [2, 3, 5]; } }
  };
  var music = {
    id: 'music', name: '音乐', en: 'Music', icon: 'music', cat: '媒体', w: 668, h: 468, dock: true,
    render: function () {
      return '<div class="music"><div class="music-body"><div class="music-side">' +
        '<div class="side-group">资料库</div>' +
        '<div class="side-row active" data-view="recent">' + D.icon('music') + '最近添加</div>' +
        '<div class="side-row" data-view="favs">' + D.icon('heart') + '喜欢的歌曲</div>' +
        '<div class="side-group">播放列表</div>' +
        '<div class="side-row" data-view="radio">' + D.icon('sparkles') + '深夜电台</div>' +
        '<div class="side-row" data-view="focus">' + D.icon('sparkles') + '专注时刻</div>' +
        '<div class="side-count" data-count></div></div>' +
        '<div class="music-list"><div class="music-list-head">' +
        '<b data-listtitle>最近添加</b><span data-sound class="music-sound">♪ 点击播放，纯合成音乐</span>' +
        '<div class="music-search">' + D.icon('search') + '<input type="text" data-search placeholder="搜索歌曲或艺人" aria-label="搜索歌曲"></div>' +
        '</div><div data-rows></div><div class="music-empty hidden" data-empty>这里还没有歌曲 ♡<br><span>点亮歌曲右边的爱心就能收藏到这里</span></div></div></div>' +
        '<div class="music-player"><div class="mp-art" data-art style="background:' + TRACKS[0].g + '"></div>' +
        '<div class="mp-info"><b data-title>' + TRACKS[0].n + '</b><small data-artist>' + TRACKS[0].a + '</small></div>' +
        '<div class="mp-controls"><div class="mp-buttons">' +
        '<button data-mp="shuffle" title="随机播放">' + D.icon('shuffle') + '</button>' +
        '<button data-mp="prev">' + D.icon('prev') + '</button>' +
        '<button class="play" data-mp="play">' + D.icon('play') + '</button>' +
        '<button data-mp="next">' + D.icon('next') + '</button>' +
        '<button data-mp="repeat" title="循环模式">' + D.icon('repeat') + '</button></div>' +
        '<div class="mp-progress" data-seek><span data-prog></span></div></div>' +
        '<div class="mp-extra"><div class="mp-time" data-time>0:00 / ' + TRACKS[0].d + '</div>' +
        '<div class="mp-vol">' + D.icon('volume') +
        '<input type="range" min="0" max="100" value="60" data-vol aria-label="音量"></div></div>' +
        '<button class="mp-like" data-mp="like" title="喜欢">' + D.icon('heart') + '</button></div></div>';
    },
    init: function (win) {
      var body = win.body;
      var cur = 0, playing = false, sec = 0, timer;
      var canPlay = Synth.supported();
      var favs = store('music.favs') || [];
      var shuffleOn = store('music.shuffle') === true;
      var mode = store('music.mode') || 'sequence'; // sequence | loop | one
      var view = 'recent', query = '';
      var order = []; // current playable order (indices into TRACKS)

      function total(i) { var p = TRACKS[i].d.split(':'); return +p[0] * 60 + +p[1]; }
      function fmt(n) { return Math.floor(n / 60) + ':' + pad(Math.floor(n % 60)); }
      function shuffleArray(a) {
        var r = a.slice();
        for (var i = r.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = r[i]; r[i] = r[j]; r[j] = t; }
        return r;
      }
      function buildOrder() {
        var base = VIEWS[view].list(favs);
        if (query) {
          var q2 = query.toLowerCase();
          base = base.filter(function (i) {
            return TRACKS[i].n.toLowerCase().indexOf(q2) >= 0 || TRACKS[i].a.toLowerCase().indexOf(q2) >= 0;
          });
        }
        order = shuffleOn && base.length > 1 ? shuffleArray(base) : base;
      }
      function currentList() { return order; }
      function posInList() { return order.indexOf(cur); }
      function isFav(i) { return favs.indexOf(i) >= 0; }

      function drawList() {
        buildOrder();
        q('[data-listtitle]', body).textContent = VIEWS[view].title;
        qa('[data-view]', body).forEach(function (r) { r.classList.toggle('active', r.dataset.view === view); });
        var cnt = q('[data-count]', body);
        if (cnt) cnt.textContent = TRACKS.length + ' 首歌曲 · ' + favs.length + ' 首已收藏';
        var rows = order.map(function (i, n) {
          var t = TRACKS[i];
          return '<div class="music-row' + (i === cur ? ' active' : '') + '" data-i="' + i + '">' +
            '<div class="mr-num">' + (n + 1) + '</div>' +
            '<div class="mr-art" style="background:' + t.g + '"></div>' +
            '<div class="mr-name">' + esc(t.n) + '<div style="font-size:10px;color:var(--text-3);font-weight:400">' + esc(t.a) + '</div></div>' +
            '<button class="mr-like' + (isFav(i) ? ' on' : '') + '" data-like="' + i + '" title="喜欢">' + D.icon(isFav(i) ? 'heartFill' : 'heart') + '</button>' +
            '<div class="mr-dur">' + t.d + '</div></div>';
        }).join('');
        // rows are generated locally, D.setHTML keeps the linter happy
        D.setHTML(q('[data-rows]', body), rows);
        q('[data-empty]', body).classList.toggle('hidden', order.length > 0);
      }
      function renderPlayer() {
        var t = TRACKS[cur];
        q('[data-art]', body).style.background = t.g;
        q('[data-title]', body).textContent = t.n;
        q('[data-artist]', body).textContent = t.a;
        q('[data-time]', body).textContent = fmt(sec) + ' / ' + t.d;
        q('[data-prog]', body).style.width = (sec / total(cur) * 100) + '%';
        D.setHTML(q('[data-mp="play"]', body), D.icon(playing ? 'pause' : 'play'));
        D.setHTML(q('[data-mp="shuffle"]', body), D.icon('shuffle'));
        q('[data-mp="shuffle"]', body).classList.toggle('on', shuffleOn);
        D.setHTML(q('[data-mp="repeat"]', body), D.icon(mode === 'one' ? 'repeatOne' : 'repeat'));
        q('[data-mp="repeat"]', body).classList.toggle('on', mode !== 'sequence');
        q('[data-mp="repeat"]', body).title = mode === 'one' ? '单曲循环' : (mode === 'loop' ? '列表循环' : '循环模式');
        var like = q('[data-mp="like"]', body);
        D.setHTML(like, D.icon(isFav(cur) ? 'heartFill' : 'heart'));
        like.classList.toggle('on', isFav(cur));
        var hint = q('[data-sound]', body);
        if (hint) hint.textContent = !canPlay ? '此浏览器不支持音频' : (playing ? '♪ 正在播放 · 纯合成音乐' : '♪ 点击播放，纯合成音乐');
      }
      function render() { drawList(); renderPlayer(); }
      function start() { if (canPlay) playing = Synth.play(SONGS[cur]); }
      function stop() { Synth.pause(); playing = false; }
      function advance(dir) {
        var list = currentList(), p = posInList();
        if (!list.length) return;
        var next;
        if (p < 0) next = list[0];
        else next = list[(p + dir + list.length) % list.length];
        cur = next; sec = 0; Synth.pause(); start(); render();
      }
      function select(i) { cur = i; sec = 0; Synth.pause(); start(); render(); }
      function toggleFav(i) {
        var at = favs.indexOf(i);
        if (at >= 0) favs.splice(at, 1); else favs.push(i);
        store('music.favs', favs);
        render();
      }
      function tick() {
        if (!playing) return;
        sec++;
        if (sec >= total(cur)) {
          if (mode === 'one') { sec = 0; Synth.pause(); start(); renderPlayer(); return; }
          var list = currentList(), p = posInList();
          if (mode === 'sequence' && p >= list.length - 1) { sec = total(cur); stop(); renderPlayer(); return; }
          advance(1); return;
        }
        renderPlayer();
      }
      timer = setInterval(tick, 1000);
      win.onClose = function () { clearInterval(timer); Synth.pause(); };

      body.addEventListener('click', function (e) {
        var likeBtn = e.target.closest('[data-like]');
        if (likeBtn) { toggleFav(+likeBtn.dataset.like); return; }
        var nav = e.target.closest('[data-view]');
        if (nav) { view = nav.dataset.view; query = ''; var s = q('[data-search]', body); if (s) s.value = ''; render(); return; }
        var row = e.target.closest('.music-row');
        if (row) { select(+row.dataset.i); return; }
        var b = e.target.closest('[data-mp]'); if (!b) return;
        var a = b.dataset.mp;
        if (a === 'play') { if (playing) stop(); else start(); }
        else if (a === 'next') advance(1);
        else if (a === 'prev') { if (sec > 3) { sec = 0; Synth.pause(); start(); } else advance(-1); }
        else if (a === 'like') toggleFav(cur);
        else if (a === 'shuffle') { shuffleOn = !shuffleOn; store('music.shuffle', shuffleOn); buildOrder(); render(); }
        else if (a === 'repeat') { mode = mode === 'sequence' ? 'loop' : (mode === 'loop' ? 'one' : 'sequence'); store('music.mode', mode); render(); }
        renderPlayer();
      });
      var vol = q('[data-vol]', body);
      if (vol) vol.addEventListener('input', function () { Synth.volume(+this.value / 100); });
      var search = q('[data-search]', body);
      if (search) search.addEventListener('input', function () { query = this.value.trim(); drawList(); });
      var seek = q('[data-seek]', body);
      if (seek) seek.addEventListener('click', function (e) {
        var r = seek.getBoundingClientRect();
        sec = Math.max(0, Math.min(total(cur) - 1, Math.round((e.clientX - r.left) / r.width * total(cur))));
        Synth.pause(); start(); renderPlayer();
      });
      buildOrder();
      render();
    }
  };

  /* ==========================================================
     Calendar
     ========================================================== */
  var calendar = {
    id: 'calendar', name: '日历', en: 'Calendar', icon: 'calendar', cat: '效率', w: 560, h: 440,
    render: function () {
      return '<div class="calendar"><div class="cal-head">' +
        '<div style="display:flex;gap:8px"><button class="fb-btn" data-cal="prev">' + D.icon('chevronL') + '</button>' +
        '<button class="fb-btn" data-cal="next">' + D.icon('chevronR') + '</button></div>' +
        '<b data-title></b><button class="btn" data-cal="today">今天</button></div>' +
        '<div class="cal-grid" data-grid></div></div>';
    },
    init: function (win) {
      var body = win.body, d = new Date(), y = d.getFullYear(), m = d.getMonth();
      var today = new Date();
      function draw() {
        q('[data-title]', body).textContent = y + ' 年 ' + (m + 1) + ' 月';
        var first = new Date(y, m, 1).getDay(), days = new Date(y, m + 1, 0).getDate(), prevDays = new Date(y, m, 0).getDate();
        var html = ['日', '一', '二', '三', '四', '五', '六'].map(function (w) { return '<div class="cal-wd">' + w + '</div>'; }).join('');
        for (var i = 0; i < 42; i++) {
          var day, other = false;
          if (i < first) { day = prevDays - first + 1 + i; other = true; }
          else if (i >= first + days) { day = i - first - days + 1; other = true; }
          else day = i - first + 1;
          var isToday = !other && y === today.getFullYear() && m === today.getMonth() && day === today.getDate();
          var ev = !other && [3, 9, 14, 20, 26, 30].indexOf(day) >= 0 ? '<div class="ev"></div>' : '';
          html += '<div class="cal-day ' + (other ? 'other ' : '') + (isToday ? 'today' : '') + '">' + day + ev + '</div>';
        }
        D.setHTML(q('[data-grid]', body), html);
      }
      body.addEventListener('click', function (e) {
        var b = e.target.closest('[data-cal]'); if (!b) return;
        var a = b.dataset.cal;
        if (a === 'prev') { m--; if (m < 0) { m = 11; y--; } }
        if (a === 'next') { m++; if (m > 11) { m = 0; y++; } }
        if (a === 'today') { y = today.getFullYear(); m = today.getMonth(); }
        draw();
      });
      draw();
    }
  };

  /* ==========================================================
     TextEdit
     ========================================================== */
  var textedit = {
    id: 'textedit', name: '文本编辑', en: 'TextEdit', icon: 'textedit', cat: '效率', w: 560, h: 420,
    render: function (win) {
      var o = win.opts || {};
      var c = o.content !== undefined ? o.content : (store('textedit') || '在这里随便写点什么吧…\n\n这是一个可以编辑的文本区域，内容会自动保存在本机浏览器里。');
      return '<div class="textedit"><div class="te-bar">' +
        '<button class="btn" data-te="clear">' + D.icon('trash') + ' 清空</button>' +
        '<button class="btn" data-te="save">' + D.icon('save') + ' 保存</button>' +
        '<span style="flex:1"></span><span style="font-size:11px;color:var(--text-3)">' + esc(o.title || '未命名') + '</span>' +
        '</div><div class="te-area" contenteditable="true" spellcheck="false" data-area>' + esc(c) + '</div>' +
        '<div class="te-status" data-status></div></div>';
    },
    init: function (win) {
      var body = win.body, area = q('[data-area]', body), st = q('[data-status]', body), fileMode = !!(win.opts && win.opts.fileMode);
      function count() { st.textContent = area.textContent.length + ' 个字符 · ' + area.textContent.split('\n').length + ' 行'; }
      area.addEventListener('input', function () { count(); if (!fileMode) store('textedit', area.textContent); });
      body.addEventListener('click', function (e) {
        var b = e.target.closest('[data-te]'); if (!b) return;
        if (b.dataset.te === 'clear') { area.textContent = ''; count(); if (!fileMode) store('textedit', ''); }
        if (b.dataset.te === 'save') { if (!fileMode) store('textedit', area.textContent); D.os.toast('文本编辑', '内容已保存', 'save'); }
      });
      count();
    }
  };

  /* ==========================================================
     About This Mac / Trash / Launchpad (special)
     ========================================================== */
  var about = {
    id: 'about', name: '关于本机', en: 'About This Mac', icon: 'about', cat: '系统', w: 440, h: 480,
    render: function () {
      return '<div class="about-mac"><div class="about-card">' +
        '<div class="ac-logo">' + D.logo('#0a84ff') + '</div><h1>dsh OS</h1>' +
        '<div class="ac-ver">版本 1.0.8 · <span data-ab-edition>Web Edition</span></div>' +
        '<div class="about-specs">' +
        '<div class="spec-row"><span>芯片</span><b data-ab-cpu>dsh Engine</b></div>' +
        '<div class="spec-row"><span>内存</span><b data-ab-mem>Browser Runtime</b></div>' +
        '<div class="spec-row"><span>启动磁盘</span><b data-ab-disk>Macintosh HD</b></div>' +
        '<div class="spec-row"><span>显示屏</span><b>' + screen.width + ' × ' + screen.height + '</b></div>' +
        '<div class="spec-row"><span>内核</span><b data-ab-kernel>—</b></div>' +
        '<div class="spec-row"><span>构建</span><b>2026.11</b></div></div>' +
        '<div style="display:flex;gap:8px;justify-content:center">' +
        '<button class="btn primary" data-ab="settings">系统设置…</button>' +
        '<button class="btn" data-ab="report">' + D.icon('info') + ' 更多信息</button></div>' +
        '</div></div>';
    },
    init: function (win) {
      function fill(r) {
        if (!r || !r.ok) return;
        if (r.platform === 'linux') {
          var e1 = win.body.querySelector('[data-ab-edition]'); if (e1) e1.textContent = 'Linux Live Edition';
        }
        if (r.cpu) {
          var e2 = win.body.querySelector('[data-ab-cpu]');
          if (e2) e2.textContent = r.cpu + (r.cores ? ' · ' + r.cores + ' 核' : '');
        }
        if (r.memTotalMB) {
          var e3 = win.body.querySelector('[data-ab-mem]');
          if (e3) e3.textContent = (r.memTotalMB / 1024).toFixed(1) + ' GB · 可用 ' + (r.memAvailMB / 1024).toFixed(1) + ' GB';
        }
        if (r.diskTotalGB) {
          var e4 = win.body.querySelector('[data-ab-disk]');
          if (e4) e4.textContent = (r.live ? 'Live ISO · ' : '') + r.diskTotalGB + ' GB（可用 ' + r.diskFreeGB + ' GB）';
        }
        if (r.kernel) {
          var e5 = win.body.querySelector('[data-ab-kernel]');
          if (e5) e5.textContent = r.kernel + (r.distro ? ' · ' + r.distro : '');
        }
      }
      if (D.sysInfo) fill(D.sysInfo);
      else if (window.dshNative && window.dshNative.call) {
        window.dshNative.call('sysInfo').then(function (r) {
          if (r && r.ok) { D.sysInfo = r; }
          fill(r);
        }).catch(function () { });
      }
      win.body.addEventListener('click', function (e) {
        var b = e.target.closest('[data-ab]'); if (!b) return;
        if (b.dataset.ab === 'settings') D.os.open('settings');
        else D.os.toast('dsh OS', '全部由 HTML / CSS / JavaScript 手工打造，零依赖。', 'sparkles');
      });
    }
  };

  var trash = {
    id: 'trash', name: '废纸篓', en: 'Trash', icon: 'trash', cat: '系统', w: 460, h: 340, dockRight: true,
    render: function () {
      return '<div class="trash-view"><div class="finder-bar"><div class="fb-path">废纸篓</div>' +
        '<button class="btn" data-tr="empty">' + D.icon('trash') + ' 清空</button></div>' +
        '<div class="trash-empty" data-empty>' + D.appIcon('trash') + '<div>废纸篓是空的</div>' +
        '<div style="font-size:11px">拖到这里的东⻄会出现在这里</div></div></div>';
    },
    init: function (win) {
      win.body.addEventListener('click', function (e) {
        if (e.target.closest('[data-tr="empty"]')) {
          D.setHTML(q('[data-empty]', win.body), D.appIcon('trash') + '<div>废纸篓是空的</div>');
          D.os.toast('废纸篓', '废纸篓已清空', 'trash');
        }
      });
    }
  };

  var launchpad = {
    id: 'launchpad', name: '启动台', en: 'Launchpad', icon: 'launchpad', cat: '系统', special: true, dock: true,
    render: function () { return ''; }, init: function () { }
  };

  D.apps = [finder, launchpad, safari, notes, terminal, calculator, settings, photos, music, calendar, textedit, about, trash];
  D.appById = {};
  D.apps.forEach(function (a) { D.appById[a.id] = a; });
  D.store = store;
  D.esc = esc;
})(window.DSH);
