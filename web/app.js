import network from "./network.js";
import { compare } from "./logic.js";
import Papa from "papaparse";
import { zipSync, strToU8 } from "fflate";
const $ = (id) => document.getElementById(id),
  view = $("view");
const esc = (v) =>
  String(v ?? "—")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const fmt = (n) => n.toLocaleString("en-US"),
  size = (n) =>
    n < 1024
      ? fmt(n) + " B"
      : n < 1048576
        ? (n / 1024).toFixed(1) + " KiB"
        : (n / 1048576).toFixed(2) + " MiB";
const msg = (t) => {
  $("msg").textContent = t;
};
const json = (x) =>
  JSON.stringify(x, (_, v) => (typeof v === "bigint" ? String(v) : v), 2);
function save(name, data, type = "application/octet-stream") {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
function guarded(fn) {
  return async (...args) => {
    try {
      await fn(...args);
    } catch (e) {
      msg(e.message || String(e));
    }
  };
}
const pages = [
  "Overview",
  "Changes",
  "Timeline",
  "Visual diff",
  "SQL workbench",
  "Evidence",
  "Decode",
  "Web-Check",
  "Reports",
  "Storage",
];
let page = 0,
  db,
  all = [],
  a,
  b,
  space = localStorage.activeSpace || "First investigation",
  busy = false,
  sql,
  images = [],
  generation = 0;
const original = async (ref) =>
  (
    await (
      await (
        await navigator.storage.getDirectory()
      ).getDirectoryHandle("webtrace")
    ).getFileHandle(ref.sha256)
  ).getFile();
const tx = (mode, fn) =>
  new Promise((ok, fail) => {
    const t = db.transaction("cases", mode),
      r = fn(t.objectStore("cases"));
    t.oncomplete = () => ok(r.result);
    t.onabort = () => fail(t.error);
  });
const worker = (payload) =>
  new Promise((ok, fail) => {
    const w = new Worker("worker.js", { type: "module" });
    w.onmessage = ({ data }) => {
      w.terminate();
      data.error ? fail(Error(data.error)) : ok(data.result);
    };
    w.onerror = (e) => {
      w.terminate();
      fail(Error(e.message || "Import worker failed"));
    };
    w.postMessage(payload);
  });
async function refresh() {
  localStorage.activeSpace = space;
  all = await tx("readonly", (s) => s.getAll());
  all.sort((x, y) => x.created.localeCompare(y.created));
  const spaces = new Set([...all.map((x) => x.space), space]);
  $("space").replaceChildren(...[...spaces].map((x) => new Option(x, x)));
  $("space").value = space;
  const list = all.filter((x) => x.space === space);
  for (const id of ["a", "b"]) {
    $(id).replaceChildren(
      ...list.map(
        (r) =>
          new Option(
            r.name + " · " + r.created.slice(0, 19).replace("T", " "),
            r.id,
          ),
      ),
    );
    $(id).selectedIndex = list.length
      ? Math.max(0, list.length - (id === "a" ? 2 : 1))
      : -1;
  }
  render();
  await monitor();
}
async function monitor() {
  const { usage = 0, quota = 1 } = await navigator.storage.estimate();
  $("usage").value = usage / quota;
  $("local").textContent = size(usage) + " / " + size(quota);
}
async function ingest(files, folder = false) {
  if (busy || !files.length) return;
  busy = true;
  const group = space;
  try {
    for (const batch of folder ? [files] : files.map((f) => [f])) {
      msg("Hashing and indexing " + batch[0].name + "…");
      const job = async () => {
        const data = await worker({ files: batch, folder });
        const { rows, ...meta } = data;
        await new Promise((resolve, reject) => {
          const tr = db.transaction(["cases", "rows"], "readwrite");
          tr.objectStore("cases").add({
            ...meta,
            space: group,
            count: rows.length,
          });
          tr.objectStore("rows").add(rows, data.id);
          tr.oncomplete = resolve;
          tr.onabort = () => reject(tr.error);
        });
      };
      if (navigator.locks) await navigator.locks.request("webtrace-write", job);
      else await job();
    }
    msg("Saved locally • " + group);
  } finally {
    busy = false;
    await refresh();
  }
}
$("space").onchange = () => {
  space = $("space").value;
  msg("");
  refresh();
};
$("new").onclick = () => {
  const n = prompt("Name this investigation")?.trim();
  if (n) {
    space = n;
    refresh();
  }
};
$("add").onclick = () => $("file").click();
$("v2").onclick = () => $("folder").click();
for (const id of ["file", "folder"])
  $(id).onchange = guarded(async () => {
    const f = [...$(id).files];
    $(id).value = "";
    await ingest(f, id === "folder");
  });
$("sample").onclick = guarded(async () => {
  const common = [
    ["index.html", 14013],
    ["network.js", 1860],
    ["theme.css", 9448],
    ["portrait-still.webp", 43630],
    ["terminal.js", 11541],
  ];
  const demo = (name, arr) =>
    new File(
      [
        json(
          arr.map(([resource, bytes], i) => ({
            resource: "example.org/" + resource,
            status: 200,
            bytes,
            kind: resource.split(".").pop(),
            ms: 12 + i * 21,
            utc: new Date(Date.UTC(2027, 0, 1, 12, 0, i)).toISOString(),
          })),
        ),
      ],
      name + ".json",
    );
  space = "Demo • synthetic data";
  page = 0;
  await ingest([
    demo("Reduced motion", common),
    demo("Effects enabled", [...common, ["portrait-slow.webp", 1927312]]),
  ]);
});
$("fx").checked = localStorage.fx !== "off";
function setFX() {
  network({ data: { enabled: $("fx").checked } });
}
$("fx").onchange = () => {
  localStorage.fx = $("fx").checked ? "on" : "off";
  setFX();
};
setFX();
$("nav").innerHTML = pages
  .map(
    (p, i) =>
      "<button><b>" +
      ["◫", "⇄", "≋", "◩", "⌘", "◇", "{}", "◎", "▤", "▱"][i] +
      "</b>" +
      p +
      "</button>",
  )
  .join("");
[...$("nav").children].forEach(
  (n, i) =>
    (n.onclick = () => {
      page = i;
      msg("");
      render();
    }),
);
$("a").onchange = $("b").onchange = () => {
  msg("");
  render();
};
const panel = (title, s) =>
  '<div class="panel"><h2>' + esc(title) + "</h2>" + s + "</div>";
const btn = (id, label) => '<button id="' + id + '">' + label + "</button>";
function table(rows, limit = 150) {
  if (!rows.length) return "<p>No matching rows.</p>";
  const keys = Object.keys(rows[0]);
  return (
    '<div class="scroll"><table><thead><tr>' +
    keys.map((k) => "<th>" + esc(k) + "</th>").join("") +
    "</tr></thead><tbody>" +
    rows
      .slice(0, limit)
      .map(
        (r) =>
          "<tr>" +
          keys.map((k) => "<td>" + esc(r[k]) + "</td>").join("") +
          "</tr>",
      )
      .join("") +
    "</tbody></table></div>" +
    (rows.length > limit
      ? "<p>Showing " + limit + " of " + fmt(rows.length) + " rows.</p>"
      : "")
  );
}
const sum = (rows) => rows.reduce((n, r) => n + (r.bytes || 0), 0);
function card(title, value, values) {
  const top = values.sort((x, y) => y - x).slice(0, 16);
  return (
    '<div class="metric">' +
    title +
    "<strong>" +
    value +
    '</strong><div class="chart" title="Largest values, scaled per card">' +
    top
      .map(
        (n) =>
          '<i style="height:' +
          Math.round((100 * n) / (top[0] || 1)) +
          '%"></i>',
      )
      .join("") +
    "</div></div>"
  );
}
const load = async (id) => ({
  ...all.find((x) => x.id === id),
  rows: await new Promise((ok, fail) => {
    const r = db.transaction("rows").objectStore("rows").get(id);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => fail(r.error);
  }),
});
function render() {
  guarded(draw)();
}
async function draw() {
  const gen = ++generation;
  sql?.stop();
  images.forEach((x) => URL.revokeObjectURL(x));
  images = [];
  [...$("nav").children].forEach((n, i) =>
    n.classList.toggle("active", page === i),
  );
  $("title").textContent = pages[page];
  const empty = !$("a").value;
  document.querySelector(".pair").hidden = empty || page === 9;
  $("sample").hidden = !empty;
  $("foot").textContent =
    space +
    " · " +
    all.filter((x) => x.space === space).length +
    " observations · UTC";
  if (page === 9) return storage();
  if (empty) {
    view.innerHTML = panel(
      "Capture or import a page",
      "<p>Enter a website above and select Capture page. Repeat to compare visits. Or import a HAR, CSV, Nginx .log, JSON report, saved HTML or image. Select an existing WebTrace 2 case folder to keep its associated files together.</p><p>Use the sample pair to explore a simulated portrait change. Originals stay in this browser. Export a backup before clearing site data.</p>" +
        btn("first", "Choose files"),
    );
    $("first").onclick = $("add").onclick;
    return;
  }
  const pair = await Promise.all([load($("a").value), load($("b").value)]);
  if (gen !== generation) return;
  [a, b] = pair;
  const A = a.rows,
    B = b.rows;
  $("foot").textContent +=
    " · Known body sizes exclude missing values. Paths ignore queries and pair by occurrence.";
  if (page === 0 || page === 1 || page === 8) {
    const diff = compare(A, B),
      delta = sum(B) - sum(A);
    if (page === 8) return exportsView(diff);
    if (page === 1) {
      view.innerHTML = panel(
        "Resource comparison",
        '<input id="filter" placeholder="Filter by path or state" aria-label="Filter changes"><p>Unknown means insufficient hash evidence. Absent means the request was not observed.</p><div id="results"></div>',
      );
      $("filter").oninput = () => {
        $("results").innerHTML = table(
          diff.filter((r) =>
            (r.resource + " " + r.state)
              .toLowerCase()
              .includes($("filter").value.toLowerCase()),
          ),
        );
      };
      $("filter").oninput();
      return;
    }
    const counts = new Map();
    B.forEach((r) => counts.set(r.kind, (counts.get(r.kind) || 0) + 1));
    const stats =
      card(
        "Baseline · bytes",
        fmt(sum(A)),
        A.map((r) => r.bytes),
      ) +
      card(
        "Observation · bytes",
        fmt(sum(B)),
        B.map((r) => r.bytes),
      ) +
      card(
        "Change · bytes",
        (delta > 0 ? "+" : "") + fmt(delta),
        diff.map((r) => Math.abs(r.delta)),
      ) +
      card("Requests · B", fmt(B.length), [...counts.values()]);
    const chart = [A, B]
      .map(
        (r, i) =>
          '<div class="line"><span>' +
          esc([a, b][i].name) +
          "</span><b>" +
          size(sum(r)) +
          '</b></div><div class="bar"><i style="width:' +
          (100 * sum(r)) / Math.max(sum(A), sum(B), 1) +
          "%;background:" +
          (i ? "var(--mint)" : "#81b5ef") +
          '"></i></div>',
      )
      .join("");
    view.innerHTML =
      (a.id === b.id
        ? "<p>One observation selected. Import or choose a second record to measure change.</p>"
        : "") +
      '<div class="grid">' +
      stats +
      '</div><div class="duo">' +
      panel("Response volume", chart) +
      panel(
        "Observation B",
        table(
          [...counts]
            .sort((a, b) => b[1] - a[1])
            .slice(0, 4)
            .map(([type, requests]) => ({ type, requests })),
        ),
      ) +
      "</div>" +
      panel(
        "Largest differences",
        table(
          diff.filter((x) => !["Same", "Unknown"].includes(x.state)),
          6,
        ) +
          "<p>" +
          diff.filter((x) => x.state === "Unknown").length +
          " comparisons lack matching hashes or complete evidence.</p>",
      );
    return;
  }
  if (page === 2) {
    const events = pair
      .flatMap((v, i) =>
        v.rows.map(({ utc, resource, status, ms, bytes }) => ({
          utc,
          snapshot: i ? "B" : "A",
          resource,
          status,
          ms,
          bytes,
        })),
      )
      .sort((x, y) => (Date.parse(x.utc) || 0) - (Date.parse(y.utc) || 0));
    view.innerHTML = panel("Request timeline", table(events));
    return;
  }
  if (page === 3) {
    const pics = pair.map((c) =>
      c.refs.find((f) => /\.(png|webp|jpe?g)$/i.test(f.name)),
    );
    if (pics.includes(undefined)) {
      view.innerHTML = panel(
        "Compare screenshots",
        "Import two image files or select two WebTrace 2 cases with viewport screenshots.",
      );
      return;
    }
    const blobs = await Promise.all(pics.map(original));
    if (gen !== generation) return;
    images = blobs.map((f) => URL.createObjectURL(f));
    view.innerHTML = panel(
      "A on the left · B on the right",
      '<input id="slider" aria-label="Reveal baseline" type="range"><div id="split"><img alt="Observation" src="' +
        images[1] +
        '"><img alt="Baseline" src="' +
        images[0] +
        '"></div>',
    );
    $("slider").oninput = () => {
      $("split").lastChild.style.clipPath =
        "inset(0 " + (100 - $("slider").value) + "% 0 0)";
    };
    $("slider").oninput();
    return;
  }
  if (page === 4) return workbench(gen);
  if (page === 5) {
    const shot = b.refs.find((r) => r.name === "viewport.png");
    let preview = "";
    if (shot) {
      const f = await original(shot);
      if (gen !== generation) return;
      const link = URL.createObjectURL(f);
      images.push(link);
      preview =
        '<details open><summary>Captured viewport</summary><img style="width:100%;margin-top:12px" alt="Capture" src="' +
        link +
        '"></details>';
    }
    view.innerHTML = panel(
      "Observation B · originals",
      "<p>Imported " +
        esc(b.created) +
        " · " +
        esc(b.id) +
        "</p>" +
        preview +
        table(b.refs) +
        '<div class="actions">' +
        btn("verify", "Verify SHA-256") +
        btn("copy", "Download originals") +
        "</div><p>Checks local bytes against import hashes. Keep independent originals and record custody separately.</p>",
    );
    $("verify").onclick = guarded(async () =>
      msg(await worker({ verify: b.refs })),
    );
    $("copy").onclick = guarded(async () => {
      const snapshot = b;
      if (snapshot.refs.reduce((s, f) => s + f.size, 0) > 96 * 1024 ** 2)
        throw Error("ZIP limit is 96 MiB. Keep your external originals.");
      const parts = { "webtrace.json": strToU8(json(snapshot)) };
      for (const [i, r] of snapshot.refs.entries())
        parts["files/" + i + "-" + r.name.replace(/[^a-zA-Z0-9._-]/g, "_")] =
          new Uint8Array(await (await original(r)).arrayBuffer());
      save("WebTrace-" + snapshot.id + ".zip", zipSync(parts, { level: 0 }));
    });
    return;
  }
  if (page === 6) return decodeLab();
  if (page === 7) return webcheck(gen);
}
function workbench(gen) {
  view.innerHTML = panel(
    "DuckDB · requests",
    '<p>Columns: snapshot, resource, kind, status, bytes, ms, utc, sha256. Run trusted read-only queries on A and B.</p><textarea id="editor" rows="5" aria-label="SQL query"></textarea><div class="actions"><button id="run" class="primary">Run SQL</button>' +
      btn("cancel", "Stop engine") +
      btn("save", "Save CSV") +
      '</div><div id="results"></div>',
  );
  $("editor").value =
    "SELECT snapshot, kind, count(*) AS requests, sum(bytes) AS total_bytes\nFROM requests\nGROUP BY snapshot, kind\nORDER BY total_bytes DESC";
  let started = false,
    token = 0,
    data = [];
  $("save").disabled = true;
  $("cancel").onclick = () => {
    token++;
    sql?.stop();
    started = false;
    $("run").disabled = false;
    msg("SQL worker stopped");
  };
  $("run").onclick = async () => {
    const id = ++token;
    $("run").disabled = true;
    $("save").disabled = true;
    msg("Running query locally…");
    try {
      sql = await import("./sql.js");
      if (gen !== generation || id !== token) return;
      if (!started) {
        await sql.start(
          [a, b].flatMap((v, i) =>
            v.rows.map((r) => ({ ...r, snapshot: i ? "B" : "A" })),
          ),
        );
        started = true;
      }
      data = await sql.query($("editor").value);
      if (gen !== generation || id !== token) return;
      $("results").innerHTML = table(data, 500);
      $("save").disabled = !data.length;
      msg(
        data.length === 501
          ? "First 500 rows only. Refine your query."
          : data.length + " rows • DuckDB-WASM",
      );
    } catch (e) {
      if (gen === generation && id === token) {
        msg(e.message);
        sql?.stop();
        started = false;
      }
    } finally {
      if (gen === generation && id === token) $("run").disabled = false;
    }
  };
  $("save").onclick = () => csv("query.csv", data.slice(0, 500));
}
function csv(name, rows) {
  save(name, Papa.unparse(rows, { escapeFormulae: true }), "text/csv");
}
function exportsView(diff) {
  view.innerHTML = panel(
    "Export findings",
    '<p>Review paths and labels for sensitive data before sharing. The evidence ZIP is available under Evidence.</p><div class="actions">' +
      btn("md", "Obsidian Markdown") +
      btn("json", "JSON") +
      btn("csv", "CSV") +
      "</div>",
  );
  $("csv").onclick = () => csv("changes.csv", diff);
  $("json").onclick = () =>
    save("comparison.json", json({ baseline: a.id, observation: b.id, diff }));
  $("md").onclick = () =>
    save(
      "WebTrace.md",
      "# WebTrace comparison\n\n" +
        [a, b]
          .map(
            (x, i) =>
              "- " +
              (i ? "B" : "A") +
              " · " +
              x.id +
              " · imported " +
              x.created +
              " · " +
              sum(x.rows) +
              " known bytes",
          )
          .join("\n") +
        "\n\nPaths omit queries. Missing sizes excluded. Byte changes do not establish intent.\n\n" +
        diff.map((r) => "    " + JSON.stringify(r)).join("\n"),
    );
}
function decodeLab() {
  view.innerHTML = panel(
    "Decode locally",
    '<select id="ref" aria-label="Artifact"></select><div class="actions">' +
      btn("read", "Read first 32 KiB") +
      btn("hash", "SHA-256 of input") +
      '</div><textarea rows="5" aria-label="Input" id="text"></textarea><div class="actions"><select aria-label="Format" id="op"><option>Base64</option><option>Hex</option><option>URL escapes</option><option>HTML entities</option></select>' +
      btn("decode", "Decode") +
      '<a target="_blank" rel="noopener noreferrer" id="chef">CyberChef recipe ↗</a></div><pre id="output">Output appears here</pre><p>CyberChef links include only the recipe. No evidence is included in the link.</p>',
  );
  $("ref").replaceChildren(...b.refs.map((r, i) => new Option(r.name, i)));
  $("read").onclick = guarded(async () => {
    $("text").value = await (await original(b.refs[+$("ref").value]))
      .slice(0, 32768)
      .text();
  });
  $("hash").onclick = guarded(async () => {
    $("output").textContent = Array.from(
      new Uint8Array(
        await crypto.subtle.digest(
          "SHA-256",
          new TextEncoder().encode($("text").value),
        ),
      ),
      (v) => v.toString(16).padStart(2, "0"),
    ).join("");
  });
  $("op").onchange = () => {
    $("chef").href =
      "https://gchq.github.io/CyberChef/#recipe=" +
      ["From_Base64()", "From_Hex()", "URL_Decode()", "From_HTML_Entity()"][
        $("op").selectedIndex
      ];
  };
  $("op").onchange();
  $("decode").onclick = guarded(() => {
    const v = $("text").value,
      dec = new TextDecoder(),
      i = $("op").selectedIndex;
    if (i === 1 && !/^([a-f\d]{2})+$/i.test(v.replace(/\s/g, "")))
      throw Error("Enter pairs of hex digits.");
    const toText = (t) => {
      const elem = document.createElement("textarea");
      elem.innerHTML = t.replaceAll("<", "&lt;");
      return elem.value;
    };
    $("output").textContent = [
      () => dec.decode(Uint8Array.from(atob(v), (c) => c.charCodeAt(0))),
      () =>
        dec.decode(
          Uint8Array.from(v.match(/[a-f\d]{2}/gi), (h) => parseInt(h, 16)),
        ),
      () => decodeURIComponent(v),
      () => toText(v),
    ][i]();
  });
}
async function webcheck(gen) {
  view.innerHTML = panel(
    "Saved Web-Check reports",
    'Select two imported JSON reports. Only the saved data is compared. <a href="https://web-check.xyz/" target="_blank" rel="noopener noreferrer">Web-Check ↗</a><div id="sections"></div>',
  );
  const refs = [a, b].map((r) => r.refs.find((f) => /\.json$/i.test(f.name)));
  if (refs.some((r) => !r)) return;
  const [l, r] = await Promise.all(
    refs.map(async (f) => JSON.parse(await (await original(f)).text())),
  );
  if (gen !== generation) return;
  const keys = [...new Set([...Object.keys(l), ...Object.keys(r)])];
  $("sections").innerHTML =
    table(
      keys.map((k) => ({
        section: k,
        result: !Object.hasOwn(l, k)
          ? "Added"
          : !Object.hasOwn(r, k)
            ? "Absent"
            : JSON.stringify(l[k]) === JSON.stringify(r[k])
              ? "Same"
              : "Changed",
      })),
    ) +
    "<p>Serialization order and timestamps can affect results.</p><pre>" +
    esc(json(r).slice(0, 40000)) +
    "</pre>";
}
async function storage() {
  const refs = all.flatMap((x) => x.refs),
    unique = [...new Map(refs.map((r) => [r.sha256, r])).values()];
  const total = (r) => r.reduce((n, f) => n + f.size, 0);
  const { usage, quota } = await navigator.storage.estimate(),
    persist = await navigator.storage.persisted();
  const memory = performance.memory;
  const heap = memory
    ? size(memory.usedJSHeapSize) + " approximate JS heap"
    : "JS heap unavailable";
  if (page !== 9) return;
  view.innerHTML = panel(
    "Browser storage",
    table([
      {
        observations: all.length,
        files: refs.length,
        unique: unique.length,
        originals: size(total(unique)),
        saved: size(total(refs) - total(unique)),
      },
    ]) +
      "<p>Origin usage " +
      size(usage) +
      " of approximately " +
      size(quota) +
      ", including the offline app and indexes. Deduplication savings count original bytes only.</p><p>Persistent storage " +
      (persist ? "granted" : "not granted") +
      ". Clearing site data removes cases. Keep external backups.</p>" +
      btn("persist", "Request persistent storage") +
      "<p>IndexedDB · case metadata and derived rows<br>OPFS · original bytes by SHA-256<br>Worker · " +
      (busy ? "importing" : "idle") +
      " · " +
      (navigator.hardwareConcurrency || "Unknown") +
      " logical processors reported · " +
      heap +
      "</p>",
  );
  $("persist").onclick = guarded(async () => {
    await navigator.storage.persist();
    storage();
  });
}
async function init() {
  if (!navigator.storage?.getDirectory || !window.indexedDB)
    throw Error(
      "Use a current Chromium browser on localhost or HTTPS with site storage enabled.",
    );
  const op = indexedDB.open("webtrace3", 1);
  op.onupgradeneeded = () => {
    op.result.createObjectStore("cases", { keyPath: "id" });
    op.result.createObjectStore("rows");
  };
  db = await new Promise((ok, fail) => {
    op.onsuccess = () => ok(op.result);
    op.onerror = () => fail(op.error);
  });
  await refresh();
}
guarded(init)();
if ("serviceWorker" in navigator)
  navigator.serviceWorker
    .register("./sw.js")
    .then(() => navigator.serviceWorker.ready)
    .then(() => {
      $("offline").textContent = "● Offline ready";
      monitor();
    })
    .catch(() => {
      $("offline").textContent = "Cache unavailable";
    });

async function connection() {
  try {
    const r = await fetch("/api/status", { cache: "no-store" });
    const status = await r.json();
    $("service").textContent = status.ready
      ? "● CAPTURE READY"
      : "○ BROWSER REQUIRED";
    $("capture").disabled = !status.ready;
    if (!status.ready)
      msg(
        "Install Chrome or Edge and restart the launcher. Offline imports still work.",
      );
  } catch {
    $("service").textContent = "○ OFFLINE ANALYSIS";
    $("capture").disabled = true;
  }
}
$("capture").onclick = guarded(async () => {
  const url = $("address").value.trim();
  if (!url) {
    $("address").focus();
    msg("Enter a site such as darkentropy.org.");
    return;
  }
  if (busy) return msg("Let the current import finish.");
  const controls = [
    "capture",
    "space",
    "new",
    "add",
    "v2",
    "sample",
    "motion",
    "address",
  ];
  controls.forEach((k) => ($(k).disabled = true));
  try {
    msg("Capturing one page in an isolated browser…");
    const res = await fetch("/api/capture", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-WebTrace": "1" },
      body: JSON.stringify({ url, reduce: $("motion").selectedIndex === 1 }),
    });
    const result = await res.json();
    if (!res.ok) throw Error(result.error);
    const files = Object.entries(result).map(
      ([name, raw]) =>
        new File([Uint8Array.from(atob(raw), (c) => c.charCodeAt(0))], name),
    );
    page = 0;
    await ingest(files, true);
    msg(
      "Capture saved as observation B. Capture again or select an earlier baseline.",
    );
  } finally {
    controls.forEach((k) => ($(k).disabled = false));
    connection();
  }
});
$("address").onkeydown = (e) => {
  if (e.key === "Enter") $("capture").click();
};
window.addEventListener("online", connection);
window.addEventListener("focus", () => {
  if (!$("address").disabled) connection();
});
connection();
