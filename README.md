# WebTrace

![Version 1.0.0](https://img.shields.io/badge/version-1.0.0-71e6d1) ![Node.js 22+](https://img.shields.io/badge/Node.js-22%2B-285443) ![DuckDB WASM](https://img.shields.io/badge/DuckDB-WASM-f4d75a) ![Playwright](https://img.shields.io/badge/capture-Playwright-92c5ff)

I built WebTrace to answer a question about [DarkEntropy](https://darkentropy.org/). How much did switching to an animated portrait add to a page load? In a controlled replay, one extra request accounted for 1,927,312 decoded bytes.

WebTrace compares two page visits side by side. See which resources changed, compare screenshots, verify saved files and run SQL against requests in your browser.

![DarkEntropy-themed WebTrace dashboard ready to capture a page or import evidence](docs/overview.webp)

[Setup and privacy](web/README.md) · [Animated walkthrough](docs/tour.gif) · [Source](web/)

## Start WebTrace

Install [Node.js 22 or newer](https://nodejs.org/) and Chrome or Edge. Clone the repository or [download and extract the source](https://github.com/RyanEric007/WebTrace/archive/refs/heads/main.zip). Open the **web** directory.

| Platform | Launcher |
| --- | --- |
| Windows | Double-click [Start.cmd](web/Start.cmd). |
| macOS | Double-click [Start.command](web/Start.command). If extraction dropped executable permissions, run `bash Start.command` in Terminal from the web directory. |
| Linux | Run `npm ci && npm run build && npm start` in the web directory. |

The first launch downloads dependencies and builds the app. Keep the terminal open and visit [127.0.0.1:8730](http://127.0.0.1:8730/). Press **?** for help on the current screen or **Ctrl+K** / **⌘K** to jump between views.

## Try a comparison

1. In an empty investigation, choose **Load sample pair**. The sample models a portrait change with synthetic requests.
2. Open **Changes**. The new WebP appears in B. Check its byte count against the total difference.
3. Open **SQL workbench** and run the example query to compare requests by file type.
4. For a real comparison, create a new investigation, enter an authorized page address and capture it twice. Switch the second visit to **Reduced motion** to test how the page responds. Use **Visual diff** to compare screenshots.

<details>
<summary>Watch the sample investigation</summary>

![Loading sample data, comparing resources and running the SQL example](docs/tour.gif)

</details>

### What is a HAR?

An **HTTP Archive** records what the browser requested, how long each request took and what came back. In Chrome or Edge, open DevTools → Network, reload the page, then export a sanitized HAR. Choose **Import evidence** in WebTrace. Even sanitized archives can contain private URLs and response bodies.

## Which edition should I use?

| Capability | Web · recommended | Legacy Streamlit |
| --- | --- | --- |
| Launchers | Inside web | Repository root |
| Runtime | Node.js and a browser | Python and uv |
| Page capture | Local Playwright service | Python Playwright |
| Storage | IndexedDB and OPFS | SQLite and case folders |
| Analysis | Offline SQL, comparisons and notes | Original Python dashboard |
| Transfer | Open case folder | Select its cases/ID directory in the web app |

## How it works

```mermaid
flowchart TD
  A[Page capture] --> B[Local Playwright service]
  B --> C[Import worker]
  D[User-selected files] --> C
  C --> E[OPFS originals]
  C --> F[IndexedDB observations]
  F --> G[DuckDB and comparisons]
  E --> H[Integrity verification]
  G --> I[Reports]
```

## Privacy and recovery

Capture only pages you have permission to review. Live visits contact the site and its dependencies. The GET-only relay has limits, so some pages may be incomplete. Keep the service on localhost. The browser stores originals under their SHA-256 digests. Matching hashes establish file consistency, not authorship.

- **Storage → Export all evidence** creates an unencrypted ZIP. Review it before sharing. Export large cases individually under **Evidence**.
- **Storage** previews deletions and keeps files referenced by other observations. Reset requires typing RESET. Back up before deleting cases or clearing site data.
- **Reports** saves notes per investigation. Export Markdown for Obsidian or download CSV and JSON comparisons.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Capture unavailable | Keep the local launcher running and check Chrome or Edge is installed. |
| Missing observations | Use the original browser profile and the same localhost URL. |
| Older interface after an update | Close all WebTrace windows and reopen after the offline cache updates. Keep site data intact. |
| Site requires sign-in | Import a sanitized browser export instead. |

## v1.0.0

First unified release. Includes searchable help, a guided tour, contextual tips, keyboard navigation, copy controls, investigation notes and storage management. Existing browser storage keys are preserved.

### How to read the commit history

The early commit subjects used prototype numbers. The first unified release starts at **v1.0.0**. These milestones run from oldest to newest.

| Stage | Change |
| --- | --- |
| [Streamlit prototype · 2.0](https://github.com/RyanEric007/WebTrace/commit/700e0fb6816105cca51fc3646521ee688daf7220) | Added the capture dashboard and comparison tools. |
| [DarkEntropy theme](https://github.com/RyanEric007/WebTrace/commit/28d900f79a0215d8281dfddedfec21ca00e8fa98) | Added the interactive network background and comparison charts. |
| [Browser prototype · 3](https://github.com/RyanEric007/WebTrace/commit/721d8735d6556a89b21420975841aa1aa96f7b92) | Moved analysis into the browser with offline storage and DuckDB SQL. |
| [Integrated capture · 3.1](https://github.com/RyanEric007/WebTrace/commit/837f936971492782594a89b858bf8fbd67ba4c1e) | Connected Playwright to the browser dashboard and imported each capture automatically. |
| [Unified release · v1.0.0](https://github.com/RyanEric007/WebTrace/commit/cb5d28c7a32f2e7d7e3ba1ee892094d23b179183) | Added contextual help, investigation notes and storage controls. |

Next priorities are larger streaming imports and more automated browser tests. Run `npm test` from the web directory for parser and capture guard checks.

Built by [Ryan Johanides](https://github.com/RyanEric007). The interface draws on [Linear's design guide](https://getdesign.md/linear.app/design-md) and the network background from DarkEntropy. WebTrace uses [DuckDB-WASM](https://duckdb.org/), [Apache Arrow](https://arrow.apache.org/) and [Playwright](https://playwright.dev/).
