(function (root) {
  'use strict';

  const ns = root.JsonPrism;
  if (!ns || !ns.Detector || !ns.Parser || !ns.Storage || !ns.Viewer) {
    return;
  }

  const detected = ns.Detector.detectJsonDocument(document, location.href);
  if (!detected.isJson) {
    return;
  }

  ns.Storage.getSettings().then((settings) => {
    if (!settings.enabled) return;

    const parseResult = ns.Parser.parse(detected.rawText, { stripXssi: true });
    if (!parseResult.ok) {
      return;
    }

    const preEl = detected.preElement;
    const chromeFmtEl = detected.chromeFormatterElement;

    const prevPreDisplay = preEl.style.display;
    const prevChromeFmtDisplay = chromeFmtEl ? chromeFmtEl.style.display : '';
    const prevBodyMargin = document.body.style.margin;
    const prevBodyPadding = document.body.style.padding;
    const prevBodyOverflow = document.body.style.overflow;

    const mount = document.createElement('div');
    mount.id = 'purejson-root';
    mount.style.position = 'fixed';
    mount.style.inset = '0';
    mount.style.zIndex = '2147483640';
    mount.style.display = 'block';
    mount.style.width = '100vw';
    mount.style.height = '100vh';

    const shadow = mount.attachShadow({ mode: 'open' });

    // Restore floating button shown when viewing original response
    const restoreBtn = document.createElement('button');
    restoreBtn.type = 'button';
    restoreBtn.textContent = '{ } PureJSON';
    Object.assign(restoreBtn.style, {
      position: 'fixed',
      top: '12px',
      right: '14px',
      zIndex: '2147483647',
      display: 'none',
      padding: '7px 13px',
      borderRadius: '8px',
      border: '1px solid rgba(56, 189, 248, 0.5)',
      background: '#0f172a',
      color: '#e2e8f0',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif',
      fontSize: '12px',
      fontWeight: '600',
      cursor: 'pointer',
      boxShadow: '0 8px 24px rgba(0, 0, 0, 0.35)',
    });

    let showingOriginal = false;
    let disabledBySetting = false;

    function hideOriginal() {
      preEl.style.display = 'none';
      if (chromeFmtEl) chromeFmtEl.style.display = 'none';
      document.body.style.margin = '0';
      document.body.style.padding = '0';
      document.body.style.overflow = 'hidden';
      mount.style.display = 'block';
      restoreBtn.style.display = 'none';
      showingOriginal = false;
    }

    function showOriginal() {
      preEl.style.display = prevPreDisplay;
      if (chromeFmtEl) chromeFmtEl.style.display = prevChromeFmtDisplay;
      document.body.style.margin = prevBodyMargin;
      document.body.style.padding = prevBodyPadding;
      document.body.style.overflow = prevBodyOverflow;
      mount.style.display = 'none';
      restoreBtn.style.display = 'inline-block';
      showingOriginal = true;
    }

    restoreBtn.addEventListener('click', hideOriginal);

    document.body.appendChild(mount);
    document.body.appendChild(restoreBtn);
    hideOriginal();

    const viewer = ns.Viewer.createViewer({
      target: shadow,
      settings,
      showBrand: true,
      onShowOriginal: () => {
        if (showingOriginal) hideOriginal();
        else showOriginal();
      },
      onSettingsChange: (partial) => {
        ns.Storage.saveSettings(partial);
      },
    });

    viewer.setData(parseResult, detected.rawText);

    ns.Storage.onSettingsChanged((nextSettings) => {
      if (!nextSettings.enabled) {
        disabledBySetting = true;
        showOriginal();
        restoreBtn.style.display = 'none';
      } else {
        viewer.applySettings(nextSettings);
        if (disabledBySetting) {
          disabledBySetting = false;
          hideOriginal();
        }
      }
    });
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
