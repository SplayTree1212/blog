(function () {
  'use strict';
  var el = document.getElementById('gc-total-views');
  if (!el) return;
  var url = el.getAttribute('data-counter');
  if (!url) return;
  fetch(url, { credentials: 'omit', mode: 'cors' })
    .then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    })
    .then(function (data) {
      var n = Number(data && data.count);
      if (typeof n === 'number' && isFinite(n)) {
        el.textContent = n.toLocaleString('zh-CN');
      } else {
        el.textContent = '—';
      }
    })
    .catch(function () {
      el.textContent = '—';
      el.title = '暂时无法获取累计阅读';
    });
})();
