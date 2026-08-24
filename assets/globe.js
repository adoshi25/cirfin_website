/* ============================================================
   CirFin — geographic network globe
   A dependency-free canvas globe: dots are plotted only on real
   landmass (using the simplified continent outlines in data.js),
   with glowing markers at every location a conversation happened.
   ============================================================ */

(function () {
  const canvas = document.getElementById("globe");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const tooltip = document.getElementById("globe-tooltip");

  const ACCENT = "47,190,115"; // rgb — keep in sync with --accent

  function inkRGB() {
    // land dots / graticule ring — light ink on dark bg, dark ink on light bg
    return document.documentElement.getAttribute("data-theme") === "light"
      ? "26,23,18"
      : "243,239,231";
  }

  let W, H, R, DPR;
  let basePoints = [];
  let ry = 0.55;     // rotation around Y (start roughly on the Atlantic)
  let rx = -0.18;    // slight tilt
  let autoSpeed = 0.0016;
  let dragging = false;
  let lastX = 0, lastY = 0;
  let paused = false;

  const io = ("IntersectionObserver" in window)
    ? new IntersectionObserver((entries) => { paused = !entries[0].isIntersecting; }, { threshold: 0.05 })
    : null;
  if (io) io.observe(canvas);

  /* ---------- geometry helpers ---------- */

  function fibonacciSphere(n) {
    const pts = [];
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < n; i++) {
      const y = 1 - (i / (n - 1)) * 2;
      const radius = Math.sqrt(1 - y * y);
      const theta = golden * i;
      pts.push({ x: Math.cos(theta) * radius, y, z: Math.sin(theta) * radius });
    }
    return pts;
  }

  function latLonToXYZ(lat, lon) {
    const la = (lat * Math.PI) / 180;
    const lo = (lon * Math.PI) / 180;
    return {
      x: Math.cos(la) * Math.sin(lo),
      y: Math.sin(la),
      z: Math.cos(la) * Math.cos(lo),
    };
  }

  function xyzToLatLon(p) {
    const lat = (Math.asin(Math.max(-1, Math.min(1, p.y))) * 180) / Math.PI;
    const lon = (Math.atan2(p.x, p.z) * 180) / Math.PI;
    return { lat, lon };
  }

  // ray-casting point-in-polygon; polygon points are [lat, lon]
  function pointInPolygon(lat, lon, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const yi = poly[i][0], xi = poly[i][1];
      const yj = poly[j][0], xj = poly[j][1];
      const intersect =
        yi > lat !== yj > lat &&
        lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function isLand(lat, lon) {
    if (lat < -63) return true; // Antarctica, treated as a polar cap
    for (let i = 0; i < LAND_POLYGONS.length; i++) {
      if (pointInPolygon(lat, lon, LAND_POLYGONS[i].points)) return true;
    }
    return false;
  }

  function buildLandDots() {
    const n = window.innerWidth < 700 ? 5000 : 8500;
    const candidates = fibonacciSphere(n);
    const land = [];
    for (let i = 0; i < candidates.length; i++) {
      const { lat, lon } = xyzToLatLon(candidates[i]);
      if (isLand(lat, lon)) land.push(candidates[i]);
    }
    return land;
  }

  /* ---------- canvas setup ---------- */

  function resize() {
    const rect = canvas.parentElement.getBoundingClientRect();
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = rect.width;
    H = rect.height;
    canvas.width = W * DPR;
    canvas.height = H * DPR;
    canvas.style.width = W + "px";
    canvas.style.height = H + "px";
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    R = Math.min(W, H) * 0.42;
  }

  function project(p, rotY, rotX) {
    let x = p.x * Math.cos(rotY) + p.z * Math.sin(rotY);
    let z = -p.x * Math.sin(rotY) + p.z * Math.cos(rotY);
    let y = p.y;
    let y2 = y * Math.cos(rotX) - z * Math.sin(rotX);
    let z2 = y * Math.sin(rotX) + z * Math.cos(rotX);
    return { sx: W / 2 + x * R, sy: H / 2 - y2 * R, z: z2 };
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);

    const grad = ctx.createRadialGradient(W / 2, H / 2, R * 0.6, W / 2, H / 2, R * 1.35);
    grad.addColorStop(0, `rgba(${ACCENT},0.06)`);
    grad.addColorStop(1, `rgba(${ACCENT},0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(W / 2, H / 2, R * 1.35, 0, Math.PI * 2);
    ctx.fill();

    const ink = inkRGB();
    ctx.strokeStyle = `rgba(${ink},0.10)`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(W / 2, H / 2, R, 0, Math.PI * 2);
    ctx.stroke();

    const drawn = [];
    basePoints.forEach((p) => {
      const proj = project(p, ry, rx);
      if (proj.z < -0.05) return;
      drawn.push({ proj, kind: "base" });
    });

    const markerProj = MARKERS.map((m) => {
      const v = latLonToXYZ(m.lat, m.lon);
      const proj = project(v, ry, rx);
      return { proj, kind: "marker", data: m };
    });
    markerProj.forEach((m) => { if (m.proj.z > -0.2) drawn.push(m); });

    drawn.sort((a, b) => a.proj.z - b.proj.z);

    drawn.forEach((d) => {
      const depth = (d.proj.z + 1) / 2;
      if (d.kind === "base") {
        const alpha = 0.14 + depth * 0.42;
        const size = 0.65 + depth * 1.05;
        ctx.fillStyle = `rgba(${ink},${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(d.proj.sx, d.proj.sy, size, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const alpha = 0.4 + depth * 0.6;
        const size = 2.2 + depth * 2.2;
        ctx.save();
        ctx.shadowColor = `rgba(${ACCENT},0.9)`;
        ctx.shadowBlur = 10;
        ctx.fillStyle = `rgba(${ACCENT},${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(d.proj.sx, d.proj.sy, size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        d.data._sx = d.proj.sx;
        d.data._sy = d.proj.sy;
        d.data._visible = d.proj.z > -0.05;
      }
    });
  }

  function tick() {
    if (!paused) {
      if (!dragging) ry += autoSpeed;
      draw();
    }
    requestAnimationFrame(tick);
  }

  /* ---------- interaction ---------- */

  function pointerDown(x, y) {
    dragging = true;
    lastX = x; lastY = y;
  }
  function pointerMove(x, y) {
    if (!dragging) { handleHover(x, y); return; }
    const dx = x - lastX, dy = y - lastY;
    ry += dx * 0.005;
    rx += dy * 0.003;
    rx = Math.max(-0.9, Math.min(0.9, rx));
    lastX = x; lastY = y;
  }
  function pointerUp() { dragging = false; }

  function handleHover(x, y) {
    let closest = null, closestDist = 18;
    MARKERS.forEach((m) => {
      if (!m._visible) return;
      const d = Math.hypot(m._sx - x, m._sy - y);
      if (d < closestDist) { closestDist = d; closest = m; }
    });
    if (closest) {
      tooltip.style.opacity = "1";
      tooltip.style.left = closest._sx + 14 + "px";
      tooltip.style.top = closest._sy - 6 + "px";
      tooltip.innerHTML = `<strong>${closest.name}</strong><span>${closest.note}</span>`;
      canvas.style.cursor = "pointer";
    } else {
      tooltip.style.opacity = "0";
      canvas.style.cursor = "grab";
    }
  }

  canvas.addEventListener("mousedown", (e) => {
    const r = canvas.getBoundingClientRect();
    pointerDown(e.clientX - r.left, e.clientY - r.top);
    canvas.style.cursor = "grabbing";
  });
  window.addEventListener("mousemove", (e) => {
    const r = canvas.getBoundingClientRect();
    pointerMove(e.clientX - r.left, e.clientY - r.top);
  });
  window.addEventListener("mouseup", () => { pointerUp(); canvas.style.cursor = "grab"; });

  canvas.addEventListener("touchstart", (e) => {
    const t = e.touches[0];
    const r = canvas.getBoundingClientRect();
    pointerDown(t.clientX - r.left, t.clientY - r.top);
  }, { passive: true });
  canvas.addEventListener("touchmove", (e) => {
    const t = e.touches[0];
    const r = canvas.getBoundingClientRect();
    pointerMove(t.clientX - r.left, t.clientY - r.top);
  }, { passive: true });
  canvas.addEventListener("touchend", pointerUp);

  window.addEventListener("resize", () => { resize(); });

  basePoints = buildLandDots();
  resize();
  tick();
})();
