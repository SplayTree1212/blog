(function () {
  'use strict';

  var holder = document.getElementById('comments');
  if (!holder) return;

  var root = document.documentElement;
  var frame = null;
  var applied = null;
  var pollTimer = 0;
  var started = false;

  function currentTheme() {
    return root.dataset.theme === 'dark' ? 'dark' : 'light';
  }

  function send() {
    if (!frame) {
      frame = holder.querySelector('iframe.giscus-frame');
      if (!frame) return;
      frame.addEventListener('load', function () {
        applied = null;
        send();
      });
    }
    var theme = currentTheme();
    if (theme === applied) return;
    frame.contentWindow.postMessage(
      { giscus: { setConfig: { theme: theme } } },
      'https://giscus.app'
    );
    applied = theme;
  }

  function load() {
    if (started) return;
    started = true;

    var script = document.createElement('script');
    script.src = 'https://giscus.app/client.js';
    script.async = true;
    script.crossOrigin = 'anonymous';
    var attrs = {
      'data-repo': holder.dataset.repo,
      'data-repo-id': holder.dataset.repoId,
      'data-category': holder.dataset.category,
      'data-category-id': holder.dataset.categoryId,
      'data-mapping': holder.dataset.mapping,
      'data-strict': holder.dataset.strict,
      'data-reactions-enabled': holder.dataset.reactionsEnabled,
      'data-emit-metadata': '0',
      'data-input-position': 'top',
      'data-theme': currentTheme(),
      'data-lang': holder.dataset.lang,
      'data-loading': 'lazy'
    };
    for (var k in attrs) {
      if (Object.prototype.hasOwnProperty.call(attrs, k)) {
        script.setAttribute(k, attrs[k]);
      }
    }
    script.onerror = function () {
      clearInterval(pollTimer);
      holder.classList.add('is-unavailable');
    };
    holder.appendChild(script);

    var attempts = 0;
    var maxAttempts = 50;
    pollTimer = setInterval(function () {
      attempts++;
      send();
      if (frame || attempts >= maxAttempts) clearInterval(pollTimer);
    }, 400);
  }

  function start() {
    if (!('IntersectionObserver' in window)) {
      load();
      return;
    }
    var observer = new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        if (entries[i].isIntersecting) {
          observer.disconnect();
          load();
          return;
        }
      }
    }, { rootMargin: '600px 0px' });
    observer.observe(holder);
  }

  // Theme changes come from the system color scheme (extend_head.html updates data-theme).
  new MutationObserver(send).observe(root, {
    attributes: true,
    attributeFilter: ['data-theme']
  });

  start();
})();
