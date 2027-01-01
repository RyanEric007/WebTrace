export function normalize(input) {
  const name = String(input.resource ?? input.url ?? input.path ?? "").trim();
  if (!name) throw Error("Each row needs a resource, url or path.");
  const num = (x) =>
    x == null || x === "" || !Number.isFinite(+x) || +x < 0 ? null : +x;
  let resource = name.split(/[?#]/)[0];
  if (/^https?:\/\//i.test(name)) {
    const u = new URL(name);
    resource = u.host + u.pathname;
  }
  return {
    resource,
    kind: String(input.kind || input.type || "other"),
    bytes: num(input.bytes ?? input.size),
    status: num(input.status),
    ms: num(input.ms ?? input.time),
    utc: String(input.utc ?? input.startedDateTime ?? ""),
    sha256: input.sha256 ? String(input.sha256) : null,
  };
}
export function rowsFromJSON(obj) {
  if (obj.log?.entries)
    return obj.log.entries.map((e) =>
      normalize({
        url: e.request.url,
        status: e.response.status,
        bytes: e.response.content?.size,
        ms: e.time,
        kind: e._resourceType || e.response.content?.mimeType,
        utc: e.startedDateTime,
      }),
    );
  const list = obj.requests ?? obj;
  if (Array.isArray(list) && list.some((r) => r?.resource || r?.path || r?.url))
    return list.map(normalize);
  return null;
}
export function compare(a, b) {
  function keyed(rows) {
    const seen = new Map();
    return new Map(
      rows.map((r) => {
        const n = (seen.get(r.resource) || 0) + 1;
        seen.set(r.resource, n);
        return [n + " " + r.resource, r];
      }),
    );
  }
  const x = keyed(a),
    y = keyed(b);
  return [...new Set([...x.keys(), ...y.keys()])]
    .map((k) => {
      const l = x.get(k),
        r = y.get(k),
        A = l ? l.bytes : 0,
        B = r ? r.bytes : 0;
      const state = !l
        ? "Added"
        : !r
          ? "Absent"
          : l.status !== r.status
            ? "Status"
            : A !== null && B !== null && A !== B
              ? "Size"
              : !l.sha256 || !r.sha256
                ? "Unknown"
                : l.sha256 === r.sha256
                  ? "Same"
                  : "Changed";
      return {
        resource: (l || r).resource,
        state,
        A,
        B,
        delta: A === null || B === null ? null : B - A,
      };
    })
    .sort((p, q) => Math.abs(q.delta) - Math.abs(p.delta));
}
