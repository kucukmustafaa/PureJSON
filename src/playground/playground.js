(function () {
  'use strict';

  const { Parser, Formatter, Storage, Viewer } = globalThis.JsonPrism;

  const rawInput = document.getElementById('raw-input');
  const inputStatus = document.getElementById('input-status');
  const errorBanner = document.getElementById('error-banner');
  const emptyState = document.getElementById('empty-state');
  const viewerHost = document.getElementById('viewer-host');
  const dropZone = document.getElementById('drop-zone');
  const fileInput = document.getElementById('file-input');
  const split = document.getElementById('split');
  const paneLeft = document.getElementById('pane-left');
  const splitter = document.getElementById('splitter');

  const SAMPLE_JSON = `{
  "service": "purejson",
  "version": "1.0.0",
  "healthy": true,
  "snowflakeId": 1874920194827194369,
  "updatedAt": "2026-12-24T08:51:53Z",
  "epochSeconds": 1766566313,
  "brandColors": {
    "cyan": "#38bdf8",
    "violet": "#818cf8",
    "overlay": "rgba(15, 23, 42, 0.72)"
  },
  "links": {
    "spec": "https://datatracker.ietf.org/doc/html/rfc8259",
    "mdn": "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/JSON"
  },
  "features": [
    { "id": 1, "name": "Lossless 64-bit integers", "enabled": true },
    { "id": 2, "name": "Regex & filter search", "enabled": true },
    { "id": 3, "name": "Color swatches & timestamps", "enabled": true }
  ],
  "notes": null
}`;

  const shadow = viewerHost.attachShadow({ mode: 'open' });
  let viewer = null;
  let lastValidResult = null;
  let currentSettings = Object.assign({}, Storage.DEFAULT_SETTINGS);

  function renderFromInput() {
    const raw = rawInput.value;
    if (!raw.trim()) {
      inputStatus.textContent = 'Empty';
      inputStatus.className = 'status-badge';
      errorBanner.hidden = true;
      emptyState.hidden = false;
      lastValidResult = null;
      return;
    }

    const res = Parser.parse(raw, { stripXssi: true });
    if (res.ok) {
      lastValidResult = res;
      inputStatus.textContent =
        'Valid · ' + Formatter.formatBytes(res.stats.byteLength);
      inputStatus.className = 'status-badge is-ok';
      errorBanner.hidden = true;
      emptyState.hidden = true;
      if (viewer) viewer.setData(res, raw);
    } else {
      inputStatus.textContent =
        'Syntax error ' + res.error.line + ':' + res.error.column;
      inputStatus.className = 'status-badge is-err';
      errorBanner.hidden = false;
      const caretLine = ' '.repeat(res.error.snippet.caret) + '^';
      errorBanner.textContent =
        'Line ' +
        res.error.line +
        ', Col ' +
        res.error.column +
        ' — ' +
        res.error.message +
        '\n' +
        res.error.snippet.text +
        '\n' +
        caretLine;
    }
  }

  let debounceTimer = null;
  rawInput.addEventListener('input', () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(renderFromInput, 150);
  });

  // Toolbar buttons
  document.getElementById('btn-format').addEventListener('click', () => {
    if (!lastValidResult) return renderFromInput();
    rawInput.value = Formatter.stringify(lastValidResult.ast, {
      indent: currentSettings.indent,
      minify: false,
    });
    renderFromInput();
    if (viewer) viewer.showToast('Formatted input');
  });

  document.getElementById('btn-minify').addEventListener('click', () => {
    if (!lastValidResult) return renderFromInput();
    rawInput.value = Formatter.stringify(lastValidResult.ast, { minify: true });
    renderFromInput();
    if (viewer) viewer.showToast('Minified input');
  });

  document.getElementById('btn-sort').addEventListener('click', () => {
    if (!lastValidResult) return renderFromInput();
    rawInput.value = Formatter.stringify(lastValidResult.ast, {
      indent: currentSettings.indent,
      sortKeys: true,
    });
    renderFromInput();
    if (viewer) viewer.showToast('Sorted keys A–Z');
  });

  document.getElementById('btn-sample').addEventListener('click', () => {
    rawInput.value = SAMPLE_JSON;
    renderFromInput();
  });

  document.getElementById('btn-clear').addEventListener('click', () => {
    rawInput.value = '';
    renderFromInput();
  });

  // File upload & Drag & Drop
  function loadFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      rawInput.value = String(reader.result || '');
      renderFromInput();
      if (viewer) viewer.showToast('Loaded ' + file.name);
    };
    reader.readAsText(file);
  }

  fileInput.addEventListener('change', () => {
    if (fileInput.files && fileInput.files[0]) {
      loadFile(fileInput.files[0]);
      fileInput.value = '';
    }
  });

  ['dragenter', 'dragover'].forEach((evt) => {
    dropZone.addEventListener(evt, (e) => {
      e.preventDefault();
      e.stopPropagation();
      dropZone.classList.add('is-dragging');
    });
  });

  ['dragleave', 'drop'].forEach((evt) => {
    dropZone.addEventListener(evt, (e) => {
      e.preventDefault();
      e.stopPropagation();
      dropZone.classList.remove('is-dragging');
      if (evt === 'drop' && e.dataTransfer && e.dataTransfer.files[0]) {
        loadFile(e.dataTransfer.files[0]);
      }
    });
  });

  // Draggable splitter
  let isDragging = false;
  splitter.addEventListener('mousedown', (e) => {
    e.preventDefault();
    isDragging = true;
    splitter.classList.add('is-dragging');
    document.body.style.cursor = 'col-resize';
  });

  window.addEventListener('mousemove', (e) => {
    if (!isDragging) return;
    const rect = split.getBoundingClientRect();
    const pct = ((e.clientX - rect.left) / rect.width) * 100;
    const clamped = Math.max(20, Math.min(72, pct));
    paneLeft.style.width = clamped + '%';
  });

  window.addEventListener('mouseup', () => {
    if (!isDragging) return;
    isDragging = false;
    splitter.classList.remove('is-dragging');
    document.body.style.cursor = '';
  });

  // Initialize viewer with synced settings
  Storage.getSettings().then((settings) => {
    currentSettings = settings;
    viewer = Viewer.createViewer({
      target: shadow,
      settings,
      showBrand: false,
      onSettingsChange: (partial) => {
        Storage.saveSettings(partial).then((next) => {
          currentSettings = next;
        });
      },
    });
    rawInput.value = SAMPLE_JSON;
    renderFromInput();
  });

  Storage.onSettingsChanged((nextSettings) => {
    currentSettings = nextSettings;
    if (viewer) viewer.applySettings(nextSettings);
  });
})();
