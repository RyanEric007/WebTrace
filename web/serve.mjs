import { api } from "./capture.mjs";
import { spawn } from "node:child_process";
import http from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { dirname, join, extname } from "node:path";
import { fileURLToPath } from "node:url";
const dir = dirname(fileURLToPath(import.meta.url));
const root = existsSync(join(dir, "dist/index.html")) ? join(dir, "dist") : dir;
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".wasm": "application/wasm",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webmanifest": "application/manifest+json",
};
http
  .createServer((req, res) => {
    if (req.headers.host === "127.0.0.1:8730" && req.url.startsWith("/api/"))
      return api(req, res);
    const f = req.url.split("?")[0].slice(1) || "index.html";
    if (
      req.headers.host !== "127.0.0.1:8730" ||
      !/^[-.\w]+$/.test(f) ||
      !types[extname(f)] ||
      !existsSync(join(root, f))
    )
      return res.writeHead(404).end();
    res.writeHead(200, {
      "Content-Type": types[extname(f)],
      "Cache-Control": "no-cache",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy":
        "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    });
    res.end(readFileSync(join(root, f)));
  })
  .listen(8730, "127.0.0.1", () => {
    const url = "http://127.0.0.1:8730/";
    console.log("WebTrace • " + url + " • Ctrl+C to stop");
    if (process.env.WEBTRACE_OPEN === "1") {
      if (process.platform === "darwin") spawn("open", [url]);
      if (process.platform === "win32") spawn("explorer.exe", [url]);
    }
  });
