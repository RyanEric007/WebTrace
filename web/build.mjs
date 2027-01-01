import { Resvg } from "@resvg/resvg-js";
import { build } from "esbuild";
import { mkdir, cp, readFile, writeFile, readdir, rm } from "node:fs/promises";
import { createHash } from "node:crypto";
await rm("dist", { recursive: true, force: true });
await mkdir("dist");
// Use SameValueZero membership for Arrow null markers without runtime code generation.
const arrowValidity = {
  name: "static-validity",
  setup(b) {
    b.onLoad({ filter: /apache-arrow[\\/]builder[\\/]valid\.mjs$/ }, () => ({
      contents:
        "export function createIsValidFunction(values){const missing=new Set(values||[]);return x=>!missing.has(x)}",
    }));
  },
};
await build({
  plugins: [arrowValidity],
  entryPoints: ["app.js", "worker.js", "sql.js"],
  outdir: "dist",
  bundle: true,
  format: "esm",
  minify: true,
  legalComments: "eof",
});
for (const f of [
  "index.html",
  "style.css",
  "app.webmanifest",
  "icon.svg",
  "serve.mjs",

  "Start.cmd",
  "Start.command",
])
  await cp(f, "dist/" + f);
for (const f of ["duckdb-browser-mvp.worker.js", "duckdb-mvp.wasm"])
  await cp("node_modules/@duckdb/duckdb-wasm/dist/" + f, "dist/" + f);
for (const size of [192, 512])
  await writeFile(
    "dist/icon" + size + ".png",
    new Resvg(await readFile("icon.svg"), {
      fitTo: { mode: "width", value: size },
    })
      .render()
      .asPng(),
  );
const files = (await readdir("dist")).filter(
  (x) => !x.endsWith(".mjs") && !x.endsWith(".cmd") && !x.endsWith(".command"),
);
const hash = createHash("sha256");
for (const f of files) hash.update(await readFile("dist/" + f));
const sw = await readFile("sw.js", "utf8");
await writeFile(
  "dist/sw.js",
  "const files=" +
    JSON.stringify(files) +
    ',cacheName="wt3-' +
    hash.update(sw).digest("hex").slice(0, 16) +
    '";\n' +
    sw,
);

for (const name of ["playwright-core", "ipaddr.js"]) {
  await cp("node_modules/" + name, "dist/node_modules/" + name, {
    recursive: true,
  });
}
await cp("capture.mjs", "dist/capture.mjs");
await cp("README.md", "dist/README.md");
