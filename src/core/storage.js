(function (root) {
  'use strict';

  const ns = (root.JsonPrism = root.JsonPrism || {});

  const STORAGE_KEY = 'jsonPrismSettings';

  const DEFAULT_SETTINGS = {
    enabled: true,
    theme: 'system', // 'system' | 'obsidian' | 'paper' | 'nord' | 'tokyo'
    indent: '2', // '2' | '4' | 'tab'
    sortKeys: false,
    showLineNumbers: true,
    showCounts: true,
    autoLinkUrls: true,
    colorSwatches: true,
    timestampTooltips: true,
    collapseThreshold: 1500,
  };

  function hasChromeStorage() {
    return (
      typeof chrome !== 'undefined' &&
      chrome &&
      chrome.storage &&
      chrome.storage.sync
    );
  }

  function sanitizeSettings(partial) {
    const out = Object.assign({}, DEFAULT_SETTINGS);
    if (!partial || typeof partial !== 'object') return out;
    if (typeof partial.enabled === 'boolean') out.enabled = partial.enabled;
    if (['system', 'obsidian', 'paper', 'nord', 'tokyo'].includes(partial.theme)) {
      out.theme = partial.theme;
    }
    if (['2', '4', 'tab'].includes(partial.indent)) {
      out.indent = partial.indent;
    }
    if (typeof partial.sortKeys === 'boolean') out.sortKeys = partial.sortKeys;
    if (typeof partial.showLineNumbers === 'boolean') out.showLineNumbers = partial.showLineNumbers;
    if (typeof partial.showCounts === 'boolean') out.showCounts = partial.showCounts;
    if (typeof partial.autoLinkUrls === 'boolean') out.autoLinkUrls = partial.autoLinkUrls;
    if (typeof partial.colorSwatches === 'boolean') out.colorSwatches = partial.colorSwatches;
    if (typeof partial.timestampTooltips === 'boolean') out.timestampTooltips = partial.timestampTooltips;
    if (typeof partial.collapseThreshold === 'number' && partial.collapseThreshold >= 100) {
      out.collapseThreshold = partial.collapseThreshold;
    }
    return out;
  }

  function getSettings() {
    return new Promise((resolve) => {
      if (hasChromeStorage()) {
        try {
          chrome.storage.sync.get(DEFAULT_SETTINGS, (items) => {
            if (chrome.runtime && chrome.runtime.lastError) {
              resolve(Object.assign({}, DEFAULT_SETTINGS));
              return;
            }
            resolve(sanitizeSettings(items));
          });
          return;
        } catch {
          // Fall through to localStorage
        }
      }
      try {
        const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
        if (raw) {
          resolve(sanitizeSettings(JSON.parse(raw)));
          return;
        }
      } catch {
        // Ignore storage errors
      }
      resolve(Object.assign({}, DEFAULT_SETTINGS));
    });
  }

  function saveSettings(partial) {
    return new Promise((resolve) => {
      getSettings().then((current) => {
        const next = sanitizeSettings(Object.assign({}, current, partial));
        if (hasChromeStorage()) {
          try {
            chrome.storage.sync.set(next, () => {
              resolve(next);
            });
            return;
          } catch {
            // Fall through to localStorage
          }
        }
        try {
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
          }
        } catch {
          // Ignore
        }
        resolve(next);
      });
    });
  }

  function onSettingsChanged(callback) {
    if (typeof callback !== 'function') return () => {};
    if (hasChromeStorage() && chrome.storage.onChanged) {
      const listener = (changes, areaName) => {
        if (areaName !== 'sync') return;
        const keys = Object.keys(DEFAULT_SETTINGS);
        if (keys.some((k) => Object.prototype.hasOwnProperty.call(changes, k))) {
          getSettings().then(callback);
        }
      };
      chrome.storage.onChanged.addListener(listener);
      return () => chrome.storage.onChanged.removeListener(listener);
    }
    return () => {};
  }

  const Storage = {
    DEFAULT_SETTINGS,
    getSettings,
    saveSettings,
    sanitizeSettings,
    onSettingsChanged,
  };

  ns.Storage = Storage;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Storage;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
