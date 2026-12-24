/* ============================================================
   dsh OS — Inline SVG icon library (no external assets)
   ============================================================ */
window.DSH = window.DSH || {};
(function (D) {
  'use strict';

  var seq = 0;
  function uid() { return 'dsg' + (++seq); }

  /* Safe HTML rendering: parse locally generated markup with DOMParser,
     then swap in real DOM nodes. No raw HTML string injection. */
  function fragment(html) {
    var doc = new DOMParser().parseFromString('<template>' + String(html) + '</template>', 'text/html');
    var tpl = doc.querySelector('template');
    return tpl ? tpl.content : document.createDocumentFragment();
  }
  D.setHTML = function (el, html) {
    if (!el) return;
    el.replaceChildren(fragment(html).cloneNode(true));
  };
  D.appendHTML = function (el, html) {
    if (!el) return;
    el.appendChild(fragment(html).cloneNode(true));
  };

  /* ---------- 24x24 line icons (currentColor) ---------- */
  var L = {
    wifi: '<path d="M2 8.8a15 15 0 0 1 20 0"/><path d="M5 12.3a10.5 10.5 0 0 1 14 0"/><path d="M8.5 15.8a5.5 5.5 0 0 1 7 0"/><circle cx="12" cy="19" r="1.1" fill="currentColor" stroke="none"/>',
    battery: '<rect x="2" y="7" width="18" height="10" rx="2.5"/><rect x="4" y="9" width="13" height="6" rx="1" fill="currentColor" stroke="none"/><path d="M22 10.5v3"/>',
    bluetooth: '<path d="M7 7l10 10-5 4V3l5 4L7 17"/>',
    search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/>',
    control: '<path d="M6 4v16M12 4v16M18 4v16"/><circle cx="6" cy="9" r="2.1" fill="currentColor" stroke="none"/><circle cx="12" cy="15" r="2.1" fill="currentColor" stroke="none"/><circle cx="18" cy="8.5" r="2.1" fill="currentColor" stroke="none"/>',
    bell: '<path d="M18 9a6 6 0 1 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/>',
    chevronL: '<path d="M15 5l-7 7 7 7"/>',
    chevronR: '<path d="M9 5l7 7-7 7"/>',
    chevronD: '<path d="M5 9l7 7 7-7"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    home: '<path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    download: '<path d="M12 3v12m0 0l-4-4m4 4l4-4"/><path d="M4 17v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>',
    doc: '<path d="M6 2h8l4 4v16H6z"/><path d="M14 2v4h4"/><path d="M9 12h6M9 16h6"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9" r="1.6"/><path d="M4 18l5-5 3.5 3.5L16 13l4 5"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/><path d="M10 11v6M14 11v6"/>',
    gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    compass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
    note: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
    terminal: '<rect x="2.5" y="4" width="19" height="16" rx="2"/><path d="M6.5 9l3 3-3 3M12 15h5"/>',
    calculator: '<rect x="4" y="2.5" width="16" height="19" rx="2"/><path d="M7 6h10v3H7z"/><path d="M8 12h.01M12 12h.01M16 12h.01M8 16h.01M12 16h.01M16 16h.01M8 19h.01M12 19h.01M16 19h.01" stroke-width="2.5"/>',
    music: '<circle cx="7" cy="18" r="3"/><circle cx="17" cy="16" r="3"/><path d="M10 18V6l10-2v12"/><path d="M10 8l10-2"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    edit: '<path d="M4 20h4L20 8l-4-4L4 16z"/><path d="M14 6l4 4"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.5h.01" stroke-width="2"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/>',
    moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/>',
    display: '<rect x="2.5" y="3.5" width="19" height="13" rx="2"/><path d="M8 20h8M12 16.5V20"/>',
    wallpaper: '<rect x="2.5" y="4" width="19" height="16" rx="2"/><circle cx="8" cy="9" r="1.8"/><path d="M3 17l5-5 4 4 3-3 6 6"/>',
    volume: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 9a4 4 0 0 1 0 6M19 6.5a7.5 7.5 0 0 1 0 11"/>',
    brightness: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M19.1 4.9l-1.8 1.8M6.7 17.3l-1.8 1.8"/>',
    power: '<path d="M12 3v9"/><path d="M6.3 6.3a8 8 0 1 0 11.4 0"/>',
    lock: '<rect x="4.5" y="10" width="15" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
    restart: '<path d="M20 12a8 8 0 1 1-2.4-5.7"/><path d="M20 4v5h-5"/>',
    play: '<path d="M7 4.5l12 7.5-12 7.5z" fill="currentColor" stroke="none"/>',
    pause: '<rect x="6" y="4.5" width="4" height="15" rx="1" fill="currentColor" stroke="none"/><rect x="14" y="4.5" width="4" height="15" rx="1" fill="currentColor" stroke="none"/>',
    prev: '<path d="M6 5v14M19 5L9 12l10 7z" fill="currentColor" stroke="none"/>',
    next: '<path d="M18 5v14M5 5l10 7-10 7z" fill="currentColor" stroke="none"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
    bellOff: '<path d="M18 9a6 6 0 0 0-9.5-4.9M6 9c0 7-3 7-3 9h14"/><path d="M10 21h4M3 3l18 18"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    forward: '<path d="M9 5l7 7-7 7"/>',
    refresh: '<path d="M20 12a8 8 0 1 1-2.4-5.7"/><path d="M20 4v5h-5"/>',
    more: '<circle cx="5" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.4" fill="currentColor" stroke="none"/>',
    sidebar: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
    maximize: '<path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5"/>',
    minimize: '<path d="M5 12h14"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"/>',
    command: '<path d="M9 6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3z"/>',
    heart: '<path d="M12 20s-8-4.7-8-10a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.3-8 10-8 10z"/>',
    heartFill: '<path d="M12 20s-8-4.7-8-10a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.3-8 10-8 10z" fill="currentColor" stroke="none"/>',
    shuffle: '<path d="M17 3h4v4M21 3l-5 5M17 21h4v-4M21 21l-5-5M3 6h3c5 0 5 12 10 12h3M3 18h3c1.7 0 2.9-1.4 4-3.3"/>',
    repeat: '<path d="M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3"/>',
    repeatOne: '<path d="M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3"/><text x="12" y="15" text-anchor="middle" font-size="8" fill="currentColor" stroke="none" font-family="sans-serif">1</text>',
    cloud: '<path d="M6.5 19a4.5 4.5 0 0 1-.4-9A6 6 0 0 1 17.8 9 4.5 4.5 0 0 1 17.5 19z"/>',
    drive: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M3 14h18"/><circle cx="17" cy="16.5" r=".8" fill="currentColor"/>',
    network: '<circle cx="12" cy="5" r="2"/><circle cx="5" cy="19" r="2"/><circle cx="19" cy="19" r="2"/><path d="M12 7v4M12 11L5 17M12 11l7 6"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    sparkles: '<path d="M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
    eye: '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="2.8"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    save: '<path d="M4 3h13l3 3v15H4z"/><path d="M8 3v6h8V3M8 21v-7h8v7"/>',
    sliders: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
    appstore: '<path d="M5 9l3-4 3 4M11 9l3-4 3 4"/><path d="M4 11h16l-1.5 9h-13z"/><path d="M8 15h8"/>'
  };

  /* ---------- dsh menu-bar brand mark (monochrome, follows the theme) ----------
     A flowing open arc inspired by the rounded Apple-style curve, with a small
     satellite dot at the opening — completely original, no bitmap assets. */
  D.brandMark = function () {
    return '<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" fill="none" ' +
      'stroke="currentColor" stroke-linecap="round">' +
      '<path d="M19.6 7.6A8.8 8.8 0 1 1 12 3.2" stroke-width="3.1"/>' +
      '<circle cx="17.4" cy="4.5" r="1.5" fill="currentColor" stroke="none"/>' +
      '</svg>';
  };

  D.icon = function (name) {
    var body = L[name] || L.info;
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + body + '</svg>';
  };

  /* ---------- dsh brand logo (large) ---------- */
  D.logo = function (color) {
    var c = color || '#fff';
    return '<svg viewBox="0 0 128 128" xmlns="http://www.w3.org/2000/svg" fill="none" ' +
      'stroke="' + c + '" stroke-linecap="round">' +
      '<path d="M110 44A46 46 0 1 0 64 18" stroke-width="15"/>' +
      '<circle cx="96" cy="24" r="8" fill="' + c + '" stroke="none"/></svg>';
  };

  /* ---------- App icons (64x64 rounded-square) ---------- */
  function wrap(stops, inner) {
    var id = uid(), gloss = uid();
    return '<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">' +
      '<defs>' +
      '<linearGradient id="' + id + '" x1="0" y1="0" x2=".85" y2="1">' + stops + '</linearGradient>' +
      '<linearGradient id="' + gloss + '" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#fff" stop-opacity=".3"/><stop offset=".48" stop-color="#fff" stop-opacity=".03"/><stop offset="1" stop-color="#000" stop-opacity=".12"/>' +
      '</linearGradient></defs>' +
      '<rect x="2" y="2" width="60" height="60" rx="14.5" fill="url(#' + id + ')"/>' +
      '<rect x="2" y="2" width="60" height="60" rx="14.5" fill="url(#' + gloss + ')"/>' +
      '<rect x="2.5" y="2.5" width="59" height="59" rx="14" fill="none" stroke="rgba(255,255,255,.5)" stroke-width="1"/>' +
      inner + '</svg>';
  }
  function stops(a, b, c) {
    return '<stop offset="0" stop-color="' + a + '"/>' +
      (c ? '<stop offset=".5" stop-color="' + b + '"/><stop offset="1" stop-color="' + c + '"/>' : '<stop offset="1" stop-color="' + b + '"/>');
  }

  var APP_ICONS = {
    finder: function () {
      /* Original: layered file cards + exploration star (no Apple smile) */
      return wrap(stops('#7b8cff', '#3f4fd8'),
        '<rect x="16" y="13" width="27" height="33" rx="4" fill="#ffffff" opacity=".6" transform="rotate(-9 30 30)"/>' +
        '<rect x="22" y="13" width="27" height="33" rx="4" fill="#ffffff" opacity=".82" transform="rotate(7 35 30)"/>' +
        '<rect x="18" y="15" width="28" height="35" rx="4.5" fill="#ffffff"/>' +
        '<path d="M38 15v7h8" fill="#e6ebff"/>' +
        '<path d="M32 25l2.3 5 5.4.5-4.1 3.5 1.3 5.3L32 36.3l-4.9 3 1.3-5.3-4.1-3.5 5.4-.5z" fill="#5a6ae8"/>' +
        '<path d="M23 45h18M23 47.8h12" stroke="#c9d0f5" stroke-width="1.7" stroke-linecap="round"/>');
    },
    launchpad: function () {
      /* Original: miniature atom / orbit system instead of colored grid */
      var s = '';
      s += '<ellipse cx="32" cy="32" rx="23" ry="9" fill="none" stroke="#ffffff" stroke-width="1.7" opacity=".8" transform="rotate(-25 32 32)"/>';
      s += '<ellipse cx="32" cy="32" rx="23" ry="9" fill="none" stroke="#ffffff" stroke-width="1.7" opacity=".8" transform="rotate(35 32 32)"/>';
      s += '<ellipse cx="32" cy="32" rx="23" ry="9" fill="none" stroke="#ffffff" stroke-width="1.7" opacity=".8" transform="rotate(95 32 32)"/>';
      s += '<circle cx="32" cy="32" r="7" fill="#ffffff"/><circle cx="32" cy="32" r="3.4" fill="#e05fc4"/>';
      s += '<circle cx="53" cy="25" r="2.9" fill="#ffd166"/><circle cx="13" cy="43" r="2.5" fill="#7ef0d0"/><circle cx="33" cy="11" r="2.4" fill="#ffffff"/>';
      return wrap(stops('#8a7bff', '#d76ad8'), s);
    },
    safari: function () {
      /* Original: browser window + globe + go arrow (no compass) */
      return wrap(stops('#4fc3ff', '#1a6fe8'),
        '<rect x="10" y="13" width="44" height="38" rx="6" fill="#f7fbff"/>' +
        '<path d="M10 19a6 6 0 0 1 6-6h32a6 6 0 0 1 6 6v4H10z" fill="#dfeafb"/>' +
        '<circle cx="16" cy="18" r="1.7" fill="#ff6058"/><circle cx="21.5" cy="18" r="1.7" fill="#ffc043"/><circle cx="27" cy="18" r="1.7" fill="#38c76a"/>' +
        '<circle cx="31" cy="38" r="9.5" fill="#5db4f5"/>' +
        '<ellipse cx="31" cy="38" rx="4.3" ry="9.5" fill="none" stroke="#cfeaff" stroke-width="1.1"/>' +
        '<path d="M22 38h18M24 33h14M24 43h14" stroke="#cfeaff" stroke-width="1" fill="none"/>' +
        '<path d="M41 27l8-8M43 19h6v6" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>');
    },
    notes: function () {
      /* Original: checklist note + pencil (no yellow lined pad) */
      var s = '<rect x="12" y="10" width="40" height="44" rx="5" fill="#fff"/>';
      s += '<path d="M12 15a5 5 0 0 1 5-5h30a5 5 0 0 1 5 5v6H12z" fill="#ff9f43"/>';
      var ys = [27, 34, 41, 48];
      for (var i = 0; i < ys.length; i++) {
        s += '<circle cx="19" cy="' + ys[i] + '" r="2" fill="#ff9f43"/>' +
             '<path d="M25 ' + ys[i] + 'h' + (i === 3 ? 17 : 23) + '" stroke="#ffd9b8" stroke-width="2.2" stroke-linecap="round"/>';
      }
      s += '<path d="M38 50l13-13 3 3-13 13-6 1z" fill="#ff6b6b"/>' +
           '<path d="M38 50l3 3-6 1z" fill="#ffd166"/>';
      return wrap(stops('#ffb457', '#ff7a45'), s);
    },
    terminal: function () {
      /* Original: terminal window reimagined in violet, no Apple gray */
      return wrap(stops('#6d6be0', '#2c2a6e'),
        '<rect x="8" y="12" width="48" height="40" rx="6" fill="#1a1938" stroke="#8a88e0" stroke-width="1"/>' +
        '<path d="M8 18a6 6 0 0 1 6-6h36a6 6 0 0 1 6 6v3H8z" fill="#33306e"/>' +
        '<circle cx="15" cy="16" r="1.9" fill="#ff6b8a"/><circle cx="21" cy="16" r="1.9" fill="#ffd166"/><circle cx="27" cy="16" r="1.9" fill="#6ee7a8"/>' +
        '<path d="M17 30l7 6-7 6" fill="none" stroke="#8ef0c0" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<path d="M30 42h12" stroke="#8ef0c0" stroke-width="3.2" stroke-linecap="round"/>');
    },
    calculator: function () {
      /* Original: rounded keypad with big equal key */
      var s = '<rect x="11" y="8" width="42" height="12" rx="3" fill="#241f52"/>' +
        '<text x="47" y="18" text-anchor="end" fill="#c9c4ff" font-size="10" font-family="monospace">1984</text>';
      var i, x, y;
      for (i = 0; i < 16; i++) {
        x = 12 + (i % 4) * 10.5; y = 24 + Math.floor(i / 4) * 8;
        s += '<rect x="' + x.toFixed(1) + '" y="' + y + '" width="9" height="6.6" rx="2" fill="' + (i % 4 === 3 ? '#ff9f43' : (i < 4 ? '#b9b4ee' : '#f0eefc')) + '"/>';
      }
      return wrap(stops('#8d7bef', '#4b3fa8'), s);
    },
    settings: function () {
      /* Original: slider controls instead of Apple gear */
      return wrap(stops('#b9bfc9', '#7a828f'),
        '<rect x="11" y="19" width="42" height="4.5" rx="2.25" fill="#eef1f5"/>' +
        '<circle cx="24" cy="21.25" r="6" fill="#fff" stroke="#9aa3b0" stroke-width="1"/>' +
        '<rect x="11" y="31" width="42" height="4.5" rx="2.25" fill="#eef1f5"/>' +
        '<circle cx="40" cy="33.25" r="6" fill="#fff" stroke="#9aa3b0" stroke-width="1"/>' +
        '<rect x="11" y="43" width="42" height="4.5" rx="2.25" fill="#eef1f5"/>' +
        '<circle cx="30" cy="45.25" r="6" fill="#fff" stroke="#9aa3b0" stroke-width="1"/>');
    },
    photos: function () {
      /* Original: landscape photo instead of Apple color pinwheel */
      return wrap(stops('#ffffff', '#e6eaf0'),
        '<rect x="9" y="12" width="46" height="40" rx="5" fill="#fff" stroke="#d3dae4" stroke-width="1"/>' +
        '<rect x="12" y="15" width="40" height="32" rx="3" fill="#a8e0ff"/>' +
        '<circle cx="41" cy="24" r="5" fill="#ffd166"/>' +
        '<path d="M12 41l11-12 8 8 6-6 15 15v1H12z" fill="#5fc98a"/>' +
        '<path d="M12 44l9-8 7 7 8-6 16 11H12z" fill="#3fa86c"/>');
    },
    music: function () {
      /* Original: vinyl record + sound waves instead of Apple double note */
      return wrap(stops('#ff6b9d', '#e0256a'),
        '<circle cx="27" cy="32" r="18" fill="#1c1030"/>' +
        '<circle cx="27" cy="32" r="14" fill="none" stroke="#5a3a70" stroke-width="1"/>' +
        '<circle cx="27" cy="32" r="10" fill="none" stroke="#5a3a70" stroke-width="1"/>' +
        '<circle cx="27" cy="32" r="6" fill="#ff8fb8"/>' +
        '<circle cx="27" cy="32" r="2" fill="#fff"/>' +
        '<path d="M46 25q6 7 0 14M50 21q10 11 0 22" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>');
    },
    calendar: function () {
      /* Original: rounded date card, no leather binding */
      return wrap(stops('#ffffff', '#e6e9f0'),
        '<rect x="10" y="13" width="44" height="41" rx="6" fill="#fff"/>' +
        '<path d="M10 19a6 6 0 0 1 6-6h32a6 6 0 0 1 6 6v8H10z" fill="#ff5b5b"/>' +
        '<rect x="19" y="9" width="3.5" height="9" rx="1.75" fill="#c9cfd9"/>' +
        '<rect x="41.5" y="9" width="3.5" height="9" rx="1.75" fill="#c9cfd9"/>' +
        '<text x="32" y="48" text-anchor="middle" fill="#26262b" font-size="22" font-weight="700" font-family="-apple-system,Segoe UI,sans-serif">18</text>');
    },
    textedit: function () {
      /* Original: page + pencil */
      return wrap(stops('#8fd0ff', '#2f8fe8'),
        '<rect x="12" y="8" width="38" height="48" rx="4" fill="#fff" stroke="#cfe2f5" stroke-width="1"/>' +
        '<path d="M18 20h22M18 27h26M18 34h18" stroke="#bcd8f2" stroke-width="2.4" stroke-linecap="round"/>' +
        '<path d="M36 52l14-14 3 3-14 14-6 1z" fill="#ffd166"/>' +
        '<path d="M36 52l3 3-6 1z" fill="#e86a5c"/>' +
        '<path d="M50 38l3-3 2 2-3 3z" fill="#7ac09a"/>');
    },
    about: function () {
      /* dsh original arc brand */
      return wrap(stops('#4a4a96', '#262658'),
        '<path d="M47 22A14 14 0 1 0 51 33" fill="none" stroke="#fff" stroke-width="6.5"/>' +
        '<circle cx="44" cy="19" r="3.2" fill="#fff"/>');
    },
    trash: function () {
      /* Original: tapered bin with dashed recycles */
      return wrap(stops('#eef1f6', '#b7c0ce'),
        '<path d="M18 19h28l-3 33a4 4 0 0 1-4 3.8H25a4 4 0 0 1-4-3.8z" fill="#d3dce8" stroke="#98a4b4" stroke-width="1.2"/>' +
        '<path d="M14 18a2 2 0 0 1 2-2h32a2 2 0 0 1 2 2v2H14z" fill="#eef3f9" stroke="#98a4b4" stroke-width="1.2"/>' +
        '<path d="M26 14h12" stroke="#98a4b4" stroke-width="3.2" stroke-linecap="round"/>' +
        '<path d="M28 27l-1.5 10M32 27v10M36 27l1.5 10" stroke="#9fb0c2" stroke-width="2" stroke-linecap="round"/>');
    },
    folder: function () {
      /* Original: folder with dsh arc emboss */
      return wrap(stops('#7ed8ff', '#2b8fe8'),
        '<path d="M9 21a4 4 0 0 1 4-4h13l4 5h21a4 4 0 0 1 4 4v20a4 4 0 0 1-4 4H13a4 4 0 0 1-4-4z" fill="#5cc6f7"/>' +
        '<path d="M9 27h46v19a4 4 0 0 1-4 4H13a4 4 0 0 1-4-4z" fill="#93dcff"/>' +
        '<path d="M9 27h46" stroke="#bfeaff" stroke-width="1.3"/>' +
        '<path d="M39 34a6 6 0 1 0 2 7" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" opacity=".85"/>' +
        '<circle cx="39" cy="32" r="1.5" fill="#fff" opacity=".85"/>');
    },
    file: function () {
      return wrap(stops('#ffffff', '#e4e7ee'),
        '<path d="M16 8h22l10 10v38H16z" fill="#fff" stroke="#cdd3de" stroke-width="1.2"/>' +
        '<path d="M38 8v10h10" fill="#e9edf4" stroke="#cdd3de" stroke-width="1.2"/>' +
        '<path d="M22 27h20M22 33h20M22 39h14" stroke="#b9c0cd" stroke-width="2" stroke-linecap="round"/>');
    },
    image: function () {
      return wrap(stops('#ffffff', '#e4e7ee'),
        '<path d="M14 9h36v46H14z" fill="#fff" stroke="#cdd3de" stroke-width="1.2"/>' +
        '<rect x="18" y="13" width="28" height="30" rx="2" fill="#dbeafe"/>' +
        '<circle cx="27" cy="22" r="3.4" fill="#ffcc00"/>' +
        '<path d="M18 43l8-9 6 6 5-6 9 9z" fill="#5ac8fa"/>' +
        '<path d="M22 49h20" stroke="#c9cfda" stroke-width="2" stroke-linecap="round"/>');
    },
    drive: function () {
      return wrap(stops('#dfe4ec', '#a8b1c0'),
        '<rect x="9" y="20" width="46" height="25" rx="4" fill="#c3cbd8" stroke="#8e99a9" stroke-width="1.2"/>' +
        '<path d="M9 36h46" stroke="#8e99a9" stroke-width="1.2"/>' +
        '<circle cx="47" cy="40.5" r="1.8" fill="#34c759"/>' +
        '<path d="M17 16h30" stroke="#9aa5b4" stroke-width="2" stroke-linecap="round"/>');
    }
  };

  D.appIcon = function (id) {
    var fn = APP_ICONS[id] || APP_ICONS.about;
    return fn();
  };
  D.fileIcon = function (type) {
    return D.appIcon(type || 'file');
  };
})(window.DSH);
