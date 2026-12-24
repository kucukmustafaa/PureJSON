(function (root) {
  'use strict';

  const ns = (root.JsonPrism = root.JsonPrism || {});

  ns.VIEWER_CSS = `
:host {
  all: initial;
  display: block;
  width: 100%;
  height: 100%;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Inter", system-ui, sans-serif;
  color: var(--jp-fg);
  background: var(--jp-bg);
}

*, *::before, *::after {
  box-sizing: border-box;
}

.jp-app {
  --jp-font-ui: -apple-system, BlinkMacSystemFont, "Segoe UI", "Inter", system-ui, sans-serif;
  --jp-font-mono: "JetBrains Mono", "Fira Code", "SF Mono", "Cascadia Code", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;

  /* Default: Obsidian (Dark) */
  --jp-bg: #0b0f19;
  --jp-surface: #111827;
  --jp-surface-2: #172033;
  --jp-surface-hover: #1e293b;
  --jp-border: rgba(148, 163, 184, 0.14);
  --jp-border-strong: rgba(148, 163, 184, 0.28);
  --jp-fg: #e2e8f0;
  --jp-fg-muted: #94a3b8;
  --jp-fg-dim: #64748b;
  --jp-accent: #38bdf8;
  --jp-accent-2: #818cf8;
  --jp-accent-soft: rgba(56, 189, 248, 0.14);
  --jp-accent-border: rgba(56, 189, 248, 0.42);
  --jp-guide: rgba(148, 163, 184, 0.13);
  --jp-row-hover: rgba(148, 163, 184, 0.065);
  --jp-row-selected: rgba(56, 189, 248, 0.1);
  --jp-match-bg: rgba(250, 204, 21, 0.2);
  --jp-match-border: rgba(250, 204, 21, 0.55);
  --jp-match-active-bg: rgba(249, 115, 22, 0.34);
  --jp-match-active-border: #fb923c;
  --jp-warn: #fbbf24;
  --jp-warn-soft: rgba(251, 191, 36, 0.14);
  --jp-err: #f87171;
  --jp-err-soft: rgba(248, 113, 113, 0.15);
  --jp-ok: #34d399;
  --jp-shadow: 0 10px 28px rgba(0, 0, 0, 0.45);

  /* Syntax tokens */
  --jp-key: #7dd3fc;
  --jp-string: #86efac;
  --jp-link: #38bdf8;
  --jp-number: #fdba74;
  --jp-bool: #c4b5fd;
  --jp-null: #94a3b8;
  --jp-punct: #64748b;
  --jp-preview: #64748b;

  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
  background: var(--jp-bg);
  color: var(--jp-fg);
  font-family: var(--jp-font-ui);
  font-size: 13px;
  line-height: 1.45;
  position: relative;
  overflow: hidden;
  -webkit-font-smoothing: antialiased;
}

/* Paper (Light) */
.jp-app[data-theme="paper"] {
  --jp-bg: #f8fafc;
  --jp-surface: #ffffff;
  --jp-surface-2: #f1f5f9;
  --jp-surface-hover: #e2e8f0;
  --jp-border: rgba(15, 23, 42, 0.1);
  --jp-border-strong: rgba(15, 23, 42, 0.22);
  --jp-fg: #0f172a;
  --jp-fg-muted: #475569;
  --jp-fg-dim: #94a3b8;
  --jp-accent: #0284c7;
  --jp-accent-2: #6366f1;
  --jp-accent-soft: rgba(2, 132, 199, 0.1);
  --jp-accent-border: rgba(2, 132, 199, 0.35);
  --jp-guide: rgba(15, 23, 42, 0.1);
  --jp-row-hover: rgba(15, 23, 42, 0.04);
  --jp-row-selected: rgba(2, 132, 199, 0.08);
  --jp-match-bg: rgba(250, 204, 21, 0.35);
  --jp-match-border: rgba(202, 138, 4, 0.55);
  --jp-match-active-bg: rgba(249, 115, 22, 0.3);
  --jp-match-active-border: #ea580c;
  --jp-warn: #b45309;
  --jp-warn-soft: rgba(217, 119, 6, 0.12);
  --jp-err: #dc2626;
  --jp-err-soft: rgba(220, 38, 38, 0.1);
  --jp-ok: #059669;
  --jp-shadow: 0 10px 26px rgba(15, 23, 42, 0.14);

  --jp-key: #0369a1;
  --jp-string: #15803d;
  --jp-link: #0284c7;
  --jp-number: #c2410c;
  --jp-bool: #6d28d9;
  --jp-null: #64748b;
  --jp-punct: #94a3b8;
  --jp-preview: #94a3b8;
}

/* Nord */
.jp-app[data-theme="nord"] {
  --jp-bg: #242933;
  --jp-surface: #2e3440;
  --jp-surface-2: #353c4a;
  --jp-surface-hover: #3b4252;
  --jp-border: rgba(216, 222, 233, 0.11);
  --jp-border-strong: rgba(216, 222, 233, 0.22);
  --jp-fg: #eceff4;
  --jp-fg-muted: #b8c2d1;
  --jp-fg-dim: #7b88a1;
  --jp-accent: #88c0d0;
  --jp-accent-2: #81a1c1;
  --jp-accent-soft: rgba(136, 192, 208, 0.15);
  --jp-accent-border: rgba(136, 192, 208, 0.42);
  --jp-guide: rgba(216, 222, 233, 0.11);
  --jp-row-hover: rgba(216, 222, 233, 0.055);
  --jp-row-selected: rgba(136, 192, 208, 0.12);
  --jp-match-bg: rgba(235, 203, 139, 0.2);
  --jp-match-border: rgba(235, 203, 139, 0.55);
  --jp-match-active-bg: rgba(208, 135, 112, 0.35);
  --jp-match-active-border: #d08770;
  --jp-warn: #ebcb8b;
  --jp-warn-soft: rgba(235, 203, 139, 0.14);
  --jp-err: #bf616a;
  --jp-err-soft: rgba(191, 97, 106, 0.18);
  --jp-ok: #a3be8c;

  --jp-key: #88c0d0;
  --jp-string: #a3be8c;
  --jp-link: #8fbcbb;
  --jp-number: #d08770;
  --jp-bool: #b48ead;
  --jp-null: #7b88a1;
  --jp-punct: #6c7a96;
  --jp-preview: #7b88a1;
}

/* Tokyo Night */
.jp-app[data-theme="tokyo"] {
  --jp-bg: #16161e;
  --jp-surface: #1a1b26;
  --jp-surface-2: #222436;
  --jp-surface-hover: #292e42;
  --jp-border: rgba(169, 177, 214, 0.12);
  --jp-border-strong: rgba(169, 177, 214, 0.24);
  --jp-fg: #c0caf5;
  --jp-fg-muted: #9aa5ce;
  --jp-fg-dim: #565f89;
  --jp-accent: #7aa2f7;
  --jp-accent-2: #bb9af7;
  --jp-accent-soft: rgba(122, 162, 247, 0.15);
  --jp-accent-border: rgba(122, 162, 247, 0.45);
  --jp-guide: rgba(169, 177, 214, 0.11);
  --jp-row-hover: rgba(122, 162, 247, 0.06);
  --jp-row-selected: rgba(122, 162, 247, 0.12);
  --jp-match-bg: rgba(224, 175, 104, 0.22);
  --jp-match-border: rgba(224, 175, 104, 0.55);
  --jp-match-active-bg: rgba(255, 158, 100, 0.32);
  --jp-match-active-border: #ff9e64;
  --jp-warn: #e0af68;
  --jp-warn-soft: rgba(224, 175, 104, 0.14);
  --jp-err: #f7768e;
  --jp-err-soft: rgba(247, 118, 142, 0.15);
  --jp-ok: #9ece6a;

  --jp-key: #7dcfff;
  --jp-string: #9ece6a;
  --jp-link: #7aa2f7;
  --jp-number: #ff9e64;
  --jp-bool: #bb9af7;
  --jp-null: #565f89;
  --jp-punct: #565f89;
  --jp-preview: #565f89;
}

/* Toolbar */
.jp-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  background: var(--jp-surface);
  border-bottom: 1px solid var(--jp-border);
  position: relative;
  z-index: 20;
  flex-shrink: 0;
}

.jp-brand {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-weight: 650;
  font-size: 13px;
  letter-spacing: -0.015em;
  color: var(--jp-fg);
  padding-right: 4px;
  user-select: none;
}

.jp-brand-mark {
  width: 22px;
  height: 22px;
  border-radius: 6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, var(--jp-accent), var(--jp-accent-2));
  color: #0b0f19;
  font-family: var(--jp-font-mono);
  font-size: 11px;
  font-weight: 800;
  letter-spacing: -0.06em;
  flex-shrink: 0;
}

.jp-sep {
  width: 1px;
  height: 20px;
  background: var(--jp-border);
  flex-shrink: 0;
}

.jp-segmented {
  display: inline-flex;
  align-items: center;
  background: var(--jp-surface-2);
  border: 1px solid var(--jp-border);
  border-radius: 7px;
  padding: 2px;
  gap: 2px;
}

.jp-seg-btn {
  appearance: none;
  border: 0;
  background: transparent;
  color: var(--jp-fg-muted);
  font-family: var(--jp-font-ui);
  font-size: 11.5px;
  font-weight: 550;
  padding: 4px 9px;
  border-radius: 5px;
  cursor: pointer;
  transition: background 120ms ease, color 120ms ease;
  white-space: nowrap;
}

.jp-seg-btn:hover {
  color: var(--jp-fg);
}

.jp-seg-btn[aria-pressed="true"] {
  background: var(--jp-accent-soft);
  color: var(--jp-accent);
  box-shadow: inset 0 0 0 1px var(--jp-accent-border);
}

/* Search box */
.jp-search-wrap {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background: var(--jp-surface-2);
  border: 1px solid var(--jp-border);
  border-radius: 7px;
  padding: 2px 5px 2px 8px;
  flex: 1 1 200px;
  max-width: 390px;
  min-width: 160px;
  transition: border-color 140ms ease, box-shadow 140ms ease;
}

.jp-search-wrap:focus-within {
  border-color: var(--jp-accent-border);
  box-shadow: 0 0 0 2px var(--jp-accent-soft);
}

.jp-search-wrap.has-error {
  border-color: var(--jp-err);
  box-shadow: 0 0 0 2px var(--jp-err-soft);
}

.jp-search-icon {
  color: var(--jp-fg-dim);
  font-size: 12px;
  flex-shrink: 0;
  user-select: none;
  line-height: 1;
}

.jp-search-input {
  appearance: none;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--jp-fg);
  font-family: var(--jp-font-mono);
  font-size: 12px;
  width: 100%;
  min-width: 60px;
  padding: 3px 2px;
}

.jp-search-input::placeholder {
  color: var(--jp-fg-dim);
  font-family: var(--jp-font-ui);
}

.jp-search-count {
  font-family: var(--jp-font-mono);
  font-size: 11px;
  color: var(--jp-fg-muted);
  white-space: nowrap;
  padding: 0 4px;
  user-select: none;
}

.jp-search-count.is-empty {
  color: var(--jp-err);
}

.jp-icon-btn, .jp-btn {
  appearance: none;
  border: 1px solid var(--jp-border);
  background: var(--jp-surface-2);
  color: var(--jp-fg-muted);
  font-family: var(--jp-font-ui);
  font-size: 11.5px;
  font-weight: 550;
  border-radius: 6px;
  padding: 4px 8px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  transition: background 120ms ease, color 120ms ease, border-color 120ms ease;
  white-space: nowrap;
  line-height: 1.25;
}

.jp-icon-btn {
  padding: 3px 6px;
  font-family: var(--jp-font-mono);
  font-size: 11px;
  border-color: transparent;
  background: transparent;
  border-radius: 4px;
}

.jp-icon-btn:hover {
  background: var(--jp-surface-hover);
  color: var(--jp-fg);
}

.jp-icon-btn[aria-pressed="true"],
.jp-btn[aria-pressed="true"] {
  background: var(--jp-accent-soft);
  color: var(--jp-accent);
  border-color: var(--jp-accent-border);
}

.jp-btn:hover {
  background: var(--jp-surface-hover);
  color: var(--jp-fg);
  border-color: var(--jp-border-strong);
}

.jp-btn-primary {
  background: var(--jp-accent-soft);
  color: var(--jp-accent);
  border-color: var(--jp-accent-border);
}

.jp-btn-primary:hover {
  background: var(--jp-accent);
  color: #0b0f19;
  border-color: var(--jp-accent);
}

.jp-btn-compact {
  padding: 4px 6px;
  font-family: var(--jp-font-mono);
  font-size: 11px;
}

.jp-controls-group {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.jp-spacer {
  flex: 1 1 auto;
}

.jp-select {
  appearance: none;
  border: 1px solid var(--jp-border);
  background: var(--jp-surface-2);
  color: var(--jp-fg);
  font-family: var(--jp-font-ui);
  font-size: 11.5px;
  font-weight: 500;
  border-radius: 6px;
  padding: 4px 8px;
  cursor: pointer;
  outline: none;
}

.jp-select:hover, .jp-select:focus {
  border-color: var(--jp-border-strong);
}

.jp-regex-error {
  padding: 4px 12px;
  background: var(--jp-err-soft);
  color: var(--jp-err);
  border-bottom: 1px solid var(--jp-border);
  font-family: var(--jp-font-mono);
  font-size: 11.5px;
  flex-shrink: 0;
}

/* Main scroll container */
.jp-viewport {
  flex: 1 1 auto;
  min-height: 0;
  overflow: auto;
  position: relative;
  font-family: var(--jp-font-mono);
  font-size: 13px;
  line-height: 1.55;
  padding: 12px 14px 36px;
}

.jp-viewport::-webkit-scrollbar {
  width: 10px;
  height: 10px;
}

.jp-viewport::-webkit-scrollbar-track {
  background: transparent;
}

.jp-viewport::-webkit-scrollbar-thumb {
  background: var(--jp-border-strong);
  border-radius: 999px;
  border: 2px solid transparent;
  background-clip: padding-box;
}

.jp-viewport::-webkit-scrollbar-thumb:hover {
  background: var(--jp-fg-dim);
  border: 2px solid transparent;
  background-clip: padding-box;
}

/* Tree view */
.jp-tree {
  display: block;
  width: max-content;
  min-width: 100%;
}

.jp-node {
  position: relative;
}

.jp-children {
  margin-left: 11px;
  padding-left: 13px;
  border-left: 1px solid var(--jp-guide);
}

.jp-row {
  display: flex;
  align-items: center;
  min-height: 22px;
  padding: 1px 6px 1px 2px;
  border-radius: 5px;
  position: relative;
  white-space: pre;
  transition: background 90ms ease;
}

.jp-row:hover {
  background: var(--jp-row-hover);
}

.jp-row.is-selected {
  background: var(--jp-row-selected);
}

.jp-row.is-match {
  background: var(--jp-match-bg);
  box-shadow: inset 0 0 0 1px var(--jp-match-border);
}

.jp-row.is-match-active {
  background: var(--jp-match-active-bg);
  box-shadow: inset 0 0 0 1px var(--jp-match-active-border);
}

.jp-row.is-flash {
  animation: jp-flash 950ms ease;
}

@keyframes jp-flash {
  0% { background: var(--jp-accent-soft); box-shadow: inset 0 0 0 1px var(--jp-accent-border); }
  100% { background: transparent; box-shadow: none; }
}

.jp-toggle {
  appearance: none;
  border: 0;
  background: transparent;
  color: var(--jp-fg-dim);
  width: 16px;
  height: 16px;
  padding: 0;
  margin-right: 3px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 3px;
  cursor: pointer;
  flex-shrink: 0;
  font-size: 9px;
  transition: transform 110ms ease, color 110ms ease, background 110ms ease;
}

.jp-toggle:hover {
  color: var(--jp-fg);
  background: var(--jp-surface-hover);
}

.jp-toggle[aria-expanded="true"] {
  transform: rotate(90deg);
}

.jp-toggle-spacer {
  display: inline-block;
  width: 19px;
  flex-shrink: 0;
}

.jp-key {
  color: var(--jp-key);
  font-weight: 500;
  cursor: pointer;
}

.jp-key:hover {
  text-decoration: underline;
  text-underline-offset: 2px;
}

.jp-index {
  color: var(--jp-fg-dim);
  font-size: 11px;
  margin-right: 6px;
  user-select: none;
}

.jp-colon {
  color: var(--jp-punct);
  margin-right: 6px;
}

.jp-punct {
  color: var(--jp-punct);
}

.jp-str {
  color: var(--jp-string);
}

.jp-link {
  color: var(--jp-link);
  text-decoration: none;
  border-bottom: 1px dashed rgba(56, 189, 248, 0.45);
}

.jp-link:hover {
  text-decoration: underline;
  border-bottom-style: solid;
}

.jp-num {
  color: var(--jp-number);
}

.jp-bool {
  color: var(--jp-bool);
  font-weight: 550;
}

.jp-null {
  color: var(--jp-null);
  font-style: italic;
}

.jp-meta-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: 8px;
  padding: 0 6px;
  height: 17px;
  border-radius: 4px;
  font-family: var(--jp-font-ui);
  font-size: 10.5px;
  font-weight: 550;
  color: var(--jp-fg-muted);
  background: var(--jp-surface-2);
  border: 1px solid var(--jp-border);
  vertical-align: middle;
  user-select: none;
}

.jp-meta-badge.is-warn {
  color: var(--jp-warn);
  background: var(--jp-warn-soft);
  border-color: rgba(251, 191, 36, 0.35);
}

.jp-swatch {
  display: inline-block;
  width: 11px;
  height: 11px;
  border-radius: 3px;
  margin-right: 5px;
  vertical-align: -1px;
  border: 1px solid var(--jp-border-strong);
  flex-shrink: 0;
  background-image: linear-gradient(45deg, #94a3b844 25%, transparent 25%),
    linear-gradient(-45deg, #94a3b844 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, #94a3b844 75%),
    linear-gradient(-45deg, transparent 75%, #94a3b844 75%);
  background-size: 6px 6px;
  background-position: 0 0, 0 3px, 3px -3px, -3px 0;
  position: relative;
  overflow: hidden;
}

.jp-swatch-fill {
  position: absolute;
  inset: 0;
}

.jp-count {
  margin-left: 6px;
  font-family: var(--jp-font-ui);
  font-size: 11px;
  color: var(--jp-fg-dim);
  user-select: none;
}

.jp-preview {
  margin-left: 6px;
  color: var(--jp-preview);
  font-style: italic;
  font-size: 12px;
  max-width: 520px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.jp-closing-row {
  padding-left: 21px;
}

/* Hover actions without layout shift */
.jp-actions {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  margin-left: 10px;
  opacity: 0;
  pointer-events: none;
  transition: opacity 100ms ease;
}

.jp-row:hover .jp-actions,
.jp-row:focus-within .jp-actions,
.jp-row.is-selected .jp-actions {
  opacity: 1;
  pointer-events: auto;
}

.jp-action-pill {
  appearance: none;
  border: 1px solid var(--jp-border);
  background: var(--jp-surface);
  color: var(--jp-fg-muted);
  font-family: var(--jp-font-ui);
  font-size: 10px;
  font-weight: 600;
  padding: 1px 6px;
  border-radius: 4px;
  cursor: pointer;
  line-height: 1.4;
}

.jp-action-pill:hover {
  color: var(--jp-accent);
  border-color: var(--jp-accent-border);
  background: var(--jp-accent-soft);
}

/* Pretty / Raw code views */
.jp-code-view {
  display: flex;
  width: max-content;
  min-width: 100%;
  font-family: var(--jp-font-mono);
  font-size: 12.5px;
  line-height: 1.55;
}

.jp-gutter {
  display: flex;
  flex-direction: column;
  text-align: right;
  padding-right: 12px;
  margin-right: 12px;
  border-right: 1px solid var(--jp-border);
  color: var(--jp-fg-dim);
  user-select: none;
  flex-shrink: 0;
}

.jp-code-pre {
  margin: 0;
  padding: 0;
  font-family: inherit;
  font-size: inherit;
  line-height: inherit;
  white-space: pre;
  color: var(--jp-fg);
}

.jp-code-pre.is-raw {
  white-space: pre-wrap;
  word-break: break-all;
}

.jp-code-line-match {
  background: var(--jp-match-bg);
  border-radius: 2px;
  color: inherit;
}

.jp-code-line-match.is-active {
  background: var(--jp-match-active-bg);
  box-shadow: inset 0 0 0 1px var(--jp-match-active-border);
}

/* Empty search state */
.jp-empty {
  padding: 36px 20px;
  text-align: center;
  color: var(--jp-fg-muted);
  font-family: var(--jp-font-ui);
}

/* Status bar */
.jp-statusbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 6px 12px;
  background: var(--jp-surface);
  border-top: 1px solid var(--jp-border);
  font-size: 11.5px;
  color: var(--jp-fg-muted);
  flex-shrink: 0;
  min-height: 30px;
}

.jp-breadcrumbs {
  display: flex;
  align-items: center;
  gap: 2px;
  min-width: 0;
  overflow: hidden;
  flex: 1 1 auto;
  font-family: var(--jp-font-mono);
  font-size: 11.5px;
}

.jp-crumb {
  appearance: none;
  border: 0;
  background: transparent;
  color: var(--jp-fg-muted);
  font-family: inherit;
  font-size: inherit;
  padding: 1px 4px;
  border-radius: 4px;
  cursor: pointer;
  white-space: nowrap;
  max-width: 180px;
  overflow: hidden;
  text-overflow: ellipsis;
}

.jp-crumb:hover {
  background: var(--jp-surface-hover);
  color: var(--jp-accent);
}

.jp-crumb:last-child {
  color: var(--jp-fg);
  font-weight: 600;
}

.jp-crumb-sep {
  color: var(--jp-fg-dim);
  user-select: none;
  flex-shrink: 0;
}

.jp-metrics {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  white-space: nowrap;
  flex-shrink: 0;
  font-family: var(--jp-font-mono);
  font-size: 11px;
  color: var(--jp-fg-dim);
}

.jp-metric strong {
  color: var(--jp-fg-muted);
  font-weight: 600;
}

.jp-metric-warn {
  color: var(--jp-warn);
  font-family: var(--jp-font-ui);
  font-weight: 600;
}

/* Toast notification */
.jp-toast {
  position: fixed;
  bottom: 42px;
  right: 16px;
  background: var(--jp-surface-2);
  color: var(--jp-fg);
  border: 1px solid var(--jp-accent-border);
  box-shadow: var(--jp-shadow);
  padding: 7px 12px;
  border-radius: 8px;
  font-family: var(--jp-font-ui);
  font-size: 12px;
  font-weight: 550;
  pointer-events: none;
  opacity: 0;
  transform: translateY(8px);
  transition: opacity 160ms ease, transform 160ms ease;
  z-index: 100;
}

.jp-toast.is-visible {
  opacity: 1;
  transform: translateY(0);
}

/* Notice banner (e.g. auto-collapse) */
.jp-banner {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 12px;
  background: var(--jp-accent-soft);
  border-bottom: 1px solid var(--jp-accent-border);
  color: var(--jp-fg);
  font-family: var(--jp-font-ui);
  font-size: 11.5px;
  flex-shrink: 0;
}

.jp-banner-dismiss {
  margin-left: auto;
  appearance: none;
  border: 0;
  background: transparent;
  color: var(--jp-fg-muted);
  cursor: pointer;
  font-size: 13px;
  padding: 0 4px;
}

.jp-banner-dismiss:hover {
  color: var(--jp-fg);
}
`;
})(typeof globalThis !== 'undefined' ? globalThis : this);
