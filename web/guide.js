const articles = {
  "What is a HAR?":
    "HAR stands for HTTP Archive. It records browser requests, responses, sizes and timing. In Chrome or Edge open DevTools → Network, reload, then Export HAR (sanitized). Use Import evidence to load the file. Review it before sharing because URLs or response bodies can contain private information.",
  Overview:
    "Choose a public page you have permission to review. Enter its URL and press Enter. Repeat with a different motion preference or after a deployment. A is the baseline and B is the observation. For a practice case, select Load sample pair in an empty investigation.",
  Changes:
    "Added means observed only in B. Absent means observed only in A. Status compares HTTP codes. Size compares known byte counts. Changed indicates different hashes. Same means matching hashes. Unknown means the available data cannot establish equality. The comparison pairs repeated paths in order and ignores queries. No label establishes intent.",
  Timeline:
    "Compare recorded requests in time order. A local capture includes relay overhead. UTC timestamps can come from different clocks. A similar time alone cannot prove two events correspond.",
  "Visual diff":
    "Choose two captures or images. Drag the slider to reveal A on the left and B on the right. Dynamic content, viewport differences and animation timing can all change pixels.",
  "SQL workbench":
    "Run a trusted SELECT or WITH statement against requests. Example: SELECT snapshot, status, count(*) AS hits FROM requests GROUP BY snapshot, status ORDER BY hits DESC. Choose Stop engine to cancel. The first 500 results can be exported as CSV.",
  Evidence:
    "Select B, then Verify SHA-256. A match confirms that the saved bytes agree with their import hashes. Save originals as a ZIP and preserve independent hashes and custody notes. The ZIP is not encrypted.",
  Decode:
    "Paste a short value or read the first 32 KiB of an artifact. Choose Base64, hex, URL escapes or HTML entities. The hash button hashes UTF-8 text. For original file hashes, use Evidence. CyberChef links pass only the recipe.",
  "Web-Check":
    "Import two saved JSON reports, then select them as A and B. Sections are compared by serialized content. Order and timestamps can cause a difference. Opening the external tool requires internet access.",
  Reports:
    "Record your findings in the investigation notes. Export Markdown for Obsidian, JSON for structured analysis or CSV for spreadsheets. Review notes and file paths before sharing.",
  Storage:
    "Browser storage belongs to this profile and address. Back up observations before clearing site data. Restore an extracted case with Open case folder. Shared files remain until their last reference is removed. Factory reset removes local observations, notes and preferences but leaves the offline app installed.",
  "Capture and imports":
    "Capture ready requires the running local launcher and installed Chrome or Edge. Each visit uses an isolated browser and public GET requests. For a signed-in page, import a sanitized HAR. Import evidence also accepts CSV, Nginx logs, JSON, HTML and images. Open case folder reads one legacy case or a restored observation.",
  Troubleshooting:
    "If capture is unavailable, restart the launcher and open http://127.0.0.1:8730 in the same browser profile. Close old tabs after updating. Do not clear site data to refresh the app. If a page requires cookies, a proxy or login, use an authorized export instead.",
  Glossary:
    "HAR is a browser network archive. DOM is the rendered page structure. OPFS is browser-private file storage. IndexedDB stores your index. SHA-256 is a fingerprint of file contents. Deduplication stores identical originals once.",
  "Keyboard shortcuts":
    "? opens help for the current view. Ctrl+K or ⌘K searches commands. Escape closes a dialog. Enter in the address field starts a capture.",
  "About WebTrace · v1.0.0":
    "First numbered release of the unified dashboard. Includes offline SQL, capture, investigation notes, contextual help and storage controls. Built by Ryan Johanides with DuckDB-WASM, Apache Arrow and Playwright.",
};
const $ = (id) => document.getElementById(id);
export function modal(title, body) {
  const m = $("modal");
  m.innerHTML =
    '<div class="line"><h2 id="dialogTitle"></h2><button id="closeModal" aria-label="Close">×</button></div>' +
    body;
  $("dialogTitle").textContent = title;
  $("closeModal").onclick = () => m.close();
  if (!m.open) m.showModal();
  m.scrollTop = 0;
  return m;
}
export function guide(pages, current, go) {
  const m = $("modal");
  function search(commands = false) {
    const topic = pages[current()];
    modal(
      commands ? "Go to…" : "Help & Documentation",
      '<input type="search" id="searchHelp" aria-label="Search" placeholder="Search…" autocomplete="off"><div id="topics"></div><div class="actions"><button id="tour">Quick tour</button><a href="https://github.com/RyanEric007/WebTrace" target="_blank" rel="noopener">GitHub ↗</a><small>v1.0.0</small></div>',
    );
    $("tour").onclick = () => tour(0);
    function filter() {
      const q = $("searchHelp").value.toLowerCase();
      const list = $("topics");
      list.replaceChildren();
      const items = commands
        ? pages
        : [topic, ...Object.keys(articles).filter((t) => t !== topic)];
      for (const t of items) {
        if (
          !(t + " " + (commands ? "" : articles[t])).toLowerCase().includes(q)
        )
          continue;
        if (commands) {
          const b = document.createElement("button");
          b.textContent = t;
          b.onclick = () => {
            m.close();
            go(pages.indexOf(t));
          };
          list.append(b);
        } else {
          const d = document.createElement("details"),
            s = document.createElement("summary"),
            p = document.createElement("p");
          s.textContent = t;
          p.textContent = articles[t];
          d.append(s, p);
          d.open = !list.children.length;
          list.append(d);
        }
      }
      if (!list.children.length) list.textContent = "No matching topics.";
    }
    $("searchHelp").oninput = filter;
    $("searchHelp").onkeydown = (e) => {
      if (e.key === "Enter")
        $("topics").querySelector("button,summary")?.click();
    };
    filter();
    $("searchHelp").focus();
  }
  function tour(i) {
    const steps = [
      [
        "Start an investigation",
        "Choose New investigation to separate work by project. Load the sample pair to practice without visiting a site.",
      ],
      [
        "Compare two visits",
        "Capture a page twice or import two files. Check the A and B selectors before reading Changes.",
      ],
      [
        "Check the evidence",
        "Use Evidence to verify original files. Add your interpretation in Reports and export a backup before deleting anything.",
      ],
    ];
    modal(
      "Quick tour · " + (i + 1) + " / 3",
      "<h3>" +
        steps[i][0] +
        "</h3><p>" +
        steps[i][1] +
        '</p><div class="actions"><button id="backTour">Back</button><button class="primary" id="nextTour">' +
        (i === 2 ? "Finish" : "Next") +
        "</button></div>",
    );
    $("backTour").disabled = i === 0;
    $("backTour").onclick = () => tour(i - 1);
    $("nextTour").onclick = () => (i === 2 ? m.close() : tour(i + 1));
  }
  $("help").onclick = () => search();
  $("side").onclick = () => {
    localStorage.wtSide = document.body.classList.toggle("compact") ? "1" : "0";
  };
  document.body.classList.toggle("compact", localStorage.wtSide === "1");
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      $("tip").hidden = true;
      if (m.open) {
        e.preventDefault();
        m.close();
        return;
      }
    }
    if (m.open) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      search(true);
    }
    if (
      e.key === "?" &&
      !e.target.matches("input,textarea,select,[contenteditable]")
    ) {
      e.preventDefault();
      search();
    }
  });
  if (!localStorage.wtTour) {
    const b = document.createElement("button");
    b.textContent = "Take a quick tour";
    b.id = "welcome";
    $("title").after(b);
    b.onclick = () => {
      b.remove();
      tour(0);
    };
    localStorage.wtTour = "1";
  }
  $("add").insertAdjacentHTML(
    "afterend",
    '<div class="harinfo">What is a HAR? ' + hint("HAR") + "</div>",
  );
  const tip = $("tip");
  function show(el) {
    tip.textContent = el.dataset.tip;
    tip.hidden = false;
    const r = el.getBoundingClientRect();
    tip.style.left =
      Math.max(8, Math.min(r.left, innerWidth - tip.offsetWidth - 8)) + "px";
    tip.style.top =
      (r.bottom + tip.offsetHeight + 12 > innerHeight
        ? Math.max(6, r.top - tip.offsetHeight - 8)
        : r.bottom + 8) + "px";
  }
  for (const event of ["focusin", "pointerover", "click"])
    document.addEventListener(event, (e) => {
      const el = e.target.closest("[data-tip]");
      if (el) show(el);
      else if (event !== "pointerover") tip.hidden = true;
    });
  for (const event of ["focusout", "pointerout"])
    document.addEventListener(event, (e) => {
      if (e.target.closest("[data-tip]") && e.pointerType !== "touch")
        tip.hidden = true;
    });
  window.addEventListener("scroll", () => (tip.hidden = true), true);
  for (const [q, key] of [
    ["label[for=a]", "Baseline"],
    ["label[for=b]", "Observation"],
    [".hint", "Motion"],
  ])
    document.querySelector(q).insertAdjacentHTML("beforeend", hint(key));
}
const tips = {
  HAR: articles["What is a HAR?"],
  Baseline: "A is the reference snapshot for your comparison.",
  Observation: "B is the snapshot being compared against A.",
  Motion:
    "Reduced motion requests fewer animations from the visited page. It does not change the dashboard background.",
  "Baseline · bytes":
    "Sum of known response sizes for A. Missing lengths are excluded.",
  "Observation · bytes":
    "Sum of known response sizes for B. Not necessarily bytes on the wire.",
  "Change · bytes": "Known bytes in B minus known bytes in A.",
  "Requests · B": "Number of recorded rows. Bars group them by resource type.",
  sha256:
    "SHA-256 fingerprints file contents. Matching hashes support byte equality, not authorship.",
};
export function hint(key) {
  return (
    ' <button type="button" class="info" aria-label="About ' +
    key +
    '" aria-describedby="tip" data-tip="' +
    tips[key] +
    '">i</button>'
  );
}
