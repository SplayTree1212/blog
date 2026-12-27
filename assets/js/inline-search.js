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
  var loadPromise = null;
  var items = [];
  var active = -1;
  var debounceId = 0;
  var searchId = 0;
  var LIMIT = 8;

  function normalize(value) {
    var s = String(value == null ? '' : value);
    try { s = s.normalize('NFKC'); } catch (e) {}
    return s.toLowerCase();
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
          return docs;
        })
        .catch(function (err) {
          loadPromise = null;
          throw err;
        });
    }
    return loadPromise;
  }

  function scoreDoc(doc, terms, phrase) {
    var title = normalize(doc.title);
    var tags = normalize((doc.tags || []).join(' '));
    var content = normalize(doc.content || '');
    var score = 0;
    for (var i = 0; i < terms.length; i++) {
      var term = terms[i];
      var found = false;
      if (title.indexOf(term) !== -1) { score += 8; found = true; }
      if (tags.indexOf(term) !== -1) { score += 4; found = true; }
      if (content.indexOf(term) !== -1) { score += 1; found = true; }
      if (!found) return 0;
    }
    if (phrase && title.indexOf(phrase) !== -1) score += 6;
    return score;
  }

  function makeExcerpt(text, terms) {
    text = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
    if (!text) return '';
    var lower = text.toLowerCase();
    var pos = -1;
    for (var i = 0; i < terms.length; i++) {
      var p = lower.indexOf(String(terms[i]).toLowerCase());
      if (p !== -1 && (pos === -1 || p < pos)) pos = p;
    }
    var start = pos > 40 ? pos - 40 : 0;
    var out = text.slice(start, start + 110);
    if (start > 0) out = '…' + out;
    if (start + 110 < text.length) out += '…';
    return out;
  }

  function appendHighlighted(el, text, terms) {
    text = String(text == null ? '' : text);
    if (!text) { el.textContent = ''; return; }
    var clean = terms.filter(function (t) { return t && t.length > 0; });
    if (!clean.length) { el.textContent = text; return; }
    var pattern = clean.map(function (t) {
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
    if (!terms.length) { hidePanel(); clearList(); return; }
    var phrase = terms.join(' ');
    var hits = [];
    for (var i = 0; i < docs.length; i++) {
      var d = docs[i];
      var s = scoreDoc(d, terms, phrase);
      if (s > 0) hits.push({ doc: d, score: s });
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
      var li = document.createElement('li');
      li.className = 'site-search__item';
      li.id = 'site-search-option-' + idx;
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', 'false');
      var link = document.createElement('a');
      link.className = 'site-search__link';
      link.href = hit.doc.permalink;
      link.tabIndex = -1;
      var title = document.createElement('span');
      title.className = 'site-search__title';
      appendHighlighted(title, hit.doc.title || '', rawTerms);
      var snippet = document.createElement('span');
      snippet.className = 'site-search__snippet';
      appendHighlighted(snippet, makeExcerpt(hit.doc.content || '', rawTerms), rawTerms);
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
      if (input.value.trim()) render();
      else hidePanel();
    }).catch(function () {
      if (id !== searchId) return;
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

  input.addEventListener('input', queueSearch);

  input.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (!panel.hidden) {
        e.preventDefault();
        hidePanel();
      }
      return;
    }
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && items.length) {
      e.preventDefault();
      var next = e.key === 'ArrowDown' ? active + 1 : active - 1;
      if (next < 0) next = items.length - 1;
      if (next >= items.length) next = 0;
      setActive(next);
      return;
    }
    if (e.key === 'Enter' && items.length) {
      var target = active >= 0 ? items[active] : items[0];
      if (target && target.doc && target.doc.permalink) {
        e.preventDefault();
        window.location.href = target.doc.permalink;
      }
    }
  });

  document.addEventListener('pointerdown', function (e) {
    if (!root.contains(e.target)) hidePanel();
  });

  root.addEventListener('focusout', function () {
    setTimeout(function () {
      if (!root.contains(document.activeElement)) hidePanel();
    }, 0);
  });

  document.addEventListener('keydown', function (e) {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
    var t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    e.preventDefault();
    input.focus();
  });
})();
