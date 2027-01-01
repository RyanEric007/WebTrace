import * as duck from "@duckdb/duckdb-wasm";
import { tableFromArrays } from "apache-arrow";
let db, conn, worker;
export async function start(rows) {
  worker = new Worker(new URL("duckdb-browser-mvp.worker.js", location.href));
  db = new duck.AsyncDuckDB(new duck.VoidLogger(), worker);
  await db.instantiate(new URL("duckdb-mvp.wasm", location.href).href);
  conn = await db.connect();
  await conn.query("SET memory_limit='256MB'");
  await conn.query("SET enable_external_access=false");
  const columns = {};
  for (const k of [
    "snapshot",
    "resource",
    "kind",
    "status",
    "bytes",
    "ms",
    "utc",
    "sha256",
  ])
    columns[k] = rows.map((r) => r[k] ?? null);
  await conn.insertArrowTable(tableFromArrays(columns), {
    name: "requests",
    create: true,
  });
}
export async function query(text) {
  const sql = text.trim().replace(/;$/, "");
  if (!/^(select|with)\s/i.test(sql) || sql.includes(";"))
    throw Error("Use one SELECT or WITH statement.");
  const t = await conn.query("SELECT * FROM (" + sql + ") AS result LIMIT 501");
  return t.toArray().map((r) => r.toJSON());
}
export function stop() {
  worker?.terminate();
  db = conn = worker = null;
}
