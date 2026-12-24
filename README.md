# PureJSON

[![CI](https://github.com/kucukmustafaa/PureJSON/actions/workflows/ci.yml/badge.svg)](https://github.com/kucukmustafaa/PureJSON/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

A sleek, dependency-free Manifest V3 browser extension: JSON beautifier, interactive tree inspector, and live split-pane studio.

## Screenshots

**Tree view (dark)**

![Tree view, dark theme](docs/tree-obsidian.png)

**Tree view (light)**

![Tree view, light theme](docs/tree-paper.png)

**Live Studio**

![Live Studio](docs/studio.png)

## Features

- **Automatic JSON detection**: Safely detects `application/json`, `application/*+json`, `text/json` and local `.json` files. Regular web pages (`text/html`) are never touched. Compatible with Chrome's built-in `.json-formatter-container`.
- **Lossless RFC 8259 parser**: Preserves and flags integers beyond `Number.MAX_SAFE_INTEGER` (e.g. 64-bit Snowflake IDs). Automatically strips the `)]}'\n` XSSI prefix used by Google APIs.
- **Shadow DOM & CSP friendly**: Fully isolated from page CSS; uses `adoptedStyleSheets` so it works even under strict `style-src` policies.
- **XSS-safe rendering**: Keys and values are never injected via `innerHTML`; only `createElement` + `textContent` are used.
- **3 view modes**: **Tree**, **Pretty** (line numbers, syntax colors) and **Raw**.
- **Search & filtering**: Real-time search, `Aa` (case sensitive), `.*` (regex with error reporting), **Filter** (show only matching branches), next/previous match navigation.
- **Rich value previews**: Clickable `http/https` URLs, CSS color swatches (`#hex`, `rgb()`, `hsl()`), ISO-8601 and Unix timestamp (s/ms) badges with local/UTC tooltips.
- **Interactive JSONPath**: Hover `Copy` / `Path` buttons and a clickable JSONPath breadcrumb in the status bar.
- **5 themes**: `System`, `Obsidian`, `Paper`, `Nord`, `Tokyo`.
- **Quick Format popup & full Studio**: Quick validation/formatting from the toolbar icon, plus a full-screen drag & drop split-pane studio.

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `/` or `Cmd/Ctrl + K` | Focus the search box |
| `Enter` / `Shift + Enter` | Next / previous match |
| `Esc` | Clear search and exit |
| `1` / `2` / `3` | Switch to Tree / Pretty / Raw view |

## Installation (Chrome / Edge / Brave)

1. Download the latest `purejson-*.zip` from [Releases](https://github.com/kucukmustafaa/PureJSON/releases) and unzip it (or clone this repository).
2. Open `chrome://extensions`.
3. Enable **Developer mode** (top right).
4. Click **Load unpacked** and select the extracted/cloned folder.

## Development

Requires Node.js 20+. There are no runtime or dev dependencies.

```bash
npm test         # run all tests with Node's built-in test runner
npm run icons    # regenerate icons (SVG + 16/32/48/128 PNG)
npm run build    # package the extension into dist/purejson-<version>.zip
```

## CI / CD

GitHub Actions ([ci.yml](.github/workflows/ci.yml)) runs tests and builds the extension zip on every push and pull request. Pushing a tag like `v1.0.0` also publishes the zip as a GitHub Release.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
