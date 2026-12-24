(function () {
  'use strict';

  const { Parser, Formatter, Storage } = globalThis.JsonPrism;

  const toggleEnabled = document.getElementById('toggle-enabled');
  const jsonInput = document.getElementById('json-input');
  const jsonStatus = document.getElementById('json-status');
  const jsonMeta = document.getElementById('json-meta');
  const errorBox = document.getElementById('error-box');
  const toastEl = document.getElementById('toast');

  const themeCards = Array.from(document.querySelectorAll('.theme-card'));
  const selectIndent = document.getElementById('select-indent');
  const optSort = document.getElementById('opt-sort');
  const optLines = document.getElementById('opt-lines');
  const optCounts = document.getElementById('opt-counts');
  const optUrls = document.getElementById('opt-urls');
  const optColors = document.getElementById('opt-colors');
  const optTimestamps = document.getElementById('opt-timestamps');

  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('visible'), 1600);
  }

  // Tabs
  const tabs = Array.from(document.querySelectorAll('.tab'));
  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const target = tab.dataset.tab;
      tabs.forEach((t) => {
        const active = t === tab;
        t.classList.toggle('active', active);
        t.setAttribute('aria-selected', String(active));
      });
      document.getElementById('panel-format').classList.toggle('active', target === 'format');
      document.getElementById('panel-settings').classList.toggle('active', target === 'settings');
    });
  });

  function validateInput() {
    const raw = jsonInput.value;
    if (!raw.trim()) {
      jsonStatus.textContent = 'Paste JSON to validate';
      jsonStatus.className = 'badge badge-idle';
      jsonMeta.textContent = '';
      errorBox.hidden = true;
      return null;
    }

    const res = Parser.parse(raw, { stripXssi: true });
    if (res.ok) {
      jsonStatus.textContent = 'Valid JSON';
      jsonStatus.className = 'badge badge-ok';
      jsonMeta.textContent =
        Formatter.formatBytes(res.stats.byteLength) +
        ' · ' +
        res.stats.nodeCount +
        ' nodes';
      errorBox.hidden = true;
      return res;
    }

    jsonStatus.textContent = 'Error at ' + res.error.line + ':' + res.error.column;
    jsonStatus.className = 'badge badge-err';
    jsonMeta.textContent = '';
    errorBox.hidden = false;
    errorBox.textContent = res.error.message + ' (line ' + res.error.line + ', col ' + res.error.column + ')';
    return null;
  }

  let validateTimer = null;
  jsonInput.addEventListener('input', () => {
    if (validateTimer) clearTimeout(validateTimer);
    validateTimer = setTimeout(validateInput, 100);
  });

  function transform(opts, msg) {
    const res = validateInput();
    if (!res) {
      showToast('Fix JSON syntax first');
      return;
    }
    jsonInput.value = Formatter.stringify(res.ast, opts);
    validateInput();
    if (msg) showToast(msg);
  }

  document.getElementById('btn-format-2').addEventListener('click', () => {
    transform({ indent: '2', minify: false }, 'Formatted (2 spaces)');
  });
  document.getElementById('btn-format-4').addEventListener('click', () => {
    transform({ indent: '4', minify: false }, 'Formatted (4 spaces)');
  });
  document.getElementById('btn-minify').addEventListener('click', () => {
    transform({ minify: true }, 'Minified JSON');
  });
  document.getElementById('btn-sort').addEventListener('click', () => {
    transform({ indent: selectIndent.value || '2', sortKeys: true }, 'Sorted keys A–Z');
  });
  document.getElementById('btn-copy').addEventListener('click', () => {
    if (!jsonInput.value) return;
    navigator.clipboard.writeText(jsonInput.value).then(() => showToast('Copied to clipboard'));
  });
  document.getElementById('btn-clear').addEventListener('click', () => {
    jsonInput.value = '';
    validateInput();
  });

  document.getElementById('btn-open-studio').addEventListener('click', () => {
    const url =
      typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL
        ? chrome.runtime.getURL('src/playground/playground.html')
        : '../playground/playground.html';
    if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.create) {
      chrome.tabs.create({ url });
    } else {
      window.open(url, '_blank');
    }
  });

  function syncSettingsUI(settings) {
    toggleEnabled.checked = Boolean(settings.enabled);
    selectIndent.value = settings.indent;
    optSort.checked = Boolean(settings.sortKeys);
    optLines.checked = Boolean(settings.showLineNumbers);
    optCounts.checked = Boolean(settings.showCounts);
    optUrls.checked = Boolean(settings.autoLinkUrls);
    optColors.checked = Boolean(settings.colorSwatches);
    optTimestamps.checked = Boolean(settings.timestampTooltips);
    themeCards.forEach((c) => {
      c.classList.toggle('active', c.dataset.theme === settings.theme);
    });
  }

  Storage.getSettings().then(syncSettingsUI);

  toggleEnabled.addEventListener('change', () => {
    Storage.saveSettings({ enabled: toggleEnabled.checked }).then(() => {
      showToast(toggleEnabled.checked ? 'Auto-format enabled' : 'Auto-format paused');
    });
  });

  themeCards.forEach((card) => {
    card.addEventListener('click', () => {
      const theme = card.dataset.theme;
      themeCards.forEach((c) => c.classList.toggle('active', c === card));
      Storage.saveSettings({ theme }).then(() => showToast('Theme: ' + theme));
    });
  });

  selectIndent.addEventListener('change', () => {
    Storage.saveSettings({ indent: selectIndent.value }).then(() => showToast('Saved indentation'));
  });

  [
    [optSort, 'sortKeys'],
    [optLines, 'showLineNumbers'],
    [optCounts, 'showCounts'],
    [optUrls, 'autoLinkUrls'],
    [optColors, 'colorSwatches'],
    [optTimestamps, 'timestampTooltips'],
  ].forEach(([el, key]) => {
    el.addEventListener('change', () => {
      const patch = {};
      patch[key] = el.checked;
      Storage.saveSettings(patch).then(() => showToast('Settings saved'));
    });
  });
})();
