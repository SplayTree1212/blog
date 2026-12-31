(function () {
  'use strict';

  var root = document.getElementById('site-search');
  if (!root) return;

  var input = document.getElementById('site-search-input');
  var panel = document.getElementById('site-search-panel');
  var results = document.getElementById('site-search-results');
  var hint = document.getElementById('site-search-hint');
  var indexUrl = root.getAttribute('data-index') || 'index.json';

  var docs = null;
  var prepared = null;
  var loadPromise = null;
  var items = [];
  var active = -1;
  var debounceId = 0;
  var searchId = 0;
  var LIMIT = 8;
  var composing = false;
  var lastPointerInside = 0;

  function normalize(value) {
    var s = String(value == null ? '' : value);
    try { s = s.normalize('NFKC'); } catch (e) {}
    return s.toLowerCase();
  }

  function prepareDoc(doc) {
    var title = typeof doc.title === 'string' ? doc.title : String(doc.title == null ? '' : doc.title);
    var tagsValue = Array.isArray(doc.tags)
      ? doc.tags.join(' ')
      : String(doc.tags == null ? '' : doc.tags);
    var content = typeof doc.content === 'string' ? doc.content : String(doc.content == null ? '' : doc.content);
    return {
      doc: doc,
      title: title,
      titleN: normalize(title),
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

  function loadIndex() {
    if (docs) return Promise.resolve(docs);
    if (!loadPromise) {
      loadPromise = fetch(indexUrl, { credentials: 'same-origin' })
        .then(function (res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.json();
        })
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
    var normalized = normalize(text);
    var pos = -1;
    for (var i = 0; i < terms.length; i++) {
      var p = normalized.indexOf(terms[i]);
      if (p !== -1 && (pos === -1 || p < pos)) pos = p;
    }
    var start = pos > 40 ? pos - 40 : 0;
    if (start >= text.length) start = 0;
    var out = text.slice(start, start + 110);
    if (start > 0) out = '…' + out;
    if (start + 110 < text.length) out += '…';
    return out;
  }

  function buildPatterns(rawTerms, terms) {
    var seen = Object.create(null);
    var out = [];
    function add(value) {
      if (!value) return;
      var key = value.toLowerCase();
      if (seen[key]) return;
      seen[key] = true;
      out.push(value);
    }
    for (var i = 0; i < rawTerms.length; i++) add(rawTerms[i]);
    for (var j = 0; j < terms.length; j++) add(terms[j]);
    out.sort(function (a, b) { return b.length - a.length; });
    return out;
  }

  function appendHighlighted(el, text, patterns) {
    text = String(text == null ? '' : text);
    if (!text) { el.textContent = ''; return; }
    if (!patterns.length) { el.textContent = text; return; }
    var pattern = patterns.map(function (t) {
      return t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }).join('|');
    var re = new RegExp('(' + pattern + ')', 'gi');
    var last = 0;
    var m;
    while ((m = re.exec(text)) !== null) {
      if (m[0].length === 0) { re.lastIndex++; continue; }
      if (m.index > last) el.appendChild(document.createTextNode(text.slice(last, m.index)));
      var mark = document.createElement('mark');
      mark.textContent = m[0];
      el.appendChild(mark);
      last = m.index + m[0].length;
    }
    if (last < text.length) el.appendChild(document.createTextNode(text.slice(last)));
  }

  function setActive(index) {
    var nodes = results.querySelectorAll('.site-search__item');
    active = index;
    for (var i = 0; i < nodes.length; i++) {
      var on = i === index;
      nodes[i].classList.toggle('is-active', on);
      nodes[i].setAttribute('aria-selected', on ? 'true' : 'false');
    }
    if (index >= 0 && nodes[index]) {
      input.setAttribute('aria-activedescendant', nodes[index].id);
      nodes[index].scrollIntoView({ block: 'nearest' });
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
  }

  function showHint(message) {
    clearList();
    results.hidden = true;
    hint.textContent = message;
    hint.hidden = false;
    showPanel();
  }

  function render() {
    var query = input.value.trim();
    if (!query || !docs) return;
    var rawTerms = query.split(/\s+/).filter(Boolean);
    var terms = rawTerms.map(normalize).filter(Boolean);
    if (!terms.length) { clearList(); hidePanel(); return; }
    var phrase = terms.join(' ');
    var patterns = buildPatterns(rawTerms, terms);
    var hits = [];
    for (var i = 0; i < prepared.length; i++) {
      var s = scoreDoc(prepared[i], terms, phrase);
      if (s > 0) hits.push({ entry: prepared[i], score: s });
    }
    hits.sort(function (a, b) { return b.score - a.score; });
    hits = hits.slice(0, LIMIT);
    clearList();
    if (!hits.length) {
      showHint('没有找到相关文章');
      return;
    }
    items = hits;
    results.hidden = false;
    hint.hidden = true;
    hits.forEach(function (hit, idx) {
      var doc = hit.entry.doc;
      var li = document.createElement('li');
      li.className = 'site-search__item';
      li.id = 'site-search-option-' + idx;
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', 'false');
      var link = document.createElement('a');
      link.className = 'site-search__link';
      link.href = doc.permalink || '#';
      link.tabIndex = -1;
      var title = document.createElement('span');
      title.className = 'site-search__title';
      appendHighlighted(title, hit.entry.title, patterns);
      var snippet = document.createElement('span');
      snippet.className = 'site-search__snippet';
      appendHighlighted(snippet, makeExcerpt(hit.entry.content, terms), patterns);
      link.appendChild(title);
      link.appendChild(snippet);
      li.appendChild(link);
      results.appendChild(li);
    });
    showPanel();
  }

  function runSearch() {
    var query = input.value.trim();
    if (!query) {
      searchId++;
      clearList();
      hidePanel();
      return;
    }
    if (docs) {
      render();
      return;
    }
    var id = ++searchId;
    showHint('搜索中…');
    loadIndex().then(function () {
      if (id !== searchId) return;
      if (!input.value.trim() || document.activeElement !== input) {
        hidePanel();
        return;
      }
      render();
    }).catch(function () {
      if (id !== searchId) return;
      if (!input.value.trim() || document.activeElement !== input) {
        hidePanel();
        return;
      }
      showHint('搜索暂时不可用');
    });
  }

  function queueSearch() {
    clearTimeout(debounceId);
    debounceId = setTimeout(runSearch, 80);
  }

  input.addEventListener('focus', function () {
    loadIndex().catch(function () {});
    if (input.value.trim()) {
      queueSearch();
    } else {
      showHint('输入关键词搜索文章');
    }
  });

  input.addEventListener('click', function () {
    if (input.value.trim() && panel.hidden) queueSearch();
  });

  input.addEventListener('compositionstart', function () {
    composing = true;
  });

  input.addEventListener('compositionend', function () {
    composing = false;
    queueSearch();
  });

  input.addEventListener('input', function () {
    if (!composing) queueSearch();
  });

  input.addEventListener('keydown', function (e) {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Escape') {
      if (!panel.hidden) {
        e.preventDefault();
        hidePanel();
      }
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!input.value.trim()) return;
      if (panel.hidden) {
        e.preventDefault();
        if (docs) {
          render();
        } else {
          runSearch();
          return;
        }
        if (!items.length) return;
      }
      if (!items.length) return;
      e.preventDefault();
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
      hidePanel();
    }
  });

  root.addEventListener('focusout', function (e) {
    if (e.relatedTarget && root.contains(e.relatedTarget)) return;
    if (e.relatedTarget) {
      hidePanel();
      return;
    }
    setTimeout(function () {
      if (root.contains(document.activeElement)) return;
      if (Date.now() - lastPointerInside < 400) return;
      hidePanel();
    }, 0);
  });

  document.addEventListener('keydown', function (e) {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || e.isComposing || e.repeat) return;
    var t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    e.preventDefault();
    input.focus();
  });
})();
