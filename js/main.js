import Lenis from "./vendor/lenis.js";
import { Glass } from "./glass.js";
import { Sand } from "./sand.js";
import { Melt } from "./melt.js";
import { initDrops } from "./drops.js";
import { initLiquid } from "./liquid.js";

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement;
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const touch = matchMedia("(hover: none)").matches;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (t) => t * t * (3 - 2 * t);
const ramp = (v, a, b) => ease(clamp((v - a) / (b - a)));

/* ---------- scrolling ---------- */
const lenis = still || touch ? null : new Lenis({ lerp: 0.11, autoRaf: false });
let vt = null;

function jump(id) {
  const el = id === "top" ? document.body : document.getElementById(id); if (!el) return;
  const y = id === "top" ? 0 : (id === "tools" || (still && id === "path") ? el.querySelector("h2").getBoundingClientRect().top - (innerWidth < 760 ? 92 : 118) : el.getBoundingClientRect().top) + scrollY;
  const go = () => { if (lenis) lenis.scrollTo(y, { immediate: true, force: true }); else scrollTo({ top: y, behavior: "instant" }); };
  const focus = () => { const f = id === "top" ? h1 : el.querySelector("h2") || el; f.tabIndex = -1; f.focus({ preventScroll: true }); f.style.outline = "none"; };
  try { history.pushState(null, "", id === "top" ? location.pathname : `#${id}`); } catch {}
  if (still || !document.startViewTransition || Math.abs(y - scrollY) < innerHeight * 0.9) { lenis ? lenis.scrollTo(y) : go(); focus(); return; }
  transition("jump", () => { go(); tick(performance.now(), true); }).then(focus);
}
function transition(kind, fn) {
  vt?.skipTransition(); root.dataset.vt = kind;
  const mine = (vt = document.startViewTransition(fn));
  return mine.finished.catch(() => {}).then(() => { if (vt === mine) { vt = null; delete root.dataset.vt; } });
}
addEventListener("click", (e) => {
  const a = e.target.closest('a[href^="#"]'); if (!a || e.metaKey || e.ctrlKey) return;
  e.preventDefault(); if (isQuick()) { scrollTo(0, 0); return; } jump(a.hash.slice(1));
});

/* ---------- the 30-second version: same page, one screen, no motion ---------- */
const quickBtn = $("[data-quick]"), isQuick = () => root.dataset.view === "quick";
let backTo = 0;
const place = (y) => { lenis ? lenis.scrollTo(y, { immediate: true, force: true }) : scrollTo({ top: y, behavior: "instant" }); };
function setQuick(on, y = 0) {
  if (on) { backTo = scrollY; root.dataset.view = "quick"; } else delete root.dataset.view;
  quickBtn.textContent = on ? "Full site" : "30-second read";
  lenis?.resize();
  if (!on) { fit(); place(y); tick(performance.now(), true); } else place(0);
}
quickBtn.addEventListener("click", () => {
  const on = !isQuick(), go = () => setQuick(on, on ? 0 : backTo);
  try { history.pushState(null, "", on ? "#quick" : location.pathname); } catch {}
  if (still || !document.startViewTransition) go(); else transition("jump", go);
});
addEventListener("popstate", () => {
  const on = location.hash === "#quick"; if (on !== isQuick()) { setQuick(on, backTo); return; }
  if (on) return;
  const el = location.hash && document.getElementById(location.hash.slice(1)); place(el ? el.offsetTop : 0);
});

