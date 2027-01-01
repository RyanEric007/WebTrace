# WebTrace 3.1

Capture a public webpage, compare screenshots and requests, verify saved files with SHA-256, and query the evidence locally with DuckDB-WASM. One launcher starts the dashboard and Playwright capture service.

## Quick start

1. Install Node.js 22 or newer and Chrome or Edge. Clone this repository or download and extract the source ZIP.
2. Open the **web** folder. On Windows, double-click [Start.cmd](web/Start.cmd). On macOS, double-click [Start.command](web/Start.command). If the executable bit was lost, run `bash web/Start.command` from the repository root.
3. The first launch installs dependencies and builds the app. Keep the terminal open and visit [WebTrace on localhost](http://127.0.0.1:8730/).
4. When **Capture ready** appears, enter a page you have permission to review and press **Capture page**. Repeat to compare the two visits, or use **Load sample pair** for a synthetic example.

The browser stores evidence in the current profile. Back up your cases before clearing site data. Live capture requires the local service. Imports and SQL work offline once the app has cached its files.

[Setup, privacy and capture limits](web/README.md) · [Browser source](web/)

The launchers at the repository root still start the legacy Streamlit dashboard. To bring an existing case into 3.1, use **Open case folder** and select a single case directory.

## WebTrace 2.0 · DarkEntropy edition

The layout draws on the [Linear design guide](https://getdesign.md/linear.app/design-md) from [Awesome Design MD](https://github.com/voltagent/awesome-design-md). The animated background adapts the DarkEntropy network effect. Toggle Network background under Workspace or use system reduced motion. Capture motion is independent. The bars show the 16 largest values per card, scaled independently.

I built WebTrace to answer a question about my [portfolio](https://darkentropy.org/). How much did switching to an animated portrait change what the browser loaded?

In a controlled replay, enabling effects added one request and 1,927,312 decoded bytes. WebTrace lets you repeat that comparison on pages you manage, inspect individual responses and verify saved artifacts with SHA-256.

## Quick start

Install [uv](https://docs.astral.sh/uv/) and clone this repository. On Windows, run `Start.cmd` from the project folder. On macOS or Linux, use the commands under Developer notes.

For a first comparison, capture the same page with **Reduced motion** and then **Effects enabled**. Select those observations as A and B. Check **Changes** for new requests and **Visual diff** for changes in the rendered page.

## Upgrade on Windows
Stop the previous Streamlit process with Ctrl+C. Copy your existing WebTrace folder to a private backup location. Extract the contents of WebTrace-2.zip directly into the existing project directory beside the cases folder, replacing application files. The archive intentionally contains no cases, database or virtual environment. Run Start.cmd with uv installed. Open http://127.0.0.1:8501 if needed. The first run needs internet access for packages and Playwright Chromium. No separate pip installation is needed. For a new install extract into an empty folder, then capture or import your first case.

## Work through a case
1. Enter a public page URL without credentials, query or fragment. Use an authorized page. Capture opens a fresh Chromium profile and waits 3.5 seconds after load. This visits one page and its normal dependencies and can cause ordinary third-party requests and server logs. It does not follow links across a site. Keep this app bound to localhost. Never enter untrusted internal or privileged URLs.
2. Alternatively import saved UTF-8 HTML, a sanitized HAR or a single-host English combined Nginx access log. Set the page address before importing HTML or a log to identify its source. HAR grouping uses the first request host. Prior DarkEntropy cases retain their original labels. A new collection starts with one record, so select the same observation twice for single-page analysis. Use All observations to compare domains.
3. Open Page report to see original and rendered metadata, headings, alt attribute counts, requests, sizes and errors. Saved HTML has no HTTP status. Changes pairs repeated paths in observed order after dropping queries. A missing path does not prove deletion. Comparisons of browser body bytes, HAR content sizes and Nginx sent bytes have different meanings. Replays are simulated deliveries.
4. Decode lets you pick any stored artifact from B. Saved page source, DOM and same-host bodies are included in browser cases. HAR and log imports retain derived rows and an input hash, not private original bodies. Candidate suggestions inspect up to 100,000 text characters, limited to 60 printable matches. Hex, Base64, HTML and URL decoding are local. False positives are possible. Reuse an output as input for another layer. No code is executed by the decoder. Downloaded data is untrusted.
5. CyberChef opens a recipe without evidence in the URL. Drop a downloaded copy into the Input pane and paste a SHA-256 result back for comparison. Use an offline copy for private data.
6. Web-Check accepts one saved JSON report for inspection or two to compare normalized top-level sections. It also works with a separately running, self-hosted Web-Check instance exposing the social-tags endpoint on 127.0.0.1 (port 3000 by default). Confirm the displayed page address and press Fetch social preview metadata. This is a new request by Web-Check, independent of B. Only social tags are requested, not a complete scan. Save JSON before closing. Neither external product is bundled.
7. Reports exports Markdown, JSON and CSV. Review all paths before sharing. Store cases outside public directories. Raw HTML, screenshots, paths, metadata, and scripts can contain private content. The local SQLite index and manifests detect accidental changes, not independent proof of custody. Keep independent copies of hashes, original inputs, timestamps and notes. Do not open captured HTML as trusted content.

## Developer notes
Run uv sync --locked, uv run --locked playwright install chromium --only-shell and uv run --locked streamlit run app.py from the project directory. Run uv run --locked python tests.py --browser for local smoke tests. The Web-Check test uses a local mock. Command-line capture uses uv run --locked python core.py --url https://example.org/ with optional --reduced. The default remains DarkEntropy. No schedules are installed.
