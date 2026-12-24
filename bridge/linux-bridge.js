/* dsh OS Linux 原生桥接：与 Electron preload 暴露的 window.dshNative 同构 */
(function () {
  window.dshNative = {
    isDesktop: true,
    call: function (method) {
      var args = Array.prototype.slice.call(arguments, 1);
      return fetch('/native', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ method: method, args: args })
      }).then(function (r) {
        return r.json();
      }).catch(function (e) {
        return { ok: false, error: String(e) };
      });
    }
  };
})();
