(function (root) {
  'use strict';

  const ns = (root.JsonPrism = root.JsonPrism || {});

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function resolveEffectiveTheme(themeSetting) {
    if (themeSetting && themeSetting !== 'system') return themeSetting;
    try {
      if (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) {
        return 'paper';
      }
    } catch {
      // Fallback to dark
    }
    return 'obsidian';
  }

  function copyToClipboard(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      return navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
    }
    return Promise.resolve(fallbackCopy(text));
  }

  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
    } catch {
      // Ignore
    }
    document.body.removeChild(ta);
  }

  function injectStyles(targetRoot, cssText) {
    // Prefer Constructable Stylesheets so strict CSP (style-src 'none') cannot strip styles
    if (
      targetRoot &&
      typeof CSSStyleSheet === 'function' &&
      'adoptedStyleSheets' in targetRoot
    ) {
      try {
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(cssText);
        const existing = Array.isArray(targetRoot.adoptedStyleSheets)
          ? targetRoot.adoptedStyleSheets
          : [];
        targetRoot.adoptedStyleSheets = existing.concat([sheet]);
        return;
      } catch {
        // Fall through to <style>
      }
    }
    const style = document.createElement('style');
    style.textContent = cssText;
    targetRoot.appendChild(style);
  }

  function tokenizeJsonPretty(text) {
    // Safe tokenizing for Pretty view (never uses innerHTML)
    const tokens = [];
    const re =
      /("(?:\\.|[^"\\])*")(\s*:)?|(-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)|\b(true|false)\b|\b(null)\b/g;
    let last = 0;
    let m;
    while ((m = re.exec(text)) !== null) {
      if (m.index > last) {
        tokens.push({ cls: 'jp-punct', text: text.slice(last, m.index) });
      }
      if (m[1] !== undefined) {
        if (m[2] !== undefined) {
          tokens.push({ cls: 'jp-key', text: m[1] });
          tokens.push({ cls: 'jp-punct', text: m[2] });
        } else {
          tokens.push({ cls: 'jp-str', text: m[1] });
        }
      } else if (m[3] !== undefined) {
        tokens.push({ cls: 'jp-num', text: m[3] });
      } else if (m[4] !== undefined) {
        tokens.push({ cls: 'jp-bool', text: m[4] });
      } else if (m[5] !== undefined) {
        tokens.push({ cls: 'jp-null', text: m[5] });
      }
      last = re.lastIndex;
    }
    if (last < text.length) {
      tokens.push({ cls: 'jp-punct', text: text.slice(last) });
    }
    return tokens;
  }

  function createViewer(options) {
    const Formatter = ns.Formatter;
    const Search = ns.Search;
    const Storage = ns.Storage;

    const host = options.target; // ShadowRoot or HTMLElement
    const initialSettings = Object.assign(
      {},
      Storage ? Storage.DEFAULT_SETTINGS : {},
      options.settings || {}
    );
    const showBrand = options.showBrand !== false;
    const onShowOriginal = typeof options.onShowOriginal === 'function' ? options.onShowOriginal : null;
    const onSettingsChange = typeof options.onSettingsChange === 'function' ? options.onSettingsChange : null;

    injectStyles(host, ns.VIEWER_CSS || '');

    const state = {
      ast: null,
      rawText: '',
      xssiPrefix: '',
      stats: null,
      settings: initialSettings,
      view: 'tree', // 'tree' | 'pretty' | 'raw'
      sortKeys: Boolean(initialSettings.sortKeys),
      expanded: new Set(),
      selectedNodeId: null,
      selectedPath: [],
      nodeIndex: new Map(), // id -> { node, parentId, path, key, rowEl, childrenEl, toggleEl, loaded }
      searchQuery: '',
      caseSensitive: false,
      useRegex: false,
      filterMode: false,
      searchResult: { matches: [], matchedNodeIds: new Set(), visibleNodeIds: new Set(), error: null },
      activeMatchIndex: -1,
      autoCollapsedNotice: false,
      disposed: false,
      prettyCache: null,
      toastTimer: null,
    };

    // Build root shell
    const app = el('div', 'jp-app');
    app.dataset.theme = resolveEffectiveTheme(state.settings.theme);

    // System color scheme listener
    let colorSchemeMq = null;
    const onSystemThemeChange = () => {
      if (state.settings.theme === 'system') {
        app.dataset.theme = resolveEffectiveTheme('system');
      }
    };
    try {
      if (window.matchMedia) {
        colorSchemeMq = window.matchMedia('(prefers-color-scheme: light)');
        if (colorSchemeMq.addEventListener) {
          colorSchemeMq.addEventListener('change', onSystemThemeChange);
        }
      }
    } catch {
      // Ignore
    }

    // Toolbar
    const toolbar = el('div', 'jp-toolbar');

    if (showBrand) {
      const brand = el('div', 'jp-brand');
      const mark = el('span', 'jp-brand-mark', '{}');
      brand.appendChild(mark);
      brand.appendChild(el('span', '', 'PureJSON'));
      toolbar.appendChild(brand);
      toolbar.appendChild(el('span', 'jp-sep'));
    }

    // View switcher
    const viewGroup = el('div', 'jp-segmented');
    const viewBtns = {};
    [
      ['tree', 'Tree'],
      ['pretty', 'Pretty'],
      ['raw', 'Raw'],
    ].forEach(([mode, label]) => {
      const b = el('button', 'jp-seg-btn', label);
      b.type = 'button';
      b.setAttribute('aria-pressed', mode === state.view ? 'true' : 'false');
      b.title = label + ' view';
      b.addEventListener('click', () => setView(mode));
      viewBtns[mode] = b;
      viewGroup.appendChild(b);
    });
    toolbar.appendChild(viewGroup);

    // Search bar
    const searchWrap = el('div', 'jp-search-wrap');
    searchWrap.appendChild(el('span', 'jp-search-icon', '⌕'));
    const searchInput = el('input', 'jp-search-input');
    searchInput.type = 'text';
    searchInput.placeholder = 'Search keys & values… (/)';
    searchInput.setAttribute('aria-label', 'Search JSON');
    searchWrap.appendChild(searchInput);

    const searchCount = el('span', 'jp-search-count', '');
    searchWrap.appendChild(searchCount);

    const btnPrev = el('button', 'jp-icon-btn', '↑');
    btnPrev.type = 'button';
    btnPrev.title = 'Previous match (Shift+Enter)';
    btnPrev.addEventListener('click', () => stepMatch(-1));

    const btnNext = el('button', 'jp-icon-btn', '↓');
    btnNext.type = 'button';
    btnNext.title = 'Next match (Enter)';
    btnNext.addEventListener('click', () => stepMatch(1));

    const btnCase = el('button', 'jp-icon-btn', 'Aa');
    btnCase.type = 'button';
    btnCase.title = 'Match case';
    btnCase.setAttribute('aria-pressed', 'false');
    btnCase.addEventListener('click', () => {
      state.caseSensitive = !state.caseSensitive;
      btnCase.setAttribute('aria-pressed', String(state.caseSensitive));
      runSearch();
    });

    const btnRegex = el('button', 'jp-icon-btn', '.*');
    btnRegex.type = 'button';
    btnRegex.title = 'Use regular expression';
    btnRegex.setAttribute('aria-pressed', 'false');
    btnRegex.addEventListener('click', () => {
      state.useRegex = !state.useRegex;
      btnRegex.setAttribute('aria-pressed', String(state.useRegex));
      runSearch();
    });

    const btnFilter = el('button', 'jp-icon-btn', 'Filter');
    btnFilter.type = 'button';
    btnFilter.title = 'Show only matching branches';
    btnFilter.setAttribute('aria-pressed', 'false');
    btnFilter.addEventListener('click', () => {
      state.filterMode = !state.filterMode;
      btnFilter.setAttribute('aria-pressed', String(state.filterMode));
      if (state.view === 'tree') renderTree();
    });

    searchWrap.appendChild(btnPrev);
    searchWrap.appendChild(btnNext);
    searchWrap.appendChild(btnCase);
    searchWrap.appendChild(btnRegex);
    searchWrap.appendChild(btnFilter);
    toolbar.appendChild(searchWrap);

    // Tree depth & expand controls
    const treeGroup = el('div', 'jp-controls-group');
    const btnExpandAll = el('button', 'jp-btn jp-btn-compact', 'Expand');
    btnExpandAll.type = 'button';
    btnExpandAll.title = 'Expand all nodes';
    btnExpandAll.addEventListener('click', () => expandAll());

    const btnCollapseAll = el('button', 'jp-btn jp-btn-compact', 'Collapse');
    btnCollapseAll.type = 'button';
    btnCollapseAll.title = 'Collapse to root';
    btnCollapseAll.addEventListener('click', () => collapseToDepth(0));

    treeGroup.appendChild(btnExpandAll);
    treeGroup.appendChild(btnCollapseAll);

    [1, 2, 3].forEach((d) => {
      const b = el('button', 'jp-btn jp-btn-compact', String(d));
      b.type = 'button';
      b.title = 'Expand to depth ' + d;
      b.addEventListener('click', () => collapseToDepth(d));
      treeGroup.appendChild(b);
    });
    toolbar.appendChild(treeGroup);

    // Sort keys toggle
    const btnSort = el('button', 'jp-btn', 'A–Z');
    btnSort.type = 'button';
    btnSort.title = 'Sort object keys alphabetically';
    btnSort.setAttribute('aria-pressed', String(state.sortKeys));
    btnSort.addEventListener('click', () => {
      state.sortKeys = !state.sortKeys;
      btnSort.setAttribute('aria-pressed', String(state.sortKeys));
      state.prettyCache = null;
      renderActiveView();
      if (onSettingsChange) onSettingsChange({ sortKeys: state.sortKeys });
    });
    toolbar.appendChild(btnSort);

    toolbar.appendChild(el('span', 'jp-spacer'));

    // Theme selector
    const themeSelect = el('select', 'jp-select');
    themeSelect.title = 'Color theme';
    [
      ['system', 'System'],
      ['obsidian', 'Obsidian'],
      ['paper', 'Paper'],
      ['nord', 'Nord'],
      ['tokyo', 'Tokyo'],
    ].forEach(([val, label]) => {
      const opt = el('option', '', label);
      opt.value = val;
      if (state.settings.theme === val) opt.selected = true;
      themeSelect.appendChild(opt);
    });
    themeSelect.addEventListener('change', () => {
      const nextTheme = themeSelect.value;
      state.settings.theme = nextTheme;
      app.dataset.theme = resolveEffectiveTheme(nextTheme);
      if (onSettingsChange) onSettingsChange({ theme: nextTheme });
    });
    toolbar.appendChild(themeSelect);

    // Copy JSON
    const btnCopy = el('button', 'jp-btn jp-btn-primary', 'Copy');
    btnCopy.type = 'button';
    btnCopy.title = 'Copy formatted JSON';
    btnCopy.addEventListener('click', () => {
      if (!state.ast) return;
      const out =
        state.view === 'raw'
          ? state.rawText
          : getPrettyText();
      copyToClipboard(out).then(() => showToast('Copied JSON to clipboard'));
    });
    toolbar.appendChild(btnCopy);

    // Download .json
    const btnDownload = el('button', 'jp-btn', 'Download');
    btnDownload.type = 'button';
    btnDownload.title = 'Download formatted .json file';
    btnDownload.addEventListener('click', () => {
      if (!state.ast) return;
      const out = state.view === 'raw' ? state.rawText : getPrettyText();
      const blob = new Blob([out], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'formatted.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast('Downloaded formatted.json');
    });
    toolbar.appendChild(btnDownload);

    // Original raw toggle button (only on intercepted browser pages)
    if (onShowOriginal) {
      const btnOriginal = el('button', 'jp-btn', 'Original');
      btnOriginal.type = 'button';
      btnOriginal.title = 'Toggle original browser response';
      btnOriginal.addEventListener('click', () => onShowOriginal());
      toolbar.appendChild(btnOriginal);
    }

    // Regex error banner
    const regexErrorBar = el('div', 'jp-regex-error');
    regexErrorBar.style.display = 'none';

    // Notice banner (auto-collapse)
    const banner = el('div', 'jp-banner');
    banner.style.display = 'none';

    // Main viewport
    const viewport = el('div', 'jp-viewport');

    // Status bar
    const statusBar = el('div', 'jp-statusbar');
    const breadcrumbs = el('div', 'jp-breadcrumbs');
    const metrics = el('div', 'jp-metrics');
    statusBar.appendChild(breadcrumbs);
    statusBar.appendChild(metrics);

    // Toast
    const toast = el('div', 'jp-toast');

    app.appendChild(toolbar);
    app.appendChild(regexErrorBar);
    app.appendChild(banner);
    app.appendChild(viewport);
    app.appendChild(statusBar);
    app.appendChild(toast);
    host.appendChild(app);

    function showToast(msg) {
      toast.textContent = msg;
      toast.classList.add('is-visible');
      if (state.toastTimer) clearTimeout(state.toastTimer);
      state.toastTimer = setTimeout(() => {
        toast.classList.remove('is-visible');
      }, 1800);
    }

    function getPrettyText() {
      if (state.prettyCache && state.prettyCache.indent === state.settings.indent && state.prettyCache.sortKeys === state.sortKeys) {
        return state.prettyCache.text;
      }
      const text = Formatter.stringify(state.ast, {
        indent: state.settings.indent,
        sortKeys: state.sortKeys,
        minify: false,
      });
      state.prettyCache = {
        indent: state.settings.indent,
        sortKeys: state.sortKeys,
        text,
      };
      return text;
    }

    function setView(mode) {
      if (!viewBtns[mode]) return;
      state.view = mode;
      Object.keys(viewBtns).forEach((k) => {
        viewBtns[k].setAttribute('aria-pressed', k === mode ? 'true' : 'false');
      });
      treeGroup.style.display = mode === 'tree' ? 'inline-flex' : 'none';
      btnFilter.style.display = mode === 'tree' ? 'inline-flex' : 'none';
      renderActiveView();
    }

    function getSortedEntries(node) {
      if (!state.sortKeys) return node.entries;
      return node.entries.slice().sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
    }

    function seedInitialExpansion(ast, stats) {
      state.expanded.clear();
      if (!ast) return;
      const threshold = state.settings.collapseThreshold || 1500;
      const isLarge = stats && stats.nodeCount > threshold;
      state.autoCollapsedNotice = Boolean(isLarge);

      const maxOpenDepth = isLarge ? 1 : Infinity;
      function walk(node) {
        if (!node) return;
        if (node.type === 'object' || node.type === 'array') {
          if (node.depth <= maxOpenDepth) {
            state.expanded.add(node.id);
          }
          if (node.depth < maxOpenDepth) {
            if (node.type === 'object') {
              for (let i = 0; i < node.entries.length; i++) walk(node.entries[i].value);
            } else {
              for (let i = 0; i < node.items.length; i++) walk(node.items[i]);
            }
          }
        }
      }
      walk(ast);
    }

    function expandAll() {
      if (!state.ast) return;
      function walk(node) {
        if (node.type === 'object') {
          state.expanded.add(node.id);
          for (let i = 0; i < node.entries.length; i++) walk(node.entries[i].value);
        } else if (node.type === 'array') {
          state.expanded.add(node.id);
          for (let i = 0; i < node.items.length; i++) walk(node.items[i]);
        }
      }
      walk(state.ast);
      state.autoCollapsedNotice = false;
      updateBanner();
      renderTree();
    }

    function collapseToDepth(depth) {
      if (!state.ast) return;
      state.expanded.clear();
      function walk(node) {
        if (node.type === 'object' || node.type === 'array') {
          if (node.depth < depth) {
            state.expanded.add(node.id);
            if (node.type === 'object') {
              for (let i = 0; i < node.entries.length; i++) walk(node.entries[i].value);
            } else {
              for (let i = 0; i < node.items.length; i++) walk(node.items[i]);
            }
          }
        }
      }
      walk(state.ast);
      renderTree();
    }

    function updateBanner() {
      if (state.autoCollapsedNotice && state.view === 'tree') {
        banner.innerHTML = '';
        banner.style.display = 'flex';
        const txt = el(
          'span',
          '',
          'Large payload (' +
            state.stats.nodeCount.toLocaleString() +
            ' nodes): collapsed deeper than depth 2 for speed.'
        );
        const expandBtn = el('button', 'jp-btn jp-btn-compact', 'Expand all');
        expandBtn.type = 'button';
        expandBtn.addEventListener('click', expandAll);
        const dismissBtn = el('button', 'jp-banner-dismiss', '×');
        dismissBtn.type = 'button';
        dismissBtn.title = 'Dismiss';
        dismissBtn.addEventListener('click', () => {
          state.autoCollapsedNotice = false;
          banner.style.display = 'none';
        });
        banner.appendChild(txt);
        banner.appendChild(expandBtn);
        banner.appendChild(dismissBtn);
      } else {
        banner.style.display = 'none';
      }
    }

    function updateBreadcrumbs(path) {
      breadcrumbs.textContent = '';
      const segments = Array.isArray(path) ? path : [];
      const rootBtn = el('button', 'jp-crumb', '$');
      rootBtn.type = 'button';
      rootBtn.title = 'Copy root path $';
      rootBtn.addEventListener('click', () => {
        if (state.ast) focusNode(state.ast.id);
      });
      breadcrumbs.appendChild(rootBtn);

      let currNode = state.ast;
      const prefix = [];
      for (let i = 0; i < segments.length; i++) {
        const seg = segments[i];
        prefix.push(seg);
        let nextNode = null;
        if (currNode && currNode.type === 'object') {
          const found = currNode.entries.find((e) => e.key === seg);
          if (found) nextNode = found.value;
        } else if (currNode && currNode.type === 'array') {
          nextNode = currNode.items[seg] || null;
        }
        currNode = nextNode;

        const sep = el('span', 'jp-crumb-sep', typeof seg === 'number' ? '' : '.');
        if (sep.textContent) breadcrumbs.appendChild(sep);

        const label = typeof seg === 'number' ? '[' + seg + ']' : seg;
        const btn = el('button', 'jp-crumb', label);
        btn.type = 'button';
        const fullPathStr = Formatter.formatPath(prefix);
        btn.title = fullPathStr;
        const targetId = currNode ? currNode.id : null;
        btn.addEventListener('click', () => {
          if (targetId) focusNode(targetId);
          else copyToClipboard(fullPathStr).then(() => showToast('Copied ' + fullPathStr));
        });
        breadcrumbs.appendChild(btn);
      }

      // Copy path shortcut button
      const copyPathBtn = el('button', 'jp-action-pill', 'Copy path');
      copyPathBtn.type = 'button';
      copyPathBtn.style.marginLeft = '8px';
      copyPathBtn.addEventListener('click', () => {
        const p = Formatter.formatPath(segments);
        copyToClipboard(p).then(() => showToast('Copied ' + p));
      });
      breadcrumbs.appendChild(copyPathBtn);
    }

    function updateMetrics() {
      metrics.textContent = '';
      if (!state.stats) return;
      const s = state.stats;

      const addMetric = (label, val) => {
        const span = el('span', 'jp-metric');
        span.appendChild(document.createTextNode(label + ' '));
        span.appendChild(el('strong', '', val));
        metrics.appendChild(span);
      };

      addMetric('Size', Formatter.formatBytes(s.byteLength));
      addMetric('Nodes', s.nodeCount.toLocaleString());
      addMetric('Depth', String(s.maxDepth));
      addMetric('Parse', s.parseTimeMs + 'ms');

      if (s.unsafeIntegerCount > 0) {
        const warn = el(
          'span',
          'jp-metric-warn',
          '⚠ ' + s.unsafeIntegerCount + ' big int'
        );
        warn.title = '64-bit integer(s) preserved losslessly as raw digits';
        metrics.appendChild(warn);
      }
      if (state.xssiPrefix) {
        const xssi = el('span', 'jp-metric-warn', 'XSSI stripped');
        xssi.title = 'Stripped leading anti-XSSI prefix: ' + state.xssiPrefix.trim();
        metrics.appendChild(xssi);
      }
    }

    function selectNode(nodeId, path) {
      if (state.selectedNodeId !== null) {
        const prev = state.nodeIndex.get(state.selectedNodeId);
        if (prev && prev.rowEl) prev.rowEl.classList.remove('is-selected');
      }
      state.selectedNodeId = nodeId;
      state.selectedPath = path ? path.slice() : [];
      const curr = state.nodeIndex.get(nodeId);
      if (curr && curr.rowEl) curr.rowEl.classList.add('is-selected');
      updateBreadcrumbs(state.selectedPath);
    }

    function ensureAncestorsExpanded(targetId) {
      if (!state.ast) return;
      const ancestors = [];
      function find(node) {
        if (node.id === targetId) return true;
        if (node.type === 'object') {
          for (let i = 0; i < node.entries.length; i++) {
            if (find(node.entries[i].value)) {
              ancestors.push(node.id);
              return true;
            }
          }
        } else if (node.type === 'array') {
          for (let i = 0; i < node.items.length; i++) {
            if (find(node.items[i])) {
              ancestors.push(node.id);
              return true;
            }
          }
        }
        return false;
      }
      find(state.ast);
      for (let i = ancestors.length - 1; i >= 0; i--) {
        state.expanded.add(ancestors[i]);
      }
    }

    function focusNode(nodeId) {
      ensureAncestorsExpanded(nodeId);
      if (state.view !== 'tree') {
        setView('tree');
      } else {
        renderTree();
      }
      const entry = state.nodeIndex.get(nodeId);
      if (entry && entry.rowEl) {
        selectNode(nodeId, entry.path);
        entry.rowEl.scrollIntoView({ block: 'center', behavior: 'smooth' });
        entry.rowEl.classList.remove('is-flash');
        void entry.rowEl.offsetWidth;
        entry.rowEl.classList.add('is-flash');
      }
    }

    function buildActions(node, path) {
      const actions = el('span', 'jp-actions');
      const copyVal = el('button', 'jp-action-pill', 'Copy');
      copyVal.type = 'button';
      copyVal.title = 'Copy value JSON';
      copyVal.addEventListener('click', (e) => {
        e.stopPropagation();
        const text =
          node.type === 'string'
            ? node.value
            : node.type === 'number'
              ? node.raw
              : Formatter.stringify(node, {
                  indent: state.settings.indent,
                  sortKeys: state.sortKeys,
                });
        copyToClipboard(text).then(() => showToast('Copied value'));
      });

      const copyPath = el('button', 'jp-action-pill', 'Path');
      copyPath.type = 'button';
      copyPath.title = 'Copy JSONPath';
      copyPath.addEventListener('click', (e) => {
        e.stopPropagation();
        const p = Formatter.formatPath(path);
        copyToClipboard(p).then(() => showToast('Copied ' + p));
      });

      actions.appendChild(copyVal);
      actions.appendChild(copyPath);
      return actions;
    }

    function renderValueContent(row, node) {
      if (node.type === 'string') {
        const meta = Formatter.detectStringMeta(node.value);
        if (state.settings.colorSwatches && meta.color) {
          const sw = el('span', 'jp-swatch');
          const fill = el('span', 'jp-swatch-fill');
          fill.style.backgroundColor = meta.color;
          sw.appendChild(fill);
          sw.title = 'Color: ' + meta.color;
          row.appendChild(sw);
        }
        if (state.settings.autoLinkUrls && meta.url) {
          row.appendChild(el('span', 'jp-str', '"'));
          const a = el('a', 'jp-link', node.value);
          a.href = meta.url;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          a.addEventListener('click', (e) => e.stopPropagation());
          row.appendChild(a);
          row.appendChild(el('span', 'jp-str', '"'));
        } else {
          row.appendChild(el('span', 'jp-str', JSON.stringify(node.value)));
        }
        if (state.settings.timestampTooltips && meta.date) {
          const badge = el('span', 'jp-meta-badge', meta.date.label);
          badge.title = meta.date.tooltip;
          row.appendChild(badge);
        }
        return;
      }

      if (node.type === 'number') {
        row.appendChild(el('span', 'jp-num', node.raw));
        if (node.isUnsafeInteger) {
          const warn = el('span', 'jp-meta-badge is-warn', '64-bit exact');
          warn.title = 'Exceeds IEEE-754 safe integer range; raw digits preserved losslessly.';
          row.appendChild(warn);
        }
        if (state.settings.timestampTooltips) {
          const meta = Formatter.detectNumberMeta(node.raw);
          if (meta.timestamp) {
            const badge = el('span', 'jp-meta-badge', meta.timestamp.label);
            badge.title = meta.timestamp.tooltip;
            row.appendChild(badge);
          }
        }
        return;
      }

      if (node.type === 'boolean') {
        row.appendChild(el('span', 'jp-bool', node.value ? 'true' : 'false'));
        return;
      }

      row.appendChild(el('span', 'jp-null', 'null'));
    }

    function applyRowMatchClasses(row, nodeId) {
      if (state.searchResult.matchedNodeIds.has(nodeId)) {
        row.classList.add('is-match');
        const active = state.searchResult.matches[state.activeMatchIndex];
        if (active && active.nodeId === nodeId) {
          row.classList.add('is-match-active');
        }
      }
    }

    function createTreeNodeElement(node, keyOrIndex, isArrayItem, path, hasTrailingComma) {
      const container = el('div', 'jp-node');
      const isContainer = node.type === 'object' || node.type === 'array';
      const isEmpty =
        isContainer &&
        ((node.type === 'object' && node.entries.length === 0) ||
          (node.type === 'array' && node.items.length === 0));

      const row = el('div', 'jp-row');
      if (state.selectedNodeId === node.id) row.classList.add('is-selected');
      applyRowMatchClasses(row, node.id);

      const currentPath = path.slice();
      const record = {
        node,
        path: currentPath,
        rowEl: row,
        childrenEl: null,
        toggleEl: null,
        loaded: false,
      };
      state.nodeIndex.set(node.id, record);

      row.addEventListener('click', (e) => {
        if (e.target.closest && e.target.closest('.jp-actions, .jp-link')) return;
        selectNode(node.id, currentPath);
      });

      const isExpanded = isContainer && !isEmpty && state.expanded.has(node.id);
      let toggleBtn = null;
      if (isContainer && !isEmpty) {
        toggleBtn = el('button', 'jp-toggle', '▶');
        toggleBtn.type = 'button';
        toggleBtn.setAttribute('aria-expanded', isExpanded ? 'true' : 'false');
        toggleBtn.setAttribute('aria-label', isExpanded ? 'Collapse' : 'Expand');
        record.toggleEl = toggleBtn;
        row.appendChild(toggleBtn);
      } else {
        row.appendChild(el('span', 'jp-toggle-spacer'));
      }

      if (keyOrIndex !== null) {
        if (isArrayItem) {
          row.appendChild(el('span', 'jp-index', String(keyOrIndex)));
        } else {
          const keyEl = el('span', 'jp-key', JSON.stringify(keyOrIndex));
          keyEl.title = 'Click to select path';
          row.appendChild(keyEl);
          row.appendChild(el('span', 'jp-colon', ':'));
        }
      }

      if (!isContainer) {
        renderValueContent(row, node);
        if (hasTrailingComma) row.appendChild(el('span', 'jp-punct', ','));
        row.appendChild(buildActions(node, currentPath));
        container.appendChild(row);
        return container;
      }

      const openCh = node.type === 'object' ? '{' : '[';
      const closeCh = node.type === 'object' ? '}' : ']';
      const itemCount = node.type === 'object' ? node.entries.length : node.items.length;

      if (isEmpty) {
        row.appendChild(el('span', 'jp-punct', openCh + closeCh + (hasTrailingComma ? ',' : '')));
        row.appendChild(buildActions(node, currentPath));
        container.appendChild(row);
        return container;
      }

      const openPunct = el('span', 'jp-punct', openCh);
      row.appendChild(openPunct);

      const inlineClose = el('span', 'jp-punct', closeCh + (hasTrailingComma ? ',' : ''));
      inlineClose.style.display = isExpanded ? 'none' : 'inline';

      const countSpan = el(
        'span',
        'jp-count',
        node.type === 'object'
          ? itemCount + (itemCount === 1 ? ' key' : ' keys')
          : itemCount + (itemCount === 1 ? ' item' : ' items')
      );
      countSpan.style.display = state.settings.showCounts ? 'inline' : 'none';

      const previewSpan = el('span', 'jp-preview', Formatter.previewNode(node));
      previewSpan.style.display = isExpanded ? 'none' : 'inline';

      row.appendChild(previewSpan);
      row.appendChild(inlineClose);
      row.appendChild(countSpan);
      row.appendChild(buildActions(node, currentPath));
      container.appendChild(row);

      const childrenWrap = el('div', 'jp-children');
      const closingRow = el('div', 'jp-row jp-closing-row');
      closingRow.appendChild(el('span', 'jp-punct', closeCh + (hasTrailingComma ? ',' : '')));

      record.childrenEl = childrenWrap;

      function populateChildren() {
        if (record.loaded) return;
        const frag = document.createDocumentFragment();
        const filtering = state.filterMode && state.searchQuery.length > 0 && !state.searchResult.error;
        const visibleSet = state.searchResult.visibleNodeIds;

        if (node.type === 'object') {
          const entries = getSortedEntries(node);
          const filtered = filtering
            ? entries.filter((e) => visibleSet.has(e.value.id))
            : entries;
          for (let i = 0; i < filtered.length; i++) {
            const entry = filtered[i];
            const childPath = currentPath.concat([entry.key]);
            frag.appendChild(
              createTreeNodeElement(
                entry.value,
                entry.key,
                false,
                childPath,
                i < filtered.length - 1
              )
            );
          }
        } else {
          const items = node.items;
          const indices = [];
          for (let i = 0; i < items.length; i++) {
            if (!filtering || visibleSet.has(items[i].id)) indices.push(i);
          }
          for (let j = 0; j < indices.length; j++) {
            const idx = indices[j];
            const childPath = currentPath.concat([idx]);
            frag.appendChild(
              createTreeNodeElement(
                items[idx],
                idx,
                true,
                childPath,
                j < indices.length - 1
              )
            );
          }
        }
        childrenWrap.appendChild(frag);
        record.loaded = true;
      }

      if (isExpanded) {
        populateChildren();
        childrenWrap.style.display = 'block';
        closingRow.style.display = 'flex';
      } else {
        childrenWrap.style.display = 'none';
        closingRow.style.display = 'none';
      }

      const toggleNode = () => {
        const nowOpen = !state.expanded.has(node.id);
        if (nowOpen) {
          state.expanded.add(node.id);
          populateChildren();
          childrenWrap.style.display = 'block';
          closingRow.style.display = 'flex';
          previewSpan.style.display = 'none';
          inlineClose.style.display = 'none';
        } else {
          state.expanded.delete(node.id);
          childrenWrap.style.display = 'none';
          closingRow.style.display = 'none';
          previewSpan.style.display = 'inline';
          inlineClose.style.display = 'inline';
        }
        toggleBtn.setAttribute('aria-expanded', nowOpen ? 'true' : 'false');
        toggleBtn.setAttribute('aria-label', nowOpen ? 'Collapse' : 'Expand');
      };

      toggleBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleNode();
      });

      row.addEventListener('dblclick', (e) => {
        if (e.target.closest && e.target.closest('.jp-actions, .jp-link')) return;
        toggleNode();
      });

      container.appendChild(childrenWrap);
      container.appendChild(closingRow);
      return container;
    }

    function renderTree() {
      viewport.textContent = '';
      state.nodeIndex.clear();
      updateBanner();
      if (!state.ast) return;

      const filtering = state.filterMode && state.searchQuery.length > 0 && !state.searchResult.error;
      if (filtering && !state.searchResult.visibleNodeIds.has(state.ast.id)) {
        const empty = el('div', 'jp-empty', 'No keys or values match "' + state.searchQuery + '".');
        viewport.appendChild(empty);
        return;
      }

      const tree = el('div', 'jp-tree');
      tree.appendChild(createTreeNodeElement(state.ast, null, false, [], false));
      viewport.appendChild(tree);
    }

    function renderCodeView(isRaw) {
      viewport.textContent = '';
      state.nodeIndex.clear();
      updateBanner();
      if (!state.ast) return;

      const text = isRaw ? state.rawText : getPrettyText();
      const wrap = el('div', 'jp-code-view');
      const lines = text.split(/\r\n|\r|\n/);

      if (state.settings.showLineNumbers && !isRaw) {
        const gutter = el('div', 'jp-gutter');
        const gutterFrag = document.createDocumentFragment();
        for (let i = 1; i <= lines.length; i++) {
          gutterFrag.appendChild(el('span', '', String(i)));
        }
        gutter.appendChild(gutterFrag);
        wrap.appendChild(gutter);
      }

      const pre = el('pre', isRaw ? 'jp-code-pre is-raw' : 'jp-code-pre');
      if (isRaw) {
        pre.textContent = text;
      } else {
        const frag = document.createDocumentFragment();
        const tokens = tokenizeJsonPretty(text);
        const q = state.searchQuery;
        let queryRe = null;
        if (q && !state.searchResult.error) {
          try {
            queryRe = state.useRegex
              ? new RegExp(q, state.caseSensitive ? 'g' : 'gi')
              : new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), state.caseSensitive ? 'g' : 'gi');
          } catch {
            queryRe = null;
          }
        }

        for (let i = 0; i < tokens.length; i++) {
          const tok = tokens[i];
          const span = el('span', tok.cls);
          if (queryRe && tok.cls !== 'jp-punct') {
            queryRe.lastIndex = 0;
            let lastIdx = 0;
            let m;
            let hit = false;
            while ((m = queryRe.exec(tok.text)) !== null) {
              hit = true;
              if (m[0].length === 0) {
                queryRe.lastIndex++;
                continue;
              }
              if (m.index > lastIdx) {
                span.appendChild(document.createTextNode(tok.text.slice(lastIdx, m.index)));
              }
              span.appendChild(el('mark', 'jp-code-line-match', m[0]));
              lastIdx = m.index + m[0].length;
            }
            if (hit) {
              if (lastIdx < tok.text.length) {
                span.appendChild(document.createTextNode(tok.text.slice(lastIdx)));
              }
            } else {
              span.textContent = tok.text;
            }
          } else {
            span.textContent = tok.text;
          }
          frag.appendChild(span);
        }
        pre.appendChild(frag);
      }

      wrap.appendChild(pre);
      viewport.appendChild(wrap);
    }

    function renderActiveView() {
      if (state.view === 'tree') renderTree();
      else if (state.view === 'pretty') renderCodeView(false);
      else renderCodeView(true);
    }

    function updateSearchUI() {
      const hasQuery = state.searchQuery.length > 0;
      const err = state.searchResult.error;
      if (err) {
        searchWrap.classList.add('has-error');
        regexErrorBar.style.display = 'block';
        regexErrorBar.textContent = 'Invalid regex: ' + err;
        searchCount.textContent = 'err';
        searchCount.classList.add('is-empty');
        return;
      }
      searchWrap.classList.remove('has-error');
      regexErrorBar.style.display = 'none';

      if (!hasQuery) {
        searchCount.textContent = '';
        searchCount.classList.remove('is-empty');
        return;
      }
      const total = state.searchResult.matches.length;
      if (total === 0) {
        searchCount.textContent = '0';
        searchCount.classList.add('is-empty');
      } else {
        searchCount.classList.remove('is-empty');
        searchCount.textContent = (state.activeMatchIndex + 1) + ' / ' + total;
      }
    }

    function runSearch() {
      state.searchQuery = searchInput.value;
      if (!state.ast || !state.searchQuery) {
        state.searchResult = {
          matches: [],
          matchedNodeIds: new Set(),
          visibleNodeIds: new Set(),
          error: null,
        };
        state.activeMatchIndex = -1;
        updateSearchUI();
        renderActiveView();
        return;
      }

      const res = Search.searchAst(state.ast, state.searchQuery, {
        caseSensitive: state.caseSensitive,
        useRegex: state.useRegex,
      });
      state.searchResult = res;
      state.activeMatchIndex = res.matches.length > 0 ? 0 : -1;

      if (res.matches.length > 0 && state.view === 'tree') {
        ensureAncestorsExpanded(res.matches[0].nodeId);
      }

      updateSearchUI();
      renderActiveView();

      if (res.matches.length > 0 && state.view === 'tree') {
        const first = state.nodeIndex.get(res.matches[0].nodeId);
        if (first && first.rowEl) {
          first.rowEl.scrollIntoView({ block: 'center' });
          updateBreadcrumbs(res.matches[0].path);
        }
      }
    }

    function stepMatch(delta) {
      const matches = state.searchResult.matches;
      if (!matches.length) return;
      state.activeMatchIndex = (state.activeMatchIndex + delta + matches.length) % matches.length;
      updateSearchUI();
      const target = matches[state.activeMatchIndex];
      if (state.view === 'tree') {
        ensureAncestorsExpanded(target.nodeId);
        renderTree();
        const rec = state.nodeIndex.get(target.nodeId);
        if (rec && rec.rowEl) {
          selectNode(target.nodeId, target.path);
          rec.rowEl.scrollIntoView({ block: 'center', behavior: 'smooth' });
        }
      }
    }

    // Search input debouncing
    let searchDebounce = null;
    searchInput.addEventListener('input', () => {
      if (searchDebounce) clearTimeout(searchDebounce);
      searchDebounce = setTimeout(runSearch, 120);
    });

    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (searchDebounce) {
          clearTimeout(searchDebounce);
          searchDebounce = null;
          if (searchInput.value !== state.searchQuery) {
            runSearch();
            return;
          }
        }
        stepMatch(e.shiftKey ? -1 : 1);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        if (searchInput.value) {
          searchInput.value = '';
          runSearch();
        }
        searchInput.blur();
      }
    });

    // Global keyboard shortcuts
    const onKeyDown = (e) => {
      if (state.disposed) return;
      const target = (e.composedPath && e.composedPath()[0]) || e.target;
      const inEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInput.focus();
        searchInput.select();
        return;
      }

      if (inEditable) return;

      if (e.key === '/') {
        e.preventDefault();
        searchInput.focus();
        searchInput.select();
      } else if (e.key === '1') {
        setView('tree');
      } else if (e.key === '2') {
        setView('pretty');
      } else if (e.key === '3') {
        setView('raw');
      }
    };
    window.addEventListener('keydown', onKeyDown);

    function setData(parseResult, rawText) {
      state.ast = parseResult.ast;
      state.rawText = typeof rawText === 'string' ? rawText : '';
      state.xssiPrefix = parseResult.xssiPrefix || '';
      state.stats = parseResult.stats || null;
      state.prettyCache = null;
      state.selectedNodeId = null;
      state.selectedPath = [];

      seedInitialExpansion(state.ast, state.stats);
      updateMetrics();
      updateBreadcrumbs([]);

      if (state.searchQuery) {
        runSearch();
      } else {
        updateSearchUI();
        renderActiveView();
      }
    }

    function applySettings(nextSettings) {
      const merged = Object.assign({}, state.settings, nextSettings || {});
      state.settings = merged;
      state.sortKeys = Boolean(merged.sortKeys);
      btnSort.setAttribute('aria-pressed', String(state.sortKeys));
      themeSelect.value = merged.theme;
      app.dataset.theme = resolveEffectiveTheme(merged.theme);
      state.prettyCache = null;
      renderActiveView();
    }

    function dispose() {
      state.disposed = true;
      window.removeEventListener('keydown', onKeyDown);
      if (colorSchemeMq && colorSchemeMq.removeEventListener) {
        colorSchemeMq.removeEventListener('change', onSystemThemeChange);
      }
      if (state.toastTimer) clearTimeout(state.toastTimer);
      if (searchDebounce) clearTimeout(searchDebounce);
    }

    return {
      setData,
      setView,
      applySettings,
      expandAll,
      collapseToDepth,
      showToast,
      focusSearch: () => {
        searchInput.focus();
        searchInput.select();
      },
      dispose,
    };
  }

  ns.Viewer = { createViewer, injectStyles, copyToClipboard };
})(typeof globalThis !== 'undefined' ? globalThis : this);
