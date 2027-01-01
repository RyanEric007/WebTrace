# WebTrace v1.0.0 · All-in-one edition

Compare two observations locally with DuckDB-WASM, Apache Arrow, IndexedDB and the origin private file system (OPFS). The same launcher starts the interface and a loopback-only Playwright capture service. No Python required.

## Start

Use current Chrome or Edge and Node.js 22 or newer. In this directory run `npm ci`, `npm run build`, then `npm start`. If you have the prebuilt download, extract the ZIP and run Start.cmd on Windows, double-click Start.command on macOS, or `node serve.mjs` from the extracted folder. No npm install is needed for the prebuilt download.

Open **http://127.0.0.1:8730/** in your regular profile. Keep this exact address. Wait for **Offline ready** before disconnecting. Use the browser's Install option if available. The service worker caches the app and local DuckDB files. Reopen the launcher if the browser has cleared its cache. Close all tabs and reopen after updating. Opening index.html directly is unsupported.

## Investigate

- Choose **Load sample pair** for a synthetic example, or create a named investigation. A workspace groups observations in one browser profile. It is not an access control boundary.
- For existing captures, choose **Open case folder** and select a single legacy cases/ID directory with its manifest, requests and saved files. Repeat for the second observation. Nothing is changed in the original directory.
- Import a HAR, JSON request list, CSV with resource/url/path and optional status, kind, bytes, ms, utc, sha256, or English combined Nginx .log. Images and other files are indexed as single artifacts. Imported HTML is stored as bytes, never rendered as a live page. Web-Check compares saved JSON reports by top-level section. CyberChef opens a recipe link only when clicked.
- Choose A and B. Comparison uses paths without query strings and pairs duplicates in input order. Size accounting depends on the source. Nginx sent bytes and HAR body sizes may differ. Unknown sizes are excluded. Charts use independent scales. File hashes show byte equality only.
- Run trusted SELECT or WITH queries against requests. The engine runs in a separate worker with external access disabled. Use Stop engine to cancel. Results show at most 500 rows. The editor is for your own queries, not a sandbox for untrusted SQL.
- **Reports** exports derived CSV, JSON or Markdown. **Evidence** verifies B or exports a ZIP of B with the original files and derived rows. To restore, extract the archive and choose Open case folder on the folder containing webtrace.json. Record the original digest independently. ZIPs are unencrypted.
- Browser storage is local to this profile and origin. Raw originals can include cookies, tokens, private paths or personal data, even when the table omits queries. Use sanitized inputs and a dedicated profile. Browser storage may be cleared. Keep separate backups of each observation. Use Storage to preview and confirm deletions. Clearing site data removes all local cases for this origin.
- Input limit is 48 MiB per primary file and 100,000 structured rows. ZIP export is limited to 96 MiB of originals. Hashing streams in a worker, but structured parsing and ZIP export use memory. Interrupted imports may leave unreferenced content. The storage meter includes cached app files.

## Capture a website

Install Chrome or Edge in its standard location. Start the included launcher and wait for **Capture ready**. Type a domain or public page URL in the address box and press Enter. The first visit fills both selectors. A second visit becomes B and the previous visit becomes A. Inspect the viewport in Evidence, then use Visual diff, Changes or SQL. The backend runs only while the terminal stays open. An offline installation retains analysis and imports.

Only visit pages you administer or have permission to review. Each visit uses an isolated browser. The local relay requests public IPv4 HTTP(S) pages on standard ports, allows GET only, omits credentials and cookies and rejects query strings on the starting address. It does not crawl linked pages. Resource timing includes the relay. Signed-in sites, private hosts, proxy-only networks, compressed responses that ignore identity encoding, and pages requiring interactive challenges may not work. Maximum 250 recorded requests, 8 MiB per response and 32 MiB aggregate. Capture may be partial. Keep the server on localhost. Never expose the capture service on your network.

For upgrades, stop older launchers, close previous WebTrace tabs and reopen the app. If an older cached interface appears, close all WebTrace windows and reopen once the service worker has updated. Do not clear site data. Browser storage remains tied to the same browser profile and local URL.

## Development

Run npm test for parser and comparison tests. The build bundles dependencies locally. Arrow's null check is substituted with Set membership to avoid JavaScript string evaluation. Background effects follow the device motion preference. The header has no deployment or overflow menu.

On macOS, if executable permissions were lost during extraction, open Terminal in the web directory and run `bash Start.command`. The launcher looks for Node in the standard Apple Silicon and Intel Homebrew paths. If Safari opens by default, copy the printed address into Chrome or Edge. Use the same browser profile on future launches to see your cases.

## Help and backups

Press **?** for the current screen, **Ctrl+K** or **⌘K** to switch views, and **Escape** to close. Help & Documentation also contains a searchable glossary, guided tour and troubleshooting. The sidebar toggle is beside the DarkEntropy label. Use the small information buttons by hovering, tapping or moving keyboard focus to them.

Under **Reports**, notes are saved per investigation in local storage and included in Markdown. **Storage → Export all evidence** creates a private unencrypted ZIP with one folder per observation and a notes.json file. Extract it, then use **Open case folder** on each individual observation directory in the desired investigation. Restore notes manually from notes.json. If original files exceed the 96 MiB bulk limit, export observations individually under Evidence and save notes separately.

The deletion preview counts original files that lose their last reference. It does not estimate database overhead or offline app files. Clear demo data removes only observations marked as samples by this release. Older examples can be deleted individually. Factory reset requires typing RESET and removes all WebTrace observations, notes and preferences on this origin. It keeps the offline application. Close other WebTrace tabs first. No operation removes source files outside the browser.
