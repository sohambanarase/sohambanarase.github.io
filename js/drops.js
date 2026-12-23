/* Skills as drops of glass: plain list items, moved by a tiny circle solver.
   Grab, throw, or pick a group to warm those drops up and gather them. */

export function initDrops(arena, { reduced }) {
  const list = arena.querySelector("ul");
  const buttons = [...arena.parentElement.querySelectorAll("[data-group-btn]")];
  const soundBtn = arena.parentElement.querySelector("[data-sound]");
  let group = null, W = 0, H = 0, audio = null, sound = false;

  const drops = [...list.children].map((el, i) => ({ el, i, g: el.dataset.g, x: 0, y: 0, vx: 0, vy: 0, r: 50, sq: 0, sa: 0, svel: 0, grab: false }));

  function measure() {
    W = arena.clientWidth; H = arena.clientHeight;
    const base = Math.sqrt((W * H * 0.52) / (drops.length * Math.PI));
    drops.forEach((d) => {
      const len = d.el.textContent.replace(/\u00ad/g, "").trim().length;
      d.r = Math.max(34, Math.min(92, base * (0.72 + len * 0.045)));
      d.el.style.width = d.el.style.height = `${d.r * 2}px`;
      const longest = Math.max(...d.el.textContent.trim().split(/[\s\u00ad]/).map((w) => w.length));
      d.el.style.fontSize = `${Math.min(d.r * 0.36, (d.r * 1.62) / (longest * 0.56)).toFixed(1)}px`;
    });
  }
  function scatter() {
    drops.forEach((d, i) => {
      const cols = Math.ceil(Math.sqrt((drops.length * W) / H));
      d.x = ((i % cols) + 0.5) * (W / cols); d.y = (Math.floor(i / cols) + 0.5) * (H / Math.ceil(drops.length / cols));
    });
  }

  /* a glass harmonica: pentatonic, so any two drops sound good together */
  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33, 36];
  function ting(d, v) {
    if (!sound || !audio || audio.state !== "running") return;
    const now = audio.currentTime; if (d.last && now - d.last < 0.12) return; d.last = now;
    const f = 392 * 2 ** (SCALE[SCALE.length - 1 - Math.min(15, Math.round(((d.r - 34) / 58) * 15))] / 12);
    [1, 2.76, 5.4].forEach((m, k) => {
      const o = audio.createOscillator(), g = audio.createGain();
      o.frequency.value = f * m; o.connect(g).connect(audio.destination);
      g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime((Math.min(1, v) * 0.07) / (k * 2 + 1), now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.5 / (k + 1)); o.start(now); o.stop(now + 1.6);
    });
  }
  soundBtn?.addEventListener("click", () => {
    sound = !sound;
    if (sound) { audio ||= new AudioContext(); audio.resume().then(() => ting(drops[0], 0.8)); }
    soundBtn.setAttribute("aria-pressed", sound);
    soundBtn.textContent = sound ? "Sound is on" : "Turn sound on";
  });

  buttons.forEach((b) => b.addEventListener("click", () => {
    group = group === b.dataset.groupBtn ? null : b.dataset.groupBtn;
    buttons.forEach((o) => o.setAttribute("aria-pressed", o.dataset.groupBtn === group));
    drops.forEach((d) => { d.el.classList.toggle("is-hot", d.g === group); d.el.classList.toggle("is-dim", !!group && d.g !== group); });
  }));

  if (reduced) { arena.classList.add("is-static"); return { frame() {}, resize() {} }; }

  const pt = (e) => { const r = arena.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const mouse = { x: -999, y: -999 };
  arena.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") [mouse.x, mouse.y] = pt(e); });
  arena.addEventListener("pointerleave", () => { mouse.x = mouse.y = -999; });
  drops.forEach((d) => {
    d.el.addEventListener("pointerdown", (e) => {
      d.grab = true; d.el.setPointerCapture(e.pointerId); [d.tx, d.ty] = pt(e); d.el.classList.add("is-held"); hit(d, 0.6, 0); ting(d, 0.9);
    });
    d.el.addEventListener("pointermove", (e) => { if (d.grab) [d.tx, d.ty] = pt(e); });
    const up = () => { d.grab = false; d.el.classList.remove("is-held"); };
    d.el.addEventListener("pointerup", up); d.el.addEventListener("pointercancel", up);
  });
  const hit = (d, v, a) => { d.svel += Math.min(0.9, v) * 5; d.sa = a; };

  function frame(t, dt) {
    const h = Math.min(dt, 1 / 40);
    for (const d of drops) {
      if (d.grab) { d.vx += ((d.tx - d.x) * 140 - d.vx * 16) * h; d.vy += ((d.ty - d.y) * 140 - d.vy * 16) * h; }
      else {
        d.vx += Math.cos(t * 0.5 + d.i * 1.7) * 22 * h; d.vy += Math.sin(t * 0.43 + d.i * 2.3) * 22 * h;
        if (group) {
          const on = d.g === group, dx = W / 2 - d.x, dy = H / 2 - d.y, l = Math.hypot(dx, dy) + 1;
          if (on) { d.vx += dx * 7 * h; d.vy += dy * 9 * h; }
          else { d.vx -= (dx / l) * 240 * h; d.vy -= (dy / l) * 130 * h; }
        }
        const mx = d.x - mouse.x, my = d.y - mouse.y, ml = Math.hypot(mx, my);
        if (ml < d.r + 70 && ml > d.r * 0.9) { d.vx += (mx / ml) * 260 * h; d.vy += (my / ml) * 260 * h; }
        const f = Math.exp(-h * 1.25); d.vx *= f; d.vy *= f;
      }
      d.x += d.vx * h; d.y += d.vy * h;
    }
    for (let i = 0; i < drops.length; i++) for (let j = i + 1; j < drops.length; j++) {
      const a = drops[i], b = drops[j], dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, o = a.r + b.r - l;
      if (o <= 0) continue;
      const nx = dx / l, ny = dy / l, ma = a.grab ? 0 : 1, mb = b.grab ? 0 : 1, m = ma + mb || 1;
      a.x -= (nx * o * ma) / m; a.y -= (ny * o * ma) / m; b.x += (nx * o * mb) / m; b.y += (ny * o * mb) / m;
      const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rv < 0) {
        const k = rv * 0.92; a.vx += nx * k; a.vy += ny * k; b.vx -= nx * k; b.vy -= ny * k;
        if (rv < -45) { const v = -rv / 700, an = Math.atan2(ny, nx); hit(a, v, an); hit(b, v, an); ting(a, v * 1.6); ting(b, v * 1.6); }
      }
    }
    for (const d of drops) {
      const w = (lo, hi, k, vk) => {
        if (d[k] < lo) { d[k] = lo; if (d[vk] < 0) { if (d[vk] < -60) { hit(d, -d[vk] / 700, k === "x" ? 0 : Math.PI / 2); ting(d, -d[vk] / 500); } d[vk] *= -0.7; } }
        if (d[k] > hi) { d[k] = hi; if (d[vk] > 0) { if (d[vk] > 60) { hit(d, d[vk] / 700, k === "x" ? 0 : Math.PI / 2); ting(d, d[vk] / 500); } d[vk] *= -0.7; } }
      };
      w(d.r, W - d.r, "x", "vx"); w(d.r, H - d.r, "y", "vy");
      d.svel += (-d.sq * 260 - d.svel * 9) * h; d.sq += d.svel * h;
      const s = Math.max(-0.22, Math.min(0.22, d.sq)), a = d.sa;
      d.el.style.transform = `translate3d(${(d.x - d.r).toFixed(1)}px,${(d.y - d.r).toFixed(1)}px,0) rotate(${a}rad) scale(${1 - s},${1 + s}) rotate(${-a}rad)`;
    }
  }
  measure(); scatter();
  drops.forEach((d) => { d.vx = (Math.random() - 0.5) * 520; d.vy = (Math.random() - 0.5) * 420; });
  return { frame, resize() { if (!arena.clientWidth) return; const ow = W, oh = H; measure(); if (!ow) scatter(); else drops.forEach((d) => { d.x *= W / ow; d.y *= H / oh; }); } };
}