/* ---------- theme ---------- */
const sw = $("[data-theme-switch]"), meta = $('meta[name="theme-color"]');
const col = {};
function readColors() {
  const cs = getComputedStyle(root), v = (n) => cs.getPropertyValue(n).trim();
  col.bg = v("--bg"); col.bg2 = v("--bg-2"); col.ink = v("--ink");
  const probe = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const rgb = (c) => { probe.fillStyle = c; probe.fillRect(0, 0, 1, 1); return [...probe.getImageData(0, 0, 1, 1).data].slice(0, 3).map((n) => n / 255); };
  const hot = root.dataset.heat === "hot";
  if (glass) { glass.bg = rgb(col.bg); glass.tint = hot ? [1, 0.55, 0.42] : [0.6, 0.91, 0.93]; }
  if (sand) { sand.ink = rgb(col.ink); sand.sand = hot ? [0.98, 0.66, 0.5] : [0.66, 0.47, 0.22]; }
  meta.content = v("--bg-2");
  sw.setAttribute("aria-label", hot ? "Cool the page down (light mode)" : "Heat the page up (dark mode)"); sw.title = sw.getAttribute("aria-label");
}
sw.addEventListener("click", () => {
  const next = root.dataset.heat === "hot" ? "cool" : "hot";
  const set = () => { root.dataset.heat = next; readColors(); try { localStorage.setItem("theme", next); } catch {} };
  const r = sw.getBoundingClientRect();
  root.style.setProperty("--vx", `${r.left + r.width / 2}px`); root.style.setProperty("--vy", `${r.top + r.height / 2}px`);
  if (still) return set(), queue();
  if (document.startViewTransition) transition("theme", set);
  else { root.classList.add("fade"); set(); const t0 = performance.now(), f = () => { readColors(); performance.now() - t0 < 1000 ? requestAnimationFrame(f) : root.classList.remove("fade"); }; f(); }
});

/* ---------- pieces ---------- */
let glass = null, sand = null;
try { glass = new Glass($("#glass"), { reduced: still }); root.classList.add("has-glass"); } catch (e) { $("#glass").hidden = true; }
try { sand = new Sand($("#sand"), { reduced: still }); } catch (e) { $("#sand").hidden = true; }
const melts = $$("[data-refract]").map((el) => new Melt(el));
const hero = $(".hero"), h1 = $("#hero-title"), hint = $("[data-melt]"), story = $("#story"), steps = $$(".step");
const path = $("#path"), panes = $$(".pane"), digit = $("[data-digit]"), rail = $(".rail"), globe = $("#globe"), face = $("img", globe);
const dock = $(".dock"), drop = $(".dock-drop"), links = $$(".dock a");
readColors();
initLiquid($$("[data-liquid]"));

const live = [
  { el: $("#arena"), it: initDrops($("#arena"), { reduced: still }) },
];
const seen = new IntersectionObserver((es) => es.forEach((e) => { const l = live.find((o) => o.el === e.target); l.on = e.isIntersecting; }), { rootMargin: "80px" });
live.forEach((l) => seen.observe(l.el));

/* ---------- pointer ---------- */
const ptr = { x: -9999, y: -9999, on: false, nx: 0, ny: 0 };
const globeDrag = { on: false, x: 0, y: 0, vx: 0, vy: 0, sx: 0, sy: 0 };
addEventListener("pointermove", (e) => {
  ptr.x = e.clientX; ptr.y = e.clientY; ptr.on = true;
  ptr.nx = (e.clientX / innerWidth) * 2 - 1; ptr.ny = (e.clientY / innerHeight) * 2 - 1;
  const b = e.target.closest?.(".btn"); if (b) heatAt(b, e);
  if (globeDrag.on) { globeDrag.tx = e.clientX - globeDrag.sx; globeDrag.ty = e.clientY - globeDrag.sy; }
}, { passive: true });
document.addEventListener("pointerleave", () => { ptr.on = false; });
function heatAt(b, e) { const r = b.getBoundingClientRect(); b.style.setProperty("--bx", `${e.clientX - r.left}px`); b.style.setProperty("--by", `${e.clientY - r.top}px`); }

