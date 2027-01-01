import { chromium } from "playwright-core";
import ipaddr from "ipaddr.js";
import { lookup } from "node:dns/promises";
import { createHash } from "node:crypto";
import https from "node:https";
import http from "node:http";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
const hash = (b) => createHash("sha256").update(b).digest("hex");
const now = () => new Date().toISOString();
export function address(input, entry = true) {
  const s = String(input || "").trim();
  if (!s || s.length > 4096 || /[\\\s]/.test(s))
    throw Error("Enter a public site address.");
  const u = new URL(/^[a-z]+:\/\//i.test(s) ? s : "https://" + s);
  if (
    !["http:", "https:"].includes(u.protocol) ||
    u.username ||
    u.password ||
    u.port ||
    !u.hostname.includes(".") ||
    u.hostname.endsWith(".local") ||
    (entry && u.search)
  )
    throw Error(
      "Use a public HTTP or HTTPS page without credentials, ports or a query string.",
    );
  if (ipaddr.isValid(u.hostname) && !publicIP(u.hostname))
    throw Error("Private addresses are unavailable.");
  u.hash = "";
  return u;
}
export function publicIP(ip) {
  return ipaddr.process(ip).range() === "unicast";
}
export function executable() {
  const win = ["PROGRAMFILES", "PROGRAMFILES(X86)", "LOCALAPPDATA"].flatMap(
    (key) =>
      process.env[key]
        ? [
            join(process.env[key], "Google/Chrome/Application/chrome.exe"),
            join(process.env[key], "Microsoft/Edge/Application/msedge.exe"),
          ]
        : [],
  );
  const mac = ["/Applications", join(homedir(), "Applications")].flatMap(
    (dir) =>
      ["Google Chrome", "Microsoft Edge", "Chromium"].map((name) =>
        join(dir, name + ".app", "Contents/MacOS", name),
      ),
  );
  return [
    ...win,
    ...mac,
    chromium.executablePath(),
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
  ].find((p) => existsSync(p));
}
// Pin each request to a validated public IPv4 address. Chromium has no direct network fallback.
async function fetchAsset(url, headers, signal, budget) {
  const records = await lookup(url.hostname, { family: 4, all: true });
  if (!records.length || records.some((x) => !publicIP(x.address)))
    throw Error("Destination is not public");
  const { address: ip } = records[0];
  return new Promise((resolve, reject) => {
    const req = (url.protocol === "https:" ? https : http).get(
      url,
      {
        signal,
        agent: false,
        family: 4,
        lookup: (_h, _o, cb) => cb(null, ip, 4),
        headers: {
          "user-agent": headers["user-agent"] || "WebTrace",
          accept: headers.accept || "*/*",
          "accept-language": "en-US,en;q=0.9",
          "accept-encoding": "identity",
        },
      },
      (res) => {
        const chunks = [];
        let n = 0;
        res.on("data", (part) => {
          n += part.length;
          budget.bytes += part.length;
          if (n > 8 * 1024 ** 2 || budget.bytes > 32 * 1024 ** 2)
            res.destroy(Error("Capture size limit reached"));
          else chunks.push(part);
        });
        res.on("error", reject);
        res.on("end", () => {
          const h = {};
          for (const k of [
            "content-type",
            "content-encoding",
            "location",
            "access-control-allow-origin",
            "content-security-policy",
            "x-content-type-options",
            "cross-origin-resource-policy",
            "referrer-policy",
            "etag",
            "last-modified",
            "cache-control",
          ])
            if (typeof res.headers[k] === "string") h[k] = res.headers[k];
          if (h["content-encoding"] && h["content-encoding"] !== "identity")
            return reject(Error("Unsupported response compression"));
          resolve({
            status: res.statusCode,
            headers: h,
            body: Buffer.concat(chunks),
          });
        });
      },
    );
    req.setTimeout(12000, () => req.destroy(Error("Timeout")));
    req.on("error", reject);
  });
}
export async function collect(
  input,
  reduce = false,
  { launch = (opts) => chromium.launch(opts), read = fetchAsset } = {},
) {
  const url = address(input),
    start = now(),
    files = {},
    rows = [],
    budget = { bytes: 0 },
    ctrl = new AbortController();
  const browser = await launch({
    executablePath: executable(),
    chromiumSandbox: true,
    timeout: 15000,
    proxy: { server: "http://127.0.0.1:1", bypass: "<-loopback>" },
    args: [
      "--disable-background-networking",
      "--force-webrtc-ip-handling-policy=disable_non_proxied_udp",
    ],
  });
  const timer = setTimeout(() => {
    ctrl.abort();
    browser.close().catch(() => {});
  }, 55000);
  try {
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 960 },
      acceptDownloads: false,
      serviceWorkers: "block",
      reducedMotion: reduce ? "reduce" : "no-preference",
    });
    const page = await ctx.newPage();
    let frozen = false;
    ctx.on("page", (p) => {
      if (p !== page) p.close().catch(() => {});
    });
    await ctx.routeWebSocket("**/*", (ws) => ws.close());
    await ctx.route("**/*", async (route) => {
      const r = route.request();
      try {
        if (
          frozen ||
          r.method() !== "GET" ||
          rows.length >= 250 ||
          budget.bytes >= 32 * 1024 ** 2 ||
          r.frame().page() !== page
        )
          return await route.abort();
        const u = address(r.url(), false),
          t = Date.now(),
          i = rows.length;
        const row = {
          resource: u.host + u.pathname,
          kind: r.resourceType(),
          utc: now(),
          bytes: null,
          status: 0,
          ms: null,
        };
        rows.push(row);
        const resp = await read(u, r.headers(), ctrl.signal, budget);
        if (frozen) return await route.abort();
        Object.assign(row, {
          status: resp.status,
          bytes: resp.body.length,
          sha256: hash(resp.body),
          ms: Date.now() - t,
        });
        if (
          resp.status === 200 &&
          ["document", "image", "stylesheet", "script", "font"].includes(
            row.kind,
          ) &&
          (row.kind === "document" || u.origin === new URL(page.url()).origin)
        ) {
          row.artifact = "body-" + i + ".bin";
          files[row.artifact] = resp.body;
        }
        await route.fulfill(resp);
      } catch {
        await route.abort().catch(() => {});
      }
    });
    const response = await page.goto(url.href, {
      waitUntil: "domcontentloaded",
      timeout: 35000,
    });
    if (!response || !response.ok()) throw Error("No successful response");
    await page.waitForTimeout(2800);
    const final = address(page.url(), false);
    files["viewport.png"] = await page.screenshot({ timeout: 7000 });
    files["rendered.html"] = Buffer.from(await page.content());
    frozen = true;
    if (files["rendered.html"].length > 8 * 1024 ** 2)
      throw Error("Large document");
    files["requests.json"] = Buffer.from(JSON.stringify(rows));
    files["context.json"] = Buffer.from(
      JSON.stringify(
        {
          start,
          end: now(),
          page: final.host + final.pathname,
          reduce,
          browser: browser.version(),
          mode: "Isolated GET-only capture, no cookies, timing includes local relay",
          viewport: [1440, 960],
        },
        null,
        2,
      ),
    );
    files["manifest.json"] = Buffer.from(
      JSON.stringify({
        label:
          final.host + " • " + (reduce ? "Reduced motion" : "Effects enabled"),
        artifacts: Object.fromEntries(
          Object.entries(files).map(([k, v]) => [
            k,
            { size: v.length, sha256: hash(v) },
          ]),
        ),
      }),
    );
    return Object.fromEntries(
      Object.entries(files).map(([k, v]) => [k, v.toString("base64")]),
    );
  } finally {
    clearTimeout(timer);
    ctrl.abort();
    await browser.close().catch(() => {});
  }
}
let active = false;
export async function api(req, res, run = collect) {
  const send = (code, data) => {
    res.writeHead(code, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    res.end(JSON.stringify(data));
  };
  if (req.method === "GET" && req.url === "/api/status")
    return send(200, { ready: !!executable(), active });
  if (
    req.method !== "POST" ||
    req.url !== "/api/capture" ||
    req.headers.origin !== "http://127.0.0.1:8730" ||
    req.headers["content-type"] !== "application/json" ||
    req.headers["x-webtrace"] !== "1"
  )
    return send(403, { error: "Local requests only" });
  if (active) return send(409, { error: "Another capture is running." });
  active = true;
  try {
    let raw = "";
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 5000) return send(413, { error: "Address too long" });
    }
    const { url, reduce } = JSON.parse(raw);
    address(url);
    return send(200, await run(url, reduce === true));
  } catch {
    return send(400, {
      error:
        "Capture failed. Check the public address and browser installation. Restricted, signed-in or unsupported pages can be imported as HAR.",
    });
  } finally {
    active = false;
  }
}
