export default function ({ data }) {
  window.stopWebTraceFX?.();
  const canvas = document.createElement("canvas"),
    ctx = canvas.getContext("2d");
  canvas.id = "wt-net";
  canvas.setAttribute("aria-hidden", "true");
  document.body.append(canvas);
  const media = matchMedia("(prefers-reduced-motion: reduce)"),
    events = new AbortController(),
    opts = { signal: events.signal };
  let w,
    h,
    points,
    frame,
    last = 0,
    x = -500,
    y = -500;
  function reset() {
    w = innerWidth;
    h = innerHeight;
    const scale = Math.min(devicePixelRatio, 2);
    canvas.width = w * scale;
    canvas.height = h * scale;
    ctx.scale(scale, scale);
    points = Array.from({ length: w < 700 ? 35 : 115 }, (_, i) => ({
      x:
        i % 4 === 0
          ? Math.random() * w
          : i % 2
            ? w * (1 - Math.random() * 0.26)
            : Math.random() * w * 0.33,
      y: Math.random() * h,
      v: 0.13 + Math.random() * 0.34,
      hex: i % 8 === 0,
    }));
  }
  function render(t) {
    frame = requestAnimationFrame(render);
    if (t - last < (w < 700 ? 85 : 50)) return;
    last = t;
    ctx.clearRect(0, 0, w, h);
    const all = [...points, { x, y }];
    for (const [i, a] of points.entries()) {
      a.y -= a.v;
      if (a.y < 0) a.y = h;
      ctx.fillStyle = "#65f1df99";
      ctx.font = "10px monospace";
      if (a.hex) ctx.fillText(Math.floor(a.x).toString(16).slice(-2), a.x, a.y);
      else ctx.fillRect(a.x, a.y, 2, 2);
      for (let j = i + 1; j < all.length; j++) {
        const b = all[j],
          d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d > 142) continue;
        ctx.strokeStyle =
          "rgba(74,207,229," +
          (1 - d / 142) * (j === points.length ? 0.86 : 0.31) +
          ")";
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
  }
  function sync() {
    cancelAnimationFrame(frame);
    ctx.clearRect(0, 0, w, h);
    if (!document.hidden && !media.matches && data.enabled)
      frame = requestAnimationFrame(render);
  }
  window.stopWebTraceFX = () => {
    events.abort();
    cancelAnimationFrame(frame);
    canvas.remove();
  };
  addEventListener("resize", reset, opts);
  addEventListener(
    "pointermove",
    (e) => {
      x = e.clientX;
      y = e.clientY;
    },
    opts,
  );
  media.addEventListener("change", sync, opts);
  document.addEventListener("visibilitychange", sync, opts);
  reset();
  sync();
  return window.stopWebTraceFX;
}