const melted = () => { hint.classList.add("done"); };
addEventListener("pointerdown", (e) => {
  ptr.x = e.clientX; ptr.y = e.clientY; ptr.on = true;
  const b = e.target.closest(".btn"); if (b) heatAt(b, e);
  if (!glass || still || scrollY > innerHeight * 0.6 || (e.target.closest("a, button") && !e.target.closest("[data-melt]"))) return;
  if (e.target.closest("[data-melt]") || glass.hits(e.clientX, e.clientY)) { glass.ripple(e.clientX, e.clientY); glass.press(); }
});
const letGo = (e) => { if (glass?.release()) melted(); globeDrag.on = false; if (e.pointerType !== "mouse") ptr.on = false; };
addEventListener("pointerup", letGo); addEventListener("pointercancel", letGo);
hint.addEventListener("keydown", (e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); glass?.press(); } });
hint.addEventListener("keyup", () => glass?.release()); hint.addEventListener("blur", () => glass?.release());
addEventListener("contextmenu", (e) => { if (touch && e.target.closest(".hero, .globe")) e.preventDefault(); });
globe.addEventListener("pointerdown", (e) => { e.preventDefault(); Object.assign(globeDrag, { on: true, sx: e.clientX - globeDrag.x, sy: e.clientY - globeDrag.y, tx: globeDrag.x, ty: globeDrag.y }); globe.setPointerCapture(e.pointerId); });
globe.style.touchAction = "pan-y";

$("[data-copy]").addEventListener("click", async (e) => {
  const b = e.currentTarget, was = "Copy address";
  try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = "Address copied"; } catch { b.textContent = b.dataset.copy; }
  setTimeout(() => { b.textContent = was; }, 2600);
});

/* ---------- path rail ---------- */
panes.forEach((p, i) => {
  const b = document.createElement("button"); b.type = "button"; b.textContent = $("h3", p).textContent.replace(" Corporate Audit", "").replace(" Healthcare", "");
  b.addEventListener("click", () => { const y = path.offsetTop + (path.offsetHeight - innerHeight) * (i / (panes.length - 1)); lenis ? lenis.scrollTo(y, { duration: 1.4 }) : scrollTo({ top: y, behavior: "smooth" }); });
  rail.append(b);
});
const railBtns = $$("button", rail);
let front = -1, step = -1, active = null;

/* ---------- sand inside the globe ---------- */
const grains = Array.from({ length: 150 }, (_, i) => { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * 0.4; return { x: Math.cos(a) * r, y: Math.sin(a) * r, vx: 0, vy: 0, s: 0.005 + Math.random() * 0.007, c: i % 5 }; });
let globeIn = false, settled = false;
function stepGlobe(dt) {
  const g = globeDrag, h = Math.min(dt, 1 / 40), ax0 = g.vx, ay0 = g.vy;
  const tx = g.on ? g.tx : 0, ty = g.on ? g.ty : 0, k = g.on ? 260 : 90, d = g.on ? 24 : 7;
  g.vx += ((tx - g.x) * k - g.vx * d) * h; g.vy += ((ty - g.y) * k - g.vy * d) * h; g.x += g.vx * h; g.y += g.vy * h;
  const jx = (g.vx - ax0) / 420, jy = (g.vy - ay0) / 420;
  for (const p of grains) {
    p.vx += -jx * (0.6 + Math.random()) + (Math.random() - 0.5) * Math.abs(jx + jy) * 1.4; p.vy += -jy * (0.6 + Math.random()) + 0.75 * h - Math.random() * Math.abs(jx) * 0.8;
    p.vx *= 1 - 1.5 * h; p.vy *= 1 - 1.5 * h; p.x += p.vx * h; p.y += p.vy * h;
    const l = Math.hypot(p.x, p.y), R = 0.41 - p.s * 5 * (p.c / 5);
    if (l > R) { const nx = p.x / l, ny = p.y / l, v = p.vx * nx + p.vy * ny; p.x = nx * R; p.y = ny * R; if (v > 0) { p.vx -= nx * v * 1.25; p.vy -= ny * v * 1.25; } p.vx *= 0.96; }
  }
}

