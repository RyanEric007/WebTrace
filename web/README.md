# WebTrace 3.0 · Browser edition

Compare two observations locally with DuckDB-WASM, Apache Arrow, IndexedDB and the origin private file system (OPFS). The Streamlit app in the repository root remains available for capture and compatibility.

## Start

Use current Chrome or Edge and Node.js 22 or newer. In this directory run `npm ci`, `npm run build`, then `npm start`. If you have the prebuilt download, extract the ZIP and run Start.cmd on Windows, double-click Start.command on macOS, or `node serve.mjs` from the extracted folder. No npm install is needed for the prebuilt download.

Open **http://127.0.0.1:8730/** in your regular profile. Keep this exact address. Wait for **Offline ready** before disconnecting. Use the browser's Install option if available. The service worker caches the app and local DuckDB files. Reopen the launcher if the browser has cleared its cache. Close all tabs and reopen after updating. Opening index.html directly is unsupported.

## Investigate

- Choose **Load sample pair** for a synthetic example, or create a named investigation. A workspace groups observations in one browser profile. It is not an access control boundary.
- For existing captures, choose **Open case folder** and select a single v2 cases/ID directory with its manifest, requests and saved files. Repeat for the second observation. Nothing is changed in the original directory.
- Import a HAR, JSON request list, CSV with resource/url/path and optional status, kind, bytes, ms, utc, sha256, or English combined Nginx .log. Images and other files are indexed as single artifacts. Imported HTML is stored as bytes, never rendered as a live page. Web-Check compares saved JSON reports by top-level section. CyberChef opens a recipe link only when clicked.
- Choose A and B. Comparison uses paths without query strings and pairs duplicates in input order. Size accounting depends on the source. Nginx sent bytes and HAR body sizes may differ. Unknown sizes are excluded. Charts use independent scales. File hashes show byte equality only.
- Run trusted SELECT or WITH queries against requests. The engine runs in a separate worker with external access disabled. Use Stop engine to cancel. Results show at most 500 rows. The editor is for your own queries, not a sandbox for untrusted SQL.
- **Reports** exports derived CSV, JSON or Markdown. **Evidence** verifies B or exports a ZIP of B with the original files and derived rows. To restore, extract the archive and choose Open case folder on the folder containing webtrace.json. Record the original digest independently. ZIPs are unencrypted.
- Browser storage is local to this profile and origin. Raw originals can include cookies, tokens, private paths or personal data, even when the table omits queries. Use sanitized inputs and a dedicated profile. Browser storage may be cleared. Keep separate backups of each observation. Deleting an investigation is not yet supported. Clearing site data removes all local cases for this origin.
- Input limit is 48 MiB per primary file and 100,000 structured rows. ZIP export is limited to 96 MiB of originals. Hashing streams in a worker, but structured parsing and ZIP export use memory. Interrupted imports may leave unreferenced content. The storage meter includes cached app files.

## Capture and deployment

The static browser app has no capture endpoint, remote monitoring or scheduled jobs. For live capture use the root Start.cmd or run the following from the repository root after installing uv.

```sh
uv sync --locked
uv run --locked playwright install chromium --only-shell
uv run --locked python core.py --url https://example.org/
```

Only capture pages you have permission to review. The site you visit can log requests. Import the resulting case folder in the browser edition. For self-hosting use a dedicated HTTPS origin and serve only dist, with application/wasm for wasm files. Never serve cases or the repository root.

## Development

Run npm test for parser and comparison tests. The build bundles dependencies locally. Arrow's null check is substituted with Set membership to avoid JavaScript string evaluation. Background effects follow the device motion preference. The header has no deployment or overflow menu.

On macOS, if executable permissions were lost during extraction, open Terminal in the web directory and run `bash Start.command`. The launcher looks for Node in the standard Apple Silicon and Intel Homebrew paths. If Safari opens by default, copy the printed address into Chrome or Edge. Use the same browser profile on future launches to see your cases.
