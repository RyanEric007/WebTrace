import { createSHA256 } from "hash-wasm";
import Papa from "papaparse";
import { rowsFromJSON, normalize } from "./logic.js";
const root = async () =>
  (await navigator.storage.getDirectory()).getDirectoryHandle("webtrace", {
    create: true,
  });
async function hash(file) {
  const h = await createSHA256();
  h.init();
  const reader = file.stream().getReader();
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    h.update(value);
  }
  return h.digest();
}
async function store(file, expected, write = true) {
  const digest = await hash(file);
  if (expected && expected !== digest)
    throw Error("SHA-256 mismatch for " + file.name);
  if (write) {
    const dir = await root();
    const handle = await dir.getFileHandle(digest, { create: true });
    const existing = await handle.getFile();
    if (existing.size !== file.size || (await hash(existing)) !== digest) {
      const dest = await handle.createWritable();
      await file.stream().pipeTo(dest);
      if ((await hash(await handle.getFile())) !== digest)
        throw Error("Write verification failed");
    }
  }
  return { name: file.name, size: file.size, sha256: digest };
}
async function parse(file) {
  if (file.size > 48 * 1024 ** 2)
    throw Error("Structured files are limited to 48 MiB per import.");
  const raw = await file.text();
  if (/\.csv$/i.test(file.name)) {
    const p = Papa.parse(raw, { header: true, skipEmptyLines: "greedy" });
    if (p.errors.length) throw Error(p.errors[0].message);
    return p.data.map(normalize);
  }
  if (/\.log$/i.test(file.name)) {
    const out = [];
    for (const line of raw.split(/\r?\n/)) {
      if (!line.trim()) continue;
      const m = line.match(
        /\[([^\]]+)\] "[A-Z]+ (\S+) HTTP\/[^"]+" (\d+) (\d+|-)/,
      );
      if (!m) throw Error("Expected a combined Nginx log.");
      const d = new Date(m[1].replace(":", " ").replaceAll("/", " "));
      if (isNaN(d)) throw Error("Invalid log timestamp");
      out.push(
        normalize({
          resource: m[2],
          utc: d.toISOString(),
          kind: "Nginx",
          status: m[3],
          bytes: m[4],
        }),
      );
    }
    return out;
  }
  if (/\.(json|har)$/i.test(file.name)) return rowsFromJSON(JSON.parse(raw));
  return null;
}
async function run({ files, verify, folder }) {
  if (verify) {
    const dir = await root();
    for (const f of verify) {
      const h = await dir.getFileHandle(f.sha256);
      await store(await h.getFile(), f.sha256, false);
    }
    return "Verified " + verify.length + " original files";
  }
  const byName = new Map(files.map((f) => [f.name, f]));
  let manifest;
  if (folder) {
    if (byName.has("webtrace.json")) {
      const saved = JSON.parse(await byName.get("webtrace.json").text());
      if (
        !Array.isArray(saved.refs) ||
        !saved.refs.length ||
        !Array.isArray(saved.rows) ||
        !saved.rows.length ||
        saved.rows.length > 100000
      )
        throw Error("Invalid browser archive");
      const refs = [];
      for (const [n, ref] of saved.refs.entries()) {
        const f = byName.get(
          n + "-" + ref.name.replace(/[^a-zA-Z0-9._-]/g, "_"),
        );
        if (!f || !/^[a-f0-9]{64}$/.test(ref.sha256))
          throw Error("Missing archived file or digest");
        refs.push({ ...(await store(f, ref.sha256)), name: ref.name });
      }
      return {
        id: crypto.randomUUID(),
        created: new Date().toISOString(),
        name: String(saved.name),
        refs,
        rows: saved.rows.map(normalize),
      };
    }
    if (!byName.has("manifest.json") || files.length !== byName.size)
      throw Error("Choose one legacy WebTrace case folder.");
    manifest = JSON.parse(await byName.get("manifest.json").text());
    if (!manifest.artifacts?.["requests.json"])
      throw Error("Missing legacy request list");
    for (const name of Object.keys(manifest.artifacts))
      if (!byName.has(name)) throw Error("Missing " + name);
    for (const entry of Object.values(manifest.artifacts))
      if (!/^[a-f0-9]{64}$/.test(entry?.sha256))
        throw Error("Missing legacy checksum");
    files = files.filter(
      (f) =>
        Object.hasOwn(manifest.artifacts, f.name) || f.name === "manifest.json",
    );
  }
  const main = folder ? byName.get("requests.json") : files[0];
  let rows = await parse(main);
  if (rows && (!rows.length || rows.length > 100000))
    throw Error("Use 1–100,000 request rows.");
  const refs = [];
  for (const file of files)
    refs.push(await store(file, manifest?.artifacts[file.name]?.sha256));
  if (!rows)
    rows = [
      normalize({
        resource: main.name,
        bytes: main.size,
        kind: "file",
        sha256: refs[0].sha256,
      }),
    ];
  return {
    id: crypto.randomUUID(),
    name: String(manifest?.label || main.name),
    created: new Date().toISOString(),
    refs,
    rows,
  };
}
onmessage = async (e) => {
  try {
    postMessage({ result: await run(e.data) });
  } catch (err) {
    postMessage({ error: err.message });
  }
};