/* what the glass sees behind itself */
let mode = "hero", globeBox = null;
function paintBack(x, w, h) {
  const g = x.createLinearGradient(0, -scrollY, 0, innerHeight * 0.7 - scrollY);
  g.addColorStop(0, col.bg2); g.addColorStop(1, col.bg); x.fillStyle = g; x.fillRect(-2 * w, -2 * h, 5 * w, 5 * h);
  melts.forEach((m) => m.paint(x, scrollY, h, col.ink));
  if (mode === "globe" && globeBox && face.complete) {
    const { cx, cy, s } = globeBox, hot = root.dataset.heat === "hot", R = s * 0.8;
    x.save(); x.beginPath(); x.arc(cx, cy, R, 0, 7); x.clip();
    const f = x.createLinearGradient(0, cy - R, 0, cy + R); f.addColorStop(0, hot ? "#7a1838" : "#eefafa"); f.addColorStop(1, hot ? "#ff8a3c" : "#7cc7cf"); x.globalAlpha = 0.9; x.fillStyle = f; x.fillRect(cx - R, cy - R, 2 * R, 2 * R); x.globalAlpha = 1;
    const q = s * 0.7; x.drawImage(face, cx - q / 2, cy - q * 0.5, q, q);
    grains.forEach((p) => { x.fillStyle = ["#ffd27a", "#ff9a45", "#e8b35c", "#fff0c9", "#d97a2b"][p.c]; x.beginPath(); x.arc(cx + p.x * s, cy + p.y * s, p.s * s, 0, 7); x.fill(); });
    x.restore();
  }
}

/* ---------- layout ---------- */
let L = {};
function measure() {
  if (isQuick()) return;   // nothing to measure while the full site is hidden
  const box = $("#glass").getBoundingClientRect();
  if (glass && (Math.abs(box.width - glass.w) > 1 || Math.abs(box.height - glass.h) > 1)) glass.resize();
  melts.forEach((m) => m.layout());
  L = { story: story.offsetTop, storyH: story.offsetHeight, path: path.offsetTop, pathH: path.offsetHeight, hello: $("#hello").offsetTop, h1: h1.offsetTop, h1H: h1.offsetHeight, vh: innerHeight, vw: innerWidth,
    marks: links.map((a) => ({ a, y: $(a.hash).offsetTop })) };
  active = null;
}
function setDrop(a) {
  if (a === active) return; const was = links.indexOf(active), now = links.indexOf(a); active = a;
  links.forEach((l) => (l === a ? l.setAttribute("aria-current", "true") : l.removeAttribute("aria-current")));
  if (!a) { drop.classList.remove("on"); return; }
  drop.classList.toggle("fwd", now > was); drop.classList.toggle("rev", now < was);
  drop.style.setProperty("--l", `${a.offsetLeft}px`); drop.style.setProperty("--r", `${dock.clientWidth - a.offsetLeft - a.offsetWidth}px`); drop.classList.add("on");
}

