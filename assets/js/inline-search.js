(function () {
  'use strict';

  var root = document.getElementById('site-search');
  if (!root) return;

  var wrap = root.closest('.site-search-wrap') || root;
  var input = document.getElementById('site-search-input');
  var panel = document.getElementById('site-search-panel');
  var results = document.getElementById('site-search-results');
  var hint = document.getElementById('site-search-hint');
  var status = document.getElementById('site-search-status');
  var kbd = root.querySelector('.site-search__kbd');
  var clearButton = document.getElementById('site-search-clear');
  var skeleton = document.getElementById('site-search-skeleton');
  var foot = document.getElementById('site-search-foot');
  var countEl = document.getElementById('site-search-count');
  if (!input || !panel || !results || !hint) return;
  var indexUrl = root.getAttribute('data-index') || 'index.json';

  var docs = null;
  var prepared = null;
  var loadPromise = null;
  var items = [];
  var active = -1;
  var debounceId = 0;
  var searchId = 0;
  var composing = false;
  var lastPointerInside = 0;
  var floating = false;
  var returnFocus = null;
  var spacer = null;
  var LIMIT = 8;
  var LOAD_TIMEOUT = 8000;

  function normalize(value) {
    var s = String(value == null ? '' : value);
    try { s = s.normalize('NFKC'); } catch (e) {}
    return s.toLowerCase();
  }

  // Normalize while mapping every normalized code unit back to its start index
  // in the original string. NFKC can change length (for example "ﬁ" -> "fi"),
  // so excerpt slicing must use this map rather than normalized indexes.
  function normalizeMapped(value) {
    var s = String(value == null ? '' : value);
    var out = '';
    var map = [];
    for (var i = 0; i < s.length; i++) {
      var code = s.charCodeAt(i);
      var start = i;
      var ch = s.charAt(i);
      if (code >= 0xD800 && code <= 0xDBFF && i + 1 < s.length) {
        var next = s.charCodeAt(i + 1);
        if (next >= 0xDC00 && next <= 0xDFFF) {
          ch = s.slice(i, i + 2);
          i++;
        }
      }
      var n;
      try { n = ch.normalize('NFKC').toLowerCase(); } catch (e) { n = ch.toLowerCase(); }
      for (var k = 0; k < n.length; k++) map.push(start);
      out += n;
    }
    map.push(s.length);
    return { text: out, map: map };
  }

  function prepareDoc(doc) {
    var title = typeof doc.title === 'string' ? doc.title : String(doc.title == null ? '' : doc.title);
    var tagsValue = Array.isArray(doc.tags)
      ? doc.tags.join(' ')
      : String(doc.tags == null ? '' : doc.tags);
    var tags = Array.isArray(doc.tags)
      ? doc.tags
      : (typeof doc.tags === 'string' ? doc.tags.split(/[\s,，、]+/) : []);
    tags = tags.map(function (tag) {
      return String(tag == null ? '' : tag).replace(/^#/, '').trim();
    }).filter(Boolean);
    var content = typeof doc.content === 'string' ? doc.content : String(doc.content == null ? '' : doc.content);
    return {
      doc: doc,
      title: title,
      titleN: normalize(title),
      tags: tags,
      tagsN: normalize(tagsValue),
      content: content,
      contentN: normalize(content)
    };
  }

  function prepareDocs(json) {
    var out = [];
    if (!Array.isArray(json)) return out;
    for (var i = 0; i < json.length; i++) {
      var doc = json[i];
      if (doc && typeof doc === 'object') out.push(prepareDoc(doc));
    }
    return out;
  }

  function fetchIndex() {
    var options = { credentials: 'same-origin' };
    var controller = null;
    var timer = 0;
    if (typeof AbortController !== 'undefined') {
      controller = new AbortController();
      options.signal = controller.signal;
      timer = setTimeout(function () { controller.abort(); }, LOAD_TIMEOUT);
    }
    return fetch(indexUrl, options).then(function (res) {
      clearTimeout(timer);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    }, function (err) {
      clearTimeout(timer);
      throw err;
    });
  }

  function loadIndex() {
    if (docs) return Promise.resolve(docs);
    if (!loadPromise) {
      loadPromise = fetchIndex()
        .then(function (json) {
          docs = Array.isArray(json) ? json : [];
          prepared = prepareDocs(docs);
          return docs;
        })
        .catch(function (err) {
          loadPromise = null;
          throw err;
        });
    }
    return loadPromise;
  }

  function scoreDoc(entry, terms, phrase) {
    var score = 0;
    for (var i = 0; i < terms.length; i++) {
      var term = terms[i];
      var found = false;
      if (entry.titleN.indexOf(term) !== -1) { score += 8; found = true; }
      if (entry.tagsN.indexOf(term) !== -1) { score += 4; found = true; }
      if (entry.contentN.indexOf(term) !== -1) { score += 1; found = true; }
      if (!found) return 0;
    }
    if (phrase && entry.titleN.indexOf(phrase) !== -1) score += 6;
    return score;
  }

  function makeExcerpt(text, terms) {
    text = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
    if (!text) return '';
    var mapped = normalizeMapped(text);
    var normalized = mapped.text;
    var pos = -1;
    for (var i = 0; i < terms.length; i++) {
      var p = normalized.indexOf(terms[i]);
      if (p !== -1 && (pos === -1 || p < pos)) pos = p;
    }
    var start = 0;
    if (pos > 40) {
      start = mapped.map[pos - 40];
      if (start == null) start = 0;
    }
    if (start >= text.length) start = 0;
    var out = text.slice(start, start + 110);
    if (start > 0) out = '…' + out;
    if (start + 110 < text.length) out += '…';
    return out;
  }

  function buildPatterns(terms) {
    var seen = Object.create(null);
    var out = [];
    function add(value) {
      if (!value || seen[value]) return;
      seen[value] = true;
      out.push(value);
    }
    for (var j = 0; j < terms.length; j++) add(terms[j]);
    out.sort(function (a, b) { return b.length - a.length; });
    return out;
  }

  // Highlights using the same NFKC + lowercase space as matching, then maps
  // matched ranges back to the original text so ligatures and full-width
  // characters are marked correctly.
  function appendHighlighted(el, text, patterns) {
    text = String(text == null ? '' : text);
    if (!text) { el.textContent = ''; return; }
    if (!patterns.length) { el.textContent = text; return; }
    var mapped = normalizeMapped(text);
    var pattern = patterns.map(function (t) {
      return t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }).join('|');
    var re = new RegExp('(' + pattern + ')', 'g');
    var last = 0;
    var m;
    while ((m = re.exec(mapped.text)) !== null) {
      if (m[0].length === 0) { re.lastIndex++; continue; }
      var start = mapped.map[m.index];
      var endIndex = m.index + m[0].length;
      var end = mapped.map[endIndex];
      if (start == null) start = 0;
      if (end == null) end = text.length;
      // A match may cover only part of a character that expands under NFKC
      // (for example "f" in "ﬁ"); mark the whole original character.
      if (end === start && endIndex < mapped.map.length - 1) {
        var k = endIndex;
        while (k < mapped.map.length - 1 && mapped.map[k] === start) k++;
        end = mapped.map[k];
      }
      if (start < last) continue;
      if (start > last) el.appendChild(document.createTextNode(text.slice(last, start)));
      if (end > start) {
        var mark = document.createElement('mark');
        mark.textContent = text.slice(start, end);
        el.appendChild(mark);
      }
      last = Math.max(last, end);
    }
    if (last < text.length) el.appendChild(document.createTextNode(text.slice(last)));
  }

  function setStatus(message) {
    if (status) status.textContent = message || '';
  }

  function syncInputState() {
    var hasValue = !!input.value.trim();
    root.classList.toggle('is-has-value', hasValue);
    if (clearButton) clearButton.hidden = !hasValue;
    if (kbd) kbd.hidden = hasValue;
  }

  function scrollOptionIntoView(node) {
    var panelRect = panel.getBoundingClientRect();
    var nodeRect = node.getBoundingClientRect();
    if (nodeRect.top < panelRect.top) {
      panel.scrollTop -= panelRect.top - nodeRect.top;
    } else if (nodeRect.bottom > panelRect.bottom) {
      panel.scrollTop += nodeRect.bottom - panelRect.bottom;
    }
  }

  function optionNodes() {
    return results.querySelectorAll('[role="option"]');
  }

  function setActive(index) {
    var nodes = optionNodes();
    active = index;
    for (var i = 0; i < nodes.length; i++) {
      var on = i === index;
      nodes[i].classList.toggle('is-active', on);
      nodes[i].setAttribute('aria-selected', on ? 'true' : 'false');
    }
    if (index >= 0 && nodes[index]) {
      input.setAttribute('aria-activedescendant', nodes[index].id);
      scrollOptionIntoView(nodes[index]);
    } else {
      input.removeAttribute('aria-activedescendant');
    }
  }

  function clearList() {
    while (results.firstChild) results.removeChild(results.firstChild);
    items = [];
    setActive(-1);
  }

  function showPanel() {
    panel.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  }

  function hidePanel() {
    panel.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    setActive(-1);
    if (skeleton) skeleton.hidden = true;
    if (foot) foot.hidden = true;
    if (countEl) countEl.hidden = true;
  }

  function showHint(message) {
    clearList();
    results.hidden = true;
    if (skeleton) skeleton.hidden = true;
    if (countEl) countEl.hidden = true;
    if (foot) foot.hidden = true;
    hint.textContent = message;
    hint.hidden = false;
    showPanel();
    setStatus(message);
  }

  function showEmpty() {
    clearList();
    results.hidden = true;
    if (skeleton) skeleton.hidden = true;
    if (countEl) countEl.hidden = true;
    if (foot) foot.hidden = true;
    hint.innerHTML = '<strong>没有找到相关文章</strong><span>换一个更短的关键词试试，或只输入其中一个词。</span>';
    hint.hidden = false;
    showPanel();
    setStatus('没有找到相关文章');
  }

  function showLoading() {
    clearList();
    results.hidden = true;
    hint.hidden = true;
    if (countEl) countEl.hidden = true;
    if (foot) foot.hidden = true;
    if (skeleton) skeleton.hidden = false;
    showPanel();
    setStatus('搜索中…');
  }

  function openFloating(focusInput) {
    if (!floating) {
      returnFocus = document.activeElement;
      // Keep the inline search's space in the document flow while it floats,
      // otherwise the page content (and scroll position) would jump.
      var wrapRect = wrap.getBoundingClientRect();
      var wrapStyle = window.getComputedStyle(wrap);
      var reserved = wrapRect.height +
        (parseFloat(wrapStyle.marginTop) || 0) +
        (parseFloat(wrapStyle.marginBottom) || 0);
      spacer = document.createElement('div');
      spacer.className = 'site-search-spacer';
      spacer.setAttribute('aria-hidden', 'true');
      spacer.style.height = Math.max(0, reserved).toFixed(2) + 'px';
      wrap.parentNode.insertBefore(spacer, wrap);
      wrap.classList.add('is-floating');
      document.documentElement.classList.add('search-floating');
      floating = true;
    }
    if (focusInput) {
      try {
        input.focus({ preventScroll: true });
      } catch (e) {
        input.focus();
      }
    }
    if (input.value.trim()) {
      queueSearch();
    } else {
      showHint('输入关键词搜索文章');
    }
  }

  function close(options) {
    clearTimeout(debounceId);
    searchId++;
    hidePanel();
    if (!floating) return;
    wrap.classList.remove('is-floating');
    document.documentElement.classList.remove('search-floating');
    if (spacer && spacer.parentNode) spacer.parentNode.removeChild(spacer);
    spacer = null;
    floating = false;
    var previous = returnFocus;
    returnFocus = null;
    if (options && options.restoreFocus) {
      if (previous && previous !== document.body && previous !== document.documentElement && typeof previous.focus === 'function') {
        try {
          previous.focus({ preventScroll: true });
        } catch (e) {
          previous.focus();
        }
      } else {
        input.blur();
      }
    }
  }

  function canDisplayPanel() {
    return floating || root.contains(document.activeElement);
  }

  function render() {
    var query = input.value.trim();
    if (!query || !docs) return;
    if (!canDisplayPanel()) { hidePanel(); return; }
    var rawTerms = query.split(/\s+/).filter(Boolean);
    var terms = rawTerms.map(normalize).filter(Boolean);
    if (!terms.length) { close(); return; }
    var phrase = terms.join(' ');
    var patterns = buildPatterns(terms);
    var hits = [];
    for (var i = 0; i < prepared.length; i++) {
      var s = scoreDoc(prepared[i], terms, phrase);
      if (s > 0) hits.push({ entry: prepared[i], score: s });
    }
    hits.sort(function (a, b) { return b.score - a.score; });
    var total = hits.length;
    hits = hits.slice(0, LIMIT);
    clearList();
    if (skeleton) skeleton.hidden = true;
    if (!total) {
      showEmpty();
      return;
    }
    items = hits;
    results.hidden = false;
    hint.hidden = true;
    hits.forEach(function (hit, idx) {
      var doc = hit.entry.doc;
      var li = document.createElement('li');
      li.className = 'site-search__item';
      li.setAttribute('role', 'presentation');
      var link = document.createElement('a');
      link.className = 'site-search__link';
      link.id = 'site-search-option-' + idx;
      link.setAttribute('role', 'option');
      link.setAttribute('aria-selected', 'false');
      link.href = doc.permalink || '#';
      link.tabIndex = -1;
      var head = document.createElement('span');
      head.className = 'site-search__head';
      var title = document.createElement('span');
      title.className = 'site-search__title';
      appendHighlighted(title, hit.entry.title, patterns);
      head.appendChild(title);
      var tagText = hit.entry.tags.slice(0, 2).map(function (tag) {
        return '#' + tag;
      }).join(' ');
      if (tagText) {
        var tagEl = document.createElement('span');
        tagEl.className = 'site-search__tag';
        tagEl.textContent = tagText;
        head.appendChild(tagEl);
      }
      var snippet = document.createElement('span');
      snippet.className = 'site-search__snippet';
      appendHighlighted(snippet, makeExcerpt(hit.entry.content, terms), patterns);
      link.appendChild(head);
      link.appendChild(snippet);
      li.appendChild(link);
      results.appendChild(li);
    });
    showPanel();
    var label = total > hits.length
      ? '找到 ' + total + ' 篇相关文章，显示前 ' + hits.length + ' 篇'
      : '找到 ' + total + ' 篇相关文章';
    setStatus(label);
    if (countEl) {
      countEl.textContent = label;
      countEl.hidden = false;
    }
    if (foot) foot.hidden = false;
  }

  function runSearch() {
    syncInputState();
    var query = input.value.trim();
    if (!query) {
      searchId++;
      if (floating) {
        showHint('输入关键词搜索文章');
      } else {
        close();
        setStatus('');
      }
      return;
    }
    if (!canDisplayPanel()) { hidePanel(); return; }
    if (docs) {
      render();
      return;
    }
    var id = ++searchId;
    showLoading();
    loadIndex().then(function () {
      if (id !== searchId) return;
      if (!input.value.trim()) { close(); return; }
      if (document.activeElement !== input) { hidePanel(); return; }
      render();
    }).catch(function () {
      if (id !== searchId) return;
      if (!input.value.trim()) { close(); return; }
      if (document.activeElement !== input) { hidePanel(); return; }
      showHint('搜索暂时不可用');
    });
  }

  function queueSearch() {
    clearTimeout(debounceId);
    debounceId = setTimeout(runSearch, 80);
  }

  input.addEventListener('focus', function () {
    if (input.value.trim()) queueSearch();
  });

  input.addEventListener('click', function () {
    if (input.value.trim() && panel.hidden) queueSearch();
  });

  input.addEventListener('compositionstart', function () {
    composing = true;
  });

  input.addEventListener('compositionend', function () {
    composing = false;
    syncInputState();
    queueSearch();
  });

  input.addEventListener('input', function () {
    syncInputState();
    if (!composing) queueSearch();
  });

  if (clearButton) {
    clearButton.addEventListener('click', function (e) {
      e.preventDefault();
      input.value = '';
      syncInputState();
      searchId++;
      clearTimeout(debounceId);
      if (floating) {
        showHint('输入关键词搜索文章');
      } else {
        close();
        setStatus('');
      }
      try {
        input.focus({ preventScroll: true });
      } catch (err) {
        input.focus();
      }
    });
  }

  input.addEventListener('keydown', function (e) {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Escape') {
      if (!panel.hidden || floating) {
        e.preventDefault();
        searchId++;
        close({ restoreFocus: floating });
      }
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!input.value.trim()) return;
      e.preventDefault();
      if (panel.hidden) {
        if (docs) {
          render();
        } else {
          runSearch();
          return;
        }
      }
      if (!items.length) return;
      var next = e.key === 'ArrowDown' ? active + 1 : active - 1;
      if (next < 0) next = items.length - 1;
      if (next >= items.length) next = 0;
      setActive(next);
      return;
    }
    if (e.key === 'Enter' && !panel.hidden && items.length) {
      var target = active >= 0 ? items[active] : items[0];
      if (target && target.entry.doc.permalink) {
        e.preventDefault();
        window.location.href = target.entry.doc.permalink;
      }
    }
  });

  document.addEventListener('pointerdown', function (e) {
    if (root.contains(e.target)) {
      lastPointerInside = Date.now();
    } else {
      close();
    }
  });

  root.addEventListener('focusout', function (e) {
    if (e.relatedTarget && root.contains(e.relatedTarget)) return;
    if (e.relatedTarget) {
      close();
      return;
    }
    setTimeout(function () {
      if (root.contains(document.activeElement)) return;
      if (Date.now() - lastPointerInside < 400) return;
      close();
    }, 0);
  });

  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var trigger = e.target && e.target.closest ? e.target.closest('[data-focus-search]') : null;
    if (!trigger) return;
    e.preventDefault();
    openFloating(true);
  });

  document.addEventListener('keydown', function (e) {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || e.isComposing || e.repeat) return;
    var t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    e.preventDefault();
    openFloating(true);
  });

  syncInputState();
})();
