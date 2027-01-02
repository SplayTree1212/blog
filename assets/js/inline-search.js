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
  var filters = document.getElementById('site-search-filters');
  var tagSelect = document.getElementById('site-search-tag');
  var yearSelect = document.getElementById('site-search-year');
  if (!input || !panel || !results || !hint) return;
  var indexUrl = root.getAttribute('data-index') || 'index.json';
  var HISTORY_KEY = 'site-search-history';
  var HISTORY_LIMIT = 5;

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
  var inertNodes = [];
  var prevOverflow = '';
  var prevPaddingRight = '';
  var historyItems = loadHistory();
  var LIMIT = 8;
  var LOAD_TIMEOUT = 8000;

  function loadHistory() {
    try {
      var raw = localStorage.getItem(HISTORY_KEY);
      if (!raw) return [];
      var parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(function (item) {
        return typeof item === 'string' && item;
      }).slice(0, HISTORY_LIMIT);
    } catch (e) {
      return [];
    }
  }

  function saveHistory(query) {
    query = String(query == null ? '' : query).trim();
    if (!query) return;
    historyItems = historyItems.filter(function (item) { return item !== query; });
    historyItems.unshift(query);
    historyItems = historyItems.slice(0, HISTORY_LIMIT);
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(historyItems)); } catch (e) {}
  }

  function clearHistory() {
    historyItems = [];
    try { localStorage.removeItem(HISTORY_KEY); } catch (e) {}
  }

  function normalize(value) {
    var s = String(value == null ? '' : value);
    try { s = s.normalize('NFKC'); } catch (e) {}
    return s.toLowerCase();
  }

  // Normalize the whole string the same way as normalize() above, while mapping
  // every normalized code unit back to the start of the original cluster it
  // came from. Code points that compose or reorder under NFKC (for example a
  // base letter followed by combining marks) stay in one cluster, so excerpt
  // slicing and highlighting use the same text that matching searched.
  function normalizeMapped(value) {
    var s = String(value == null ? '' : value);
    var out;
    try { out = s.normalize('NFKC').toLowerCase(); } catch (e) { out = s.toLowerCase(); }
    var map = [];
    if (!s) {
      map.push(0);
      return { text: out, map: map };
    }

    function flushCluster(text, start) {
      if (text.length === 1 && text.charCodeAt(0) < 0x80) {
        map.push(start);
        return;
      }
      var n;
      try { n = text.normalize('NFKC').toLowerCase(); } catch (e) { n = text.toLowerCase(); }
      for (var k = 0; k < n.length; k++) map.push(start);
    }

    var cluster = '';
    var clusterN = '';
    var clusterStart = 0;
    var i = 0;
    while (i < s.length) {
      var step = 1;
      var code = s.charCodeAt(i);
      if (code >= 0xD800 && code <= 0xDBFF && i + 1 < s.length) {
        var next = s.charCodeAt(i + 1);
        if (next >= 0xDC00 && next <= 0xDFFF) step = 2;
      }
      var cp = s.slice(i, i + step);
      var cpStart = i;
      i += step;
      var cpN;
      try { cpN = cp.normalize('NFKC'); } catch (e) { cpN = cp; }
      if (!cluster) {
        cluster = cp;
        clusterN = cpN;
        clusterStart = cpStart;
        continue;
      }
      if (cp.length === 1 && cp.charCodeAt(0) < 0x80 &&
          cluster.length === 1 && cluster.charCodeAt(0) < 0x80) {
        map.push(clusterStart);
        cluster = cp;
        clusterN = cpN;
        clusterStart = cpStart;
        continue;
      }
      var joinedN;
      try { joinedN = (cluster + cp).normalize('NFKC'); } catch (e) { joinedN = clusterN + cpN; }
      if (joinedN !== clusterN + cpN) {
        cluster += cp;
        clusterN = joinedN;
      } else {
        flushCluster(cluster, clusterStart);
        cluster = cp;
        clusterN = cpN;
        clusterStart = cpStart;
      }
    }
    if (cluster) flushCluster(cluster, clusterStart);
    if (map.length !== out.length) {
      // Defensive fallback for unusual context-sensitive normalization: use
      // normalized prefix lengths to rebuild a complete original-position map.
      map = [];
      var pos = 0;
      while (pos < s.length && map.length < out.length) {
        var segStart = pos;
        var size = 1;
        var c = s.charCodeAt(pos);
        if (c >= 0xD800 && c <= 0xDBFF && pos + 1 < s.length) {
          var c2 = s.charCodeAt(pos + 1);
          if (c2 >= 0xDC00 && c2 <= 0xDFFF) size = 2;
        }
        pos += size;
        var prefix;
        try { prefix = s.slice(0, pos).normalize('NFKC').toLowerCase(); } catch (e) { prefix = s.slice(0, pos).toLowerCase(); }
        while (map.length < prefix.length && map.length < out.length) map.push(segStart);
      }
      while (map.length < out.length) map.push(s.length);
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
      year: doc.year == null ? '' : String(doc.year).trim(),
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

  function setupFilters() {
    var tagSet = Object.create(null);
    var yearSet = Object.create(null);
    (prepared || []).forEach(function (entry) {
      entry.tags.forEach(function (tag) { tagSet[tag] = true; });
      if (entry.year) yearSet[entry.year] = true;
    });
    if (tagSelect) {
      var selectedTag = tagSelect.value;
      while (tagSelect.options.length > 1) tagSelect.remove(1);
      Object.keys(tagSet).sort(function (a, b) { return a.localeCompare(b, 'zh-CN'); }).forEach(function (tag) {
        var opt = document.createElement('option');
        opt.value = tag;
        opt.textContent = tag;
        tagSelect.appendChild(opt);
      });
      tagSelect.value = tagSet[selectedTag] ? selectedTag : '';
    }
    if (yearSelect) {
      var selectedYear = yearSelect.value;
      while (yearSelect.options.length > 1) yearSelect.remove(1);
      Object.keys(yearSet).sort(function (a, b) { return b.localeCompare(a); }).forEach(function (year) {
        var opt = document.createElement('option');
        opt.value = year;
        opt.textContent = year + ' 年';
        yearSelect.appendChild(opt);
      });
      yearSelect.value = yearSet[selectedYear] ? selectedYear : '';
    }
    if (filters) filters.hidden = !(tagSelect && tagSelect.options.length > 1) && !(yearSelect && yearSelect.options.length > 1);
  }

  function currentFilters() {
    return {
      tag: tagSelect ? tagSelect.value : '',
      year: yearSelect ? yearSelect.value : ''
    };
  }

  function hasFilters() {
    var f = currentFilters();
    return !!(f.tag || f.year);
  }

  function matchesFilters(entry, f) {
    if (f.tag && entry.tags.indexOf(f.tag) === -1) return false;
    if (f.year && entry.year !== f.year) return false;
    return true;
  }

  function loadIndex() {
    if (docs) return Promise.resolve(docs);
    if (!loadPromise) {
      loadPromise = fetchIndex()
        .then(function (json) {
          docs = Array.isArray(json) ? json : [];
          prepared = prepareDocs(docs);
          setupFilters();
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
    if (!terms.length) return 1;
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
    if (start > 0) {
      var startCode = text.charCodeAt(start);
      var prevCode = text.charCodeAt(start - 1);
      if (startCode >= 0xDC00 && startCode <= 0xDFFF &&
          prevCode >= 0xD800 && prevCode <= 0xDBFF) {
        start--;
      }
    }
    var end = Math.min(text.length, start + 110);
    if (end < text.length && end > 0) {
      var endCode = text.charCodeAt(end);
      var beforeEnd = text.charCodeAt(end - 1);
      if (endCode >= 0xDC00 && endCode <= 0xDFFF &&
          beforeEnd >= 0xD800 && beforeEnd <= 0xDBFF) {
        end--;
      }
    }
    var out = text.slice(start, end);
    if (start > 0) out = '…' + out;
    if (end < text.length) out += '…';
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
    setStatus('');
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
    hint.innerHTML = hasFilters()
      ? '<strong>当前没有匹配的文章</strong><span>换一个更短的关键词，或清空标签、年份筛选再试。</span>'
      : '<strong>没有找到相关文章</strong><span>换一个更短的关键词试试，或只输入其中一个词。</span>';
    hint.hidden = false;
    showPanel();
    setStatus('没有找到相关文章');
  }

  function showHistoryHint() {
    clearList();
    results.hidden = true;
    if (skeleton) skeleton.hidden = true;
    if (countEl) countEl.hidden = true;
    if (foot) foot.hidden = true;
    hint.textContent = '';
    var line = document.createElement('p');
    line.className = 'site-search__hint-line';
    line.textContent = '输入关键词搜索文章';
    hint.appendChild(line);
    if (historyItems.length) {
      var box = document.createElement('div');
      box.className = 'site-search__history';
      var label = document.createElement('span');
      label.className = 'site-search__history-label';
      label.textContent = '最近搜索';
      box.appendChild(label);
      historyItems.forEach(function (query) {
        var button = document.createElement('button');
        button.type = 'button';
        button.className = 'site-search__history-item';
        button.setAttribute('data-search-history', query);
        button.textContent = query;
        box.appendChild(button);
      });
      var clearBtn = document.createElement('button');
      clearBtn.type = 'button';
      clearBtn.className = 'site-search__history-clear';
      clearBtn.setAttribute('data-search-history-clear', '');
      clearBtn.textContent = '清除';
      box.appendChild(clearBtn);
      hint.appendChild(box);
    }
    hint.hidden = false;
    showPanel();
    setStatus('输入关键词搜索文章');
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

  function lockBackground() {
    inertNodes = [];
    var children = document.body.children;
    for (var i = 0; i < children.length; i++) {
      var node = children[i];
      if (node === wrap || node === spacer) continue;
      if (!node.hasAttribute('inert')) {
        node.setAttribute('inert', '');
        inertNodes.push(node);
      }
    }
    var rootEl = document.documentElement;
    prevOverflow = rootEl.style.overflow;
    prevPaddingRight = document.body.style.paddingRight;
    var gap = window.innerWidth - rootEl.clientWidth;
    rootEl.style.overflow = 'hidden';
    if (gap > 0) document.body.style.paddingRight = gap + 'px';
  }

  function unlockBackground() {
    inertNodes.forEach(function (node) { node.removeAttribute('inert'); });
    inertNodes = [];
    document.documentElement.style.overflow = prevOverflow;
    document.body.style.paddingRight = prevPaddingRight;
  }

  function getFocusable() {
    var nodes = wrap.querySelectorAll('input, button, select, a[href], [tabindex]');
    var out = [];
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (el.disabled || el.hidden) continue;
      if (el.getAttribute('tabindex') === '-1') continue;
      if (!el.getClientRects().length) continue;
      out.push(el);
    }
    return out;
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
      lockBackground();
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
    } else if (hasFilters() && docs) {
      render();
    } else {
      showHistoryHint();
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
    unlockBackground();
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
    if ((!query && !hasFilters()) || !docs) return;
    if (!canDisplayPanel()) { hidePanel(); return; }
    var rawTerms = query.split(/\s+/).filter(Boolean);
    var terms = rawTerms.map(normalize).filter(Boolean);
    if (!terms.length && !hasFilters()) { close(); return; }
    var phrase = terms.join(' ');
    var patterns = buildPatterns(terms);
    var activeFilters = currentFilters();
    var hits = [];
    for (var i = 0; i < prepared.length; i++) {
      if (!matchesFilters(prepared[i], activeFilters)) continue;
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
    if (!query && !hasFilters()) {
      searchId++;
      if (floating) {
        showHistoryHint();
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
      if (!input.value.trim() && !hasFilters()) { close(); return; }
      if (!canDisplayPanel()) { hidePanel(); return; }
      render();
    }).catch(function () {
      if (id !== searchId) return;
      if (!input.value.trim() && !hasFilters()) { close(); return; }
      if (!canDisplayPanel()) { hidePanel(); return; }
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
        showHistoryHint();
      } else if (hasFilters() && docs) {
        render();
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

  if (tagSelect) {
    tagSelect.addEventListener('change', function () {
      if (input.value.trim() || hasFilters()) runSearch();
    });
  }
  if (yearSelect) {
    yearSelect.addEventListener('change', function () {
      if (input.value.trim() || hasFilters()) runSearch();
    });
  }

  hint.addEventListener('click', function (e) {
    var item = e.target && e.target.closest ? e.target.closest('[data-search-history]') : null;
    if (item) {
      e.preventDefault();
      input.value = item.getAttribute('data-search-history') || '';
      syncInputState();
      queueSearch();
      try {
        input.focus({ preventScroll: true });
      } catch (err) {
        input.focus();
      }
      return;
    }
    var clearItem = e.target && e.target.closest ? e.target.closest('[data-search-history-clear]') : null;
    if (clearItem) {
      e.preventDefault();
      clearHistory();
      showHistoryHint();
      try {
        input.focus({ preventScroll: true });
      } catch (err) {
        input.focus();
      }
    }
  });

  results.addEventListener('click', function (e) {
    var link = e.target && e.target.closest ? e.target.closest('a.site-search__link') : null;
    if (link) saveHistory(input.value.trim());
  });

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
      if (!input.value.trim() && !hasFilters()) return;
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
        saveHistory(input.value.trim());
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
    if (floating && e.key === 'Tab') {
      var focusables = getFocusable();
      if (!focusables.length) {
        e.preventDefault();
        input.focus();
        return;
      }
      var first = focusables[0];
      var last = focusables[focusables.length - 1];
      var current = document.activeElement;
      if (e.shiftKey) {
        if (current === first || !wrap.contains(current)) {
          e.preventDefault();
          last.focus();
        }
      } else if (current === last || !wrap.contains(current)) {
        e.preventDefault();
        first.focus();
      }
      return;
    }
    if (floating && e.key === 'Escape' && !e.defaultPrevented) {
      e.preventDefault();
      searchId++;
      close({ restoreFocus: true });
      return;
    }
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (e.key === 'k' || e.key === 'K')) {
      if (e.defaultPrevented || e.isComposing) return;
      e.preventDefault();
      openFloating(true);
      return;
    }
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || e.isComposing || e.repeat) return;
    var t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    e.preventDefault();
    openFloating(true);
  });

  syncInputState();
})();
