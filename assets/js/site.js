(function () {
  'use strict';

  // Remember the horizontal scroll position of the header menu on narrow screens.
  var menu = document.getElementById('menu');
  if (menu) {
    try {
      var savedScroll = localStorage.getItem('menu-scroll-position');
      if (savedScroll) menu.scrollLeft = parseInt(savedScroll, 10) || 0;
    } catch (e) {}

    var menuScrollTimeout;
    menu.addEventListener('scroll', function () {
      clearTimeout(menuScrollTimeout);
      menuScrollTimeout = setTimeout(function () {
        try {
          localStorage.setItem('menu-scroll-position', menu.scrollLeft);
        } catch (e) {}
      }, 150);
    }, { passive: true });
  }

  // In-page anchors: smooth scroll respecting scroll-padding-top, move keyboard
  // focus to the target, and keep history entries working with the back button.
  function decodeId(raw) {
    try {
      return decodeURIComponent(raw);
    } catch (e) {
      return raw;
    }
  }

  document.querySelectorAll('a[href^="#"]').forEach(function (anchor) {
    anchor.addEventListener('click', function (e) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var rawAttr = this.getAttribute('href') || '';
      var rawId = rawAttr.slice(1);
      if (!rawId) return;
      var target = document.getElementById(decodeId(rawId));
      if (!target) return;

      e.preventDefault();
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        target.scrollIntoView({ block: 'start' });
      } else {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }

      // Move keyboard focus to the target like native anchor navigation,
      // so the next Tab continues from there instead of from this link.
      if (target.tabIndex < 0 && !target.hasAttribute('tabindex')) {
        target.setAttribute('tabindex', '-1');
      }
      target.focus({ preventScroll: true });

      if (rawId === 'top') {
        history.replaceState(null, null, window.location.pathname + window.location.search);
      } else {
        history.pushState(null, null, '#' + rawId);
      }
    });
  });

  window.addEventListener('popstate', function () {
    var raw = window.location.hash.slice(1);
    if (!raw) return;
    var id = decodeId(raw);
    var target = id === 'top' ? document.body : document.getElementById(id);
    if (!target) return;
    try {
      target.scrollIntoView({ behavior: 'instant', block: 'start' });
    } catch (e) {
      target.scrollIntoView(true);
    }
  });

  // Back-to-top button, shown after scrolling past the first viewport.
  var toplink = document.getElementById('top-link');
  if (toplink) {
    var scrollTicking = false;
    var updateTopLink = function () {
      var shown = window.scrollY > window.innerHeight;
      toplink.classList.toggle('hidden', !shown);
    };
    window.addEventListener('scroll', function () {
      if (scrollTicking) return;
      scrollTicking = true;
      requestAnimationFrame(function () {
        updateTopLink();
        scrollTicking = false;
      });
    }, { passive: true });
    updateTopLink();
  }

  // Mark the current top navigation item for assistive technology.
  var activeMenuItem = document.querySelector('#menu .active');
  if (activeMenuItem) {
    var activeMenuLink = activeMenuItem.closest('a');
    if (activeMenuLink) activeMenuLink.setAttribute('aria-current', 'page');
  }

  // Article TOC in the sidebar: highlight the section currently in view.
  var sideToc = document.querySelector('.side-toc');
  if (sideToc) {
    var tocNav = sideToc.querySelector('#TableOfContents');
    if (tocNav && !tocNav.hasAttribute('aria-labelledby') && !tocNav.hasAttribute('aria-label')) {
      tocNav.setAttribute('aria-labelledby', 'side-toc-title');
    }
    var tocLinks = Array.prototype.slice.call(sideToc.querySelectorAll('a[href^="#"]'));
    var tocEntries = [];
    tocLinks.forEach(function (link) {
      var targetId = decodeId((link.getAttribute('href') || '').slice(1));
      var target = targetId ? document.getElementById(targetId) : null;
      if (target) tocEntries.push({ link: link, target: target });
    });
    if (tocEntries.length) {
      var tocActive = null;
      var setTocActive = function (entry) {
        if (tocActive === entry) return;
        tocActive = entry;
        tocEntries.forEach(function (item) {
          var on = item === entry;
          item.link.classList.toggle('is-current', on);
          if (on) item.link.setAttribute('aria-current', 'location');
          else item.link.removeAttribute('aria-current');
        });
      };
      var updateTocActive = function () {
        var header = document.querySelector('.header');
        var offset = (header ? header.getBoundingClientRect().height : 64) + 72;
        var current = tocEntries[0];
        var doc = document.documentElement;
        var atBottom = window.innerHeight + window.scrollY >= doc.scrollHeight - 2;
        if (atBottom) {
          current = tocEntries[tocEntries.length - 1];
        } else {
          tocEntries.forEach(function (entry) {
            if (entry.target.getBoundingClientRect().top <= offset) current = entry;
          });
        }
        setTocActive(current);
      };
      var tocTicking = false;
      window.addEventListener('scroll', function () {
        if (tocTicking) return;
        tocTicking = true;
        requestAnimationFrame(function () {
          updateTocActive();
          tocTicking = false;
        });
      }, { passive: true });
      window.addEventListener('resize', updateTocActive);
      tocLinks.forEach(function (link) {
        link.addEventListener('click', function () {
          var id = decodeId((link.getAttribute('href') || '').slice(1));
          for (var i = 0; i < tocEntries.length; i++) {
            if (tocEntries[i].target.id === id) {
              setTocActive(tocEntries[i]);
              break;
            }
          }
        });
      });
      updateTocActive();
    }
  }

  // Copy buttons for fenced code blocks. The button stays in the tab order even
  // while visually hidden, so keyboard users can reach it; CSS reveals it on
  // hover, focus-within and on devices without hover.
  if (document.body.getAttribute('data-copy-code') !== 'true') return;

  var bodyData = document.body.dataset;
  var labels = {
    copy: bodyData.copyLabel || '复制',
    copied: bodyData.copiedLabel || '已复制',
    copyAria: bodyData.copyAria || '复制代码',
    copiedAria: bodyData.copiedAria || '代码已复制'
  };

  function fallbackCopy(codeblock) {
    var selection = window.getSelection();
    if (!selection) return false;
    var previous = [];
    for (var i = 0; i < selection.rangeCount; i++) {
      previous.push(selection.getRangeAt(i).cloneRange());
    }
    var range = document.createRange();
    range.selectNodeContents(codeblock);
    selection.removeAllRanges();
    selection.addRange(range);
    var ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (e) {
      ok = false;
    }
    selection.removeAllRanges();
    for (var j = 0; j < previous.length; j++) {
      try {
        selection.addRange(previous[j]);
      } catch (e) {}
    }
    return ok;
  }

  document.querySelectorAll('pre > code').forEach(function (codeblock) {
    var cell = codeblock.closest('td');
    var table = codeblock.closest('table.lntable');
    // Chroma line-number tables put line numbers in the first code cell.
    if (table && cell && cell === table.querySelector('td')) return;
    var host = codeblock.closest('.highlight') || codeblock.parentNode;
    if (!host || host.querySelector('.copy-code')) return;

    var copybutton = document.createElement('button');
    copybutton.type = 'button';
    copybutton.className = 'copy-code';
    copybutton.textContent = labels.copy;
    copybutton.setAttribute('aria-label', labels.copyAria);

    var resetTimer = 0;
    function setState(text, aria, copied) {
      copybutton.textContent = text;
      copybutton.setAttribute('aria-label', aria);
      copybutton.classList.toggle('is-copied', copied);
    }
    function copyingDone() {
      clearTimeout(resetTimer);
      setState(labels.copied, labels.copiedAria, true);
      resetTimer = setTimeout(function () {
        setState(labels.copy, labels.copyAria, false);
      }, 2000);
    }
    function copyWithFallback() {
      if (fallbackCopy(codeblock)) copyingDone();
    }

    copybutton.addEventListener('click', function () {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(codeblock.textContent).then(copyingDone, copyWithFallback);
        return;
      }
      copyWithFallback();
    });

    host.appendChild(copybutton);
  });
})();