/* ---------- the loop ---------- */
let last = performance.now(), start = null, la = 0, pathP = 0, lastY = -1, stillFor = 0;
function tick(now, once) {
  if (!once) { lenis?.raf(now); }
  if (isQuick()) { last = now; if (!once && !still) requestAnimationFrame(tick); return; }
  const dt = clamp((now - last) / 1000, 0.001, 0.2); if (!once) last = now;
  start ??= now; const t = now / 1000, y = scrollY, { vh, vw } = L, narrow = vw < 760;
  // once scrolling stops, half-finished scenes glide to the nearest finished one
  stillFor = Math.abs(y - lastY) > 0.5 ? 0 : stillFor + dt; lastY = y; const idle = stillFor > 0.22;

  root.classList.toggle("scrolled", y > 60);
  let cur = null; for (const m of L.marks) if (y + vh * 0.45 >= m.y) cur = m.a; setDrop(cur);

  // rim light on every pane
  const ang = touch ? 135 + Math.sin(y / 520) * 70 : 135 + ptr.nx * 60 + ptr.ny * 25, q = Math.round(ang / 3) * 3;
  if (q !== la && !still) { la = q; root.style.setProperty("--la", `${q}deg`); }

  // headlines: one warm sweep on load, then they answer to the pointer
  const intro = (now - start) / 1500;
  const sweep = !still && intro < 1 ? { x: vw * (intro * 1.5 - 0.25), y: L.h1 + L.h1H * (0.3 + 0.4 * intro) } : null;
  const pp = still ? null : sweep || (ptr.on ? { x: ptr.x, y: ptr.y + y } : null);
  if (y < vh) melts[0].apply(pp, dt);
  if (y > L.hello - vh) melts[1].apply(sweep ? null : pp, dt);

  // sand
  if (sand && y > L.story - vh && y < L.story + L.storyH) {
    if (still) sand.p = 3;
    else {
      const e = (y - (L.story - vh * 0.75)) / (vh * 0.75), k = (y - L.story) / (L.storyH - vh);
      let p = k <= 0 ? clamp(e) : 1 + ramp(k, 0.16, 0.42) + ramp(k, 0.56, 0.84); if (idle && k > 0) p = Math.round(p);
      sand.p += (p - sand.p) * (once ? 1 : 1 - Math.exp(-dt * (idle ? 2.5 : 9)));
      const s = p < 1.5 ? 0 : p < 2.5 ? 1 : 2; if (s !== step) { step = s; steps.forEach((el, i) => el.classList.toggle("is-on", i === s)); }
      const top = L.story - y > 0 ? L.story - y : Math.min(0, L.story + L.storyH - vh - y);
      const m = sand.mouse; m[0] = ptr.x - vw / 2; m[1] = ptr.y - top - vh / 2; m[2] += ((ptr.on ? 1 : 0) - m[2]) * 0.1;
    }
    sand.hot = root.dataset.heat === "hot" ? 1 : 0; sand.frame(t);
  }

  // panes
  if (!still && y > L.path - vh && y < L.path + L.pathH) {
    const n = panes.length - 1, raw = clamp((y - L.path) / (L.pathH - vh)) * n, i0 = Math.min(n - 1, Math.floor(raw)), f = raw - i0;
    const goal = i0 + (idle ? Math.round(f) : ramp(f, 0.28, 0.72)); pathP += (goal - pathP) * (once ? 1 : 1 - Math.exp(-dt * (idle ? 5 : 14))); const P = pathP;
    panes.forEach((p, i) => {
      const d = i - P, vis = d > -0.7 && d < 3.4; p.style.visibility = vis ? "visible" : "hidden"; if (!vis) return;
      const s = d >= 0 ? 1 / (1 + d * 0.34) : 1 - d * 1.5, ty = d >= 0 ? -(1 - 1 / (1 + d * 0.55)) * vh * 0.52 : -d * vh * 0.35;
      const tx = d >= 0 ? Math.sin(i * 2.4) * Math.min(d, 1.5) * vw * 0.035 + ptr.nx * -d * 14 : d * vw * 0.12;
      p.style.opacity = d >= 0 ? clamp(1.05 - d * 0.3) : clamp(1 + d * 1.9);
      p.style.setProperty("--c", d > 0 ? clamp(1 - d * 1.9).toFixed(2) : 1); p.style.zIndex = 20 - i; p.style.transform = `translate(-50%,-50%) translate3d(${tx.toFixed(1)}px,${ty.toFixed(1)}px,0) scale(${s.toFixed(4)}) rotate(${d < 0 ? (d * 7).toFixed(2) : 0}deg)`;
    });
    const fr = Math.round(P); if (fr !== front) {
      front = fr; panes.forEach((p, i) => p.classList.toggle("is-front", i === fr)); railBtns.forEach((b, i) => b.setAttribute("aria-current", i === fr));
      const dg = panes[fr].dataset.year.slice(-1); if (digit.textContent !== dg) { digit.textContent = dg; digit.classList.remove("roll"); void digit.offsetWidth; digit.classList.add("roll"); }
    }
  }

  live.forEach((l) => { if (l.on && !still) l.it.frame(t, dt); });

  // the glass
  if (glass) {
    const p = glass.pose, e = clamp(y / (vh * 0.8)), hot = root.dataset.heat === "hot" ? 1 : 0;
    glass.hot += (hot - glass.hot) * (still || once ? 1 : 1 - Math.exp(-dt * 3.2));
    glass.pointer = ptr; glass.light.x = ptr.nx; glass.light.y = -ptr.ny;
    if (y < vh * 1.05) {
      mode = "hero"; glass.lockX = glass.lockY = still;
      const bx = narrow ? vw * 0.66 : vw * 0.775, by = L.h1 + L.h1H * (narrow ? 0.53 : 0.5), s = narrow ? Math.min(vw * 0.31, vh * 0.17) : Math.min(vw * 0.165, vh * 0.32);
      if (still) Object.assign(p, { x: bx, y: by - y, s, depth: 0.24, clear: 0, alpha: 1, cast: "flow" });
      else {
        const px = ptr.on && !touch ? ptr.nx * vw * 0.03 : 0;
        Object.assign(p, { x: bx + (vw / 2 - bx) * ease(e) + px, y: by - y * 0.72 + Math.sin(t * 0.7) * 6, s: s * (1 - 0.72 * ease(e)), depth: 0.24, clear: 0, alpha: e < 0.86 ? 1 : 0, cast: "flow" });
      }
      hint.style.setProperty("--hx", `${bx}px`); hint.style.setProperty("--hy", `${L.h1 + L.h1H + (narrow ? -6 : 10)}px`);
      globeIn = false;
    } else if (y > L.hello - vh * 0.95) {
      const r = globe.getBoundingClientRect(), s = r.width / 1.6;
      if (mode !== "globe") { mode = "globe"; glass.cur.x = r.left + r.width / 2; glass.cur.s = s; glass.cur.clear = 1; glass.cur.depth = 0.02; glass.settle("ball"); }
      if (!globeIn && r.top < vh * 0.7) { globeIn = true; if (!still) { globeDrag.vx = 900; globeDrag.vy = -500; } }
      if (!still) stepGlobe(dt); else if (!settled) { settled = true; for (let i = 0; i < 400; i++) stepGlobe(1 / 40); }
      const cx = r.left + r.width / 2 + globeDrag.x, cy = r.top + r.height / 2 + globeDrag.y; globeBox = { cx, cy, s };
      glass.lockX = glass.lockY = true; Object.assign(p, { x: cx, y: cy, s, depth: 0.02, clear: 1, alpha: 1, cast: "ball" });
      face.style.opacity = 0;
    } else p.alpha = 0;
    if (y >= vh * 1.05 && mode === "globe" && p.alpha === 0) mode = "away";
    glass.frame(t, dt, paintBack);
  }
  if (!once && !still) requestAnimationFrame(tick);
}
let queued = false; const queue = () => { if (!queued) { queued = true; requestAnimationFrame((n) => { queued = false; tick(n, true); }); } };

let rw = innerWidth, rh = innerHeight;
function onResize() {
  // phones fire resize when the URL bar slides away; only the width matters there
  if (touch && innerWidth === rw && Math.abs(innerHeight - rh) < 130) return;
  rw = innerWidth; rh = innerHeight;
  if (!isQuick()) fit(); if (still) queue();
}
function fit() { glass?.resize(); sand?.resize(); live.forEach((l) => l.it.resize()); measure(); }
addEventListener("resize", onResize);
new ResizeObserver(() => measure()).observe(document.body);

Promise.all([document.fonts.load("900 40px AnybodyCut", "Oh"), document.fonts.load("900 40px Anybody", "Oh"), document.fonts.load("400 16px 'Instrument Sans'", "a")]).catch(() => {}).then(() => {
  if (isQuick()) quickBtn.textContent = "Full site"; else fit();
  if (still) { addEventListener("scroll", queue, { passive: true }); queue(); face.addEventListener("load", queue); }
  else requestAnimationFrame(tick);
});
