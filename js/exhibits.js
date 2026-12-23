/* Three small working models, one per project. All of them are toys made for
   this page, and the page says so. */

const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const lerp = (a, b, t) => a + (b - a) * t;

function fit(canvas) {
  const r = { width: canvas.clientWidth, height: canvas.clientHeight }, d = Math.min(devicePixelRatio || 1, 2);
  canvas.width = r.width * d; canvas.height = r.height * d;
  const x = canvas.getContext("2d"); x.setTransform(d, 0, 0, d, 0, 0);
  return { x, w: r.width, h: r.height };
}

/* ---------- 1. Does the picture match the words? ---------- */
export function initMatch(root) {
  const R = "#E5402A", B = "#2F6BE0", Y = "#F2A71B", G = "#1F9A78";
  const ball = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/><ellipse cx="${x - r * 0.32}" cy="${y - r * 0.4}" rx="${r * 0.26}" ry="${r * 0.16}" fill="#fff" opacity=".7" transform="rotate(-32 ${x - r * 0.32} ${y - r * 0.4})"/>`;
  const cube = (x, y, s, c) => `<rect x="${x - s / 2}" y="${y - s / 2}" width="${s}" height="${s}" rx="${s * 0.08}" fill="${c}"/><rect x="${x - s / 2}" y="${y - s / 2}" width="${s}" height="${s * 0.16}" rx="${s * 0.08}" fill="#fff" opacity=".28"/>`;
  const tri = (x, y, s, c) => `<path d="M${x} ${y - s * 0.55} L${x + s * 0.6} ${y + s * 0.5} L${x - s * 0.6} ${y + s * 0.5}Z" fill="${c}" stroke="${c}" stroke-width="8" stroke-linejoin="round"/>`;
  const cup = (x, y, c) => `<path d="M${x + 26} ${y - 14} a18 18 0 1 1 0 32" fill="none" stroke="${c}" stroke-width="9"/><path d="M${x - 30} ${y - 28} h60 v40 a22 22 0 0 1 -22 22 h-16 a22 22 0 0 1 -22 -22z" fill="${c}"/>`;
  const rounds = [
    { p: "A red ball on top of a blue box", s: cube(200, 200, 110, R) + ball(200, 96, 49, B), ok: false, why: "The colours are swapped. Right objects, wrong pairing." },
    { p: "Three yellow cups in a row", s: cup(70, 160, Y) + cup(160, 160, Y) + cup(250, 160, Y) + cup(340, 160, Y), ok: false, why: "There are four. Counting is a classic slip." },
    { p: "A green triangle to the left of a red ball", s: tri(125, 155, 100, G) + ball(275, 158, 56, R), ok: true, why: "Shape, colour and position all hold up." },
    { p: "A small blue box under a big yellow ball", s: ball(200, 205, 32, Y) + cube(200, 100, 122, B), ok: false, why: "Size and position are both flipped." },
    { p: "Two red boxes and one blue ball", s: cube(105, 165, 82, R) + ball(200, 165, 41, B) + cube(295, 165, 82, R), ok: true, why: "Two boxes, one ball, right colours." },
  ];
  const el = (s) => root.querySelector(s);
  const svg = el("svg"), prompt = el("[data-prompt]"), out = el("[data-out]"), ask = el("[data-ask]"), next = el("[data-next]");
  let i = 0, score = 0;
  const show = () => {
    const r = rounds[i];
    prompt.textContent = r.p; svg.innerHTML = r.s; svg.setAttribute("aria-label", `Picture ${i + 1} of ${rounds.length}`);
    svg.classList.remove("develop"); void svg.getBoundingClientRect(); svg.classList.add("develop");
    out.textContent = "Does the picture match?"; ask.hidden = false; next.hidden = true; root.dataset.state = "";
  };
  ask.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    const right = (b.value === "yes") === rounds[i].ok; if (right) score++;
    root.dataset.state = right ? "right" : "wrong";
    out.textContent = `${right ? "Good eye." : "Not quite."} ${rounds[i].why}`;
    if (i === rounds.length - 1) out.textContent += ` You got ${score} of ${rounds.length}.`;
    ask.hidden = true; next.hidden = false; next.textContent = i === rounds.length - 1 ? "Play again" : "Next picture"; next.focus({ preventScroll: true });
  });
  next.addEventListener("click", () => { i = (i + 1) % rounds.length; if (!i) score = 0; show(); ask.querySelector("button").focus({ preventScroll: true }); });
  show();
}

/* ---------- 2. A steerable probe finding its way through a vessel ---------- */
export function initRobot(root, { reduced }) {
  const canvas = root.querySelector("canvas"), btns = [...root.querySelectorAll("[data-goal]")], out = root.querySelector("[data-out]");
  // tree in unit space (x 0..1, y 0..1): shared trunk, then branches
  const TREE = {
    trunk: [[-0.04, 0.6], [0.1, 0.58], [0.2, 0.48], [0.31, 0.47]],
    up: [[0.31, 0.47], [0.41, 0.41], [0.47, 0.29], [0.57, 0.25]],
    down: [[0.31, 0.47], [0.43, 0.56], [0.52, 0.67], [0.63, 0.69]],
    a: [[0.57, 0.25], [0.67, 0.21], [0.76, 0.12], [0.89, 0.15]],
    b: [[0.57, 0.25], [0.68, 0.31], [0.77, 0.42], [0.9, 0.42]],
    c: [[0.63, 0.69], [0.73, 0.71], [0.79, 0.61], [0.9, 0.66]],
    d: [[0.63, 0.69], [0.72, 0.77], [0.8, 0.88], [0.91, 0.88]],
  };
  const ROUTES = [["trunk", "up", "a"], ["trunk", "up", "b"], ["trunk", "down", "c"], ["trunk", "down", "d"]];
  const bez = (p, t) => { const u = 1 - t; return [0, 1].map((k) => u * u * u * p[0][k] + 3 * u * u * t * p[1][k] + 3 * u * t * t * p[2][k] + t * t * t * p[3][k]); };
  const routes = ROUTES.map((r) => r.flatMap((s, k) => Array.from({ length: 40 }, (_, i) => bez(TREE[s], (i + (k ? 1 : 0)) / 40))));
  const common = (a, b) => { let i = 0; while (i < 120 && ROUTES[a][(i / 40) | 0] === ROUTES[b][(i / 40) | 0]) i++; return i - 1; };
  let c = fit(canvas), cur = 0, goal = 0, pos = 6, said = "";
  const say = (s) => { if (s !== said) out.textContent = said = s; };
  const pick = (g) => {
    goal = g; btns.forEach((b, i) => b.setAttribute("aria-pressed", i === g));
    if (reduced) { cur = g; pos = 112; draw(0); say(`Reached point ${g + 1}.`); }
  };
  const place = () => btns.forEach((b, i) => { const e = routes[i][119]; b.style.left = `${e[0] * 100}%`; b.style.top = `${e[1] * 100}%`; });
  btns.forEach((b, i) => { b.addEventListener("click", () => pick(i)); });

  function draw(t) {
    const { x, w, h } = c, P = (q) => [q[0] * w, q[1] * h], th = Math.min(w, h * 1.5);
    x.clearRect(0, 0, w, h);
    const line = (pts, lw, col) => { x.beginPath(); pts.forEach((q, i) => (i ? x.lineTo(...P(q)) : x.moveTo(...P(q)))); x.lineWidth = lw; x.strokeStyle = col; x.stroke(); };
    x.lineCap = x.lineJoin = "round";
    const beat = reduced ? 0 : Math.sin(t * 2.4) * 0.03;
    const V = css("--vessel"), V2 = css("--vessel-in"), ink = css("--ink"), hot = css("--accent");
    routes.forEach((r) => line(r, th * (0.115 + beat * 0.12), V));
    routes.forEach((r) => line(r, th * (0.088 + beat * 0.12), V2));
    x.save(); x.translate(-th * 0.004, -th * 0.034); x.globalAlpha = 0.45; routes.forEach((r) => line(r.slice(3, 112), th * 0.007, css("--shine"))); x.restore();
    // planned route
    x.setLineDash([2, 9]); x.globalAlpha = 0.75; line(routes[goal].slice(0, 120), 2.5, ink); x.setLineDash([]); x.globalAlpha = 1;
    // probe body
    const body = routes[cur].slice(0, Math.max(2, Math.floor(pos))), f = pos % 1, i = Math.min(118, Math.floor(pos));
    const tip = [0, 1].map((k) => lerp(routes[cur][i][k], routes[cur][i + 1][k], f));
    body.push(tip);
    line(body, th * 0.034, ink); line(body, th * 0.02, css("--steel"));
    x.setLineDash([1.5, 6.5]); x.lineCap = "butt"; line(body, th * 0.02, ink); x.setLineDash([]); x.lineCap = "round";
    // camera cone + tracking frame
    const q = routes[cur][Math.max(0, i - 3)], [tx, ty] = P(tip), [qx, qy] = P(q), an = Math.atan2(ty - qy, tx - qx);
    const gr = x.createRadialGradient(tx, ty, 0, tx, ty, th * 0.2); gr.addColorStop(0, hot); gr.addColorStop(1, "transparent");
    x.globalAlpha = 0.5; x.fillStyle = gr; x.beginPath(); x.moveTo(tx, ty); x.arc(tx, ty, th * 0.2, an - 0.42, an + 0.42); x.fill(); x.globalAlpha = 1;
    x.fillStyle = hot; x.beginPath(); x.arc(tx, ty, th * 0.021, 0, 7); x.fill();
    const s = th * 0.05; x.strokeStyle = ink; x.lineWidth = 1.5;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { x.beginPath(); x.moveTo(tx + a * s, ty + b * s * 0.5); x.lineTo(tx + a * s, ty + b * s); x.lineTo(tx + a * s * 0.5, ty + b * s); x.stroke(); }
  }
  place(); pick(0);
  if (reduced) draw(0);
  return {
    resize() { c = fit(canvas); if (reduced) draw(0); },
    frame(t, dt) {
      const v = 46 * dt;
      if (cur !== goal) { const m = common(cur, goal); pos -= v * 1.5; say(`Backing up to the last fork, then on to point ${goal + 1}.`); if (pos <= m) { pos = Math.max(m, 0); cur = goal; } }
      else if (pos < 112) { pos = Math.min(112, pos + v); say(`Following the route to point ${goal + 1}.`); }
      else say(`Reached point ${goal + 1}. Pick another one.`);
      draw(t);
    },
  };
}

/* ---------- 3. 120 made-up participants that sort themselves ---------- */
export function initTrial(root, { reduced }) {
  const canvas = root.querySelector("canvas"), tip = root.querySelector("[data-tip]"), out = root.querySelector("[data-out]"), btns = [...root.querySelectorAll("[data-view]")];
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const SITES = ["Bonn", "Vienna", "Pune", "Munich"], STAGES = ["Screening", "Treatment", "Follow-up", "Done"];
  const people = Array.from({ length: 120 }, (_, i) => {
    const site = Math.min(3, Math.floor(rnd() * 4)), a = rnd(), stage = a < 0.2 ? 0 : a < 0.62 ? 1 : a < 0.85 ? 2 : 3;
    return { id: i + 1, site, stage, flag: stage < 3 && rnd() < 0.1, x: 0, y: 0, vx: 0, vy: 0 };
  });
  const flagged = people.filter((p) => p.flag).length;
  const VIEWS = {
    all: { keys: [""], of: () => 0, say: "120 people in one trial. Hard to see anything yet." },
    site: { keys: SITES, of: (p) => p.site, say: "Sorted by site. Now you can see where people are." },
    stage: { keys: STAGES, of: (p) => p.stage, say: "Sorted by stage. Most people are in treatment." },
    flag: { keys: ["On track", "Missed a visit"], of: (p) => +p.flag, say: `${flagged} people missed a visit. That is who to call today.` },
  };
  let c = fit(canvas), view = "all", heads = [], r = 7, hover = null;
  function layout(jump) {
    const v = VIEWS[view], n = v.keys.length, narrow = c.w < 460, rows = narrow && n > 2 ? 2 : 1, cols = Math.ceil(n / rows);
    const top = n > 1 ? 34 : 14, cw = c.w / cols, ch = c.h / rows;
    r = Math.max(4.5, Math.min(9, Math.sqrt((c.w * c.h) / 120) * 0.2));
    heads = [];
    v.keys.forEach((k, g) => {
      const inG = people.filter((p) => v.of(p) === g), x0 = (g % cols) * cw + 14;
      const gy = rows === 1 ? 0 : Math.floor(g / cols) * ch;
      let gap = r * 2 + 4, per = Math.floor((cw - 28) / gap);
      while (Math.ceil(inG.length / per) * gap > ch - top - 14 && gap > r * 2 + 1) { gap -= 0.5; per = Math.floor((cw - 28) / gap); }
      if (n === 1) { per = [10, 12, 15, 20, 24].reduce((a, b) => (Math.abs(b - Math.sqrt((120 * c.w) / c.h)) < Math.abs(a - Math.sqrt((120 * c.w) / c.h)) ? b : a)); gap = Math.min((c.w - 28) / per, (c.h - 28) / Math.ceil(120 / per)); }
      if (k) heads.push([k, inG.length, x0, gy + 20]);
      inG.forEach((p, i) => { p.tx = x0 + (i % per) * gap + r; p.ty = gy + top + Math.floor(i / per) * gap + r; if (jump) { p.x = p.tx; p.y = p.ty; } });
    });
  }
  function draw() {
    const x = c.x; x.clearRect(0, 0, c.w, c.h);
    const ink = css("--ink"), dot = css("--dot"), hot = css("--accent"), soft = css("--ink-2");
    heads.forEach(([k, n, hx, hy]) => { x.font = "600 14px 'Instrument Sans', sans-serif"; x.fillStyle = ink; x.fillText(k, hx, hy); const w = x.measureText(k + " ").width; x.fillStyle = soft; x.font = "400 14px 'Instrument Sans', sans-serif"; x.fillText(n, hx + w + 3, hy); });
    people.forEach((p) => {
      x.beginPath();
      if (p.flag) { x.moveTo(p.x, p.y - r * 1.12); x.lineTo(p.x + r * 1.12, p.y); x.lineTo(p.x, p.y + r * 1.12); x.lineTo(p.x - r * 1.12, p.y); x.closePath(); x.fillStyle = hot; }
      else { x.arc(p.x, p.y, r * 0.86, 0, 7); x.fillStyle = dot; }
      x.fill();
      if (p === hover) { x.lineWidth = 2; x.strokeStyle = ink; x.beginPath(); x.arc(p.x, p.y, r + 3, 0, 7); x.stroke(); }
    });
  }
  function set(v) { view = v; btns.forEach((b) => b.setAttribute("aria-pressed", b.dataset.view === v)); out.textContent = VIEWS[v].say; layout(reduced); if (reduced) draw(); }
  btns.forEach((b) => b.addEventListener("click", () => set(b.dataset.view)));
  const look = (e) => {
    const b = canvas.getBoundingClientRect(), mx = e.clientX - b.left, my = e.clientY - b.top;
    let best = 16; hover = null;
    people.forEach((p) => { const d = Math.hypot(p.x - mx, p.y - my); if (d < best) { best = d; hover = p; } });
    tip.hidden = !hover;
    if (hover) {
      tip.textContent = `Person ${hover.id}, ${SITES[hover.site]}, ${STAGES[hover.stage].toLowerCase()}${hover.flag ? ", missed a visit" : ""}`;
      tip.style.left = `${Math.min(c.w - tip.offsetWidth - 4, Math.max(4, hover.x - tip.offsetWidth / 2))}px`; tip.style.top = `${hover.y > 60 ? hover.y - 46 : hover.y + 18}px`;
    }
    if (reduced) draw();
  };
  canvas.addEventListener("pointermove", look); canvas.addEventListener("pointerdown", look);
  canvas.addEventListener("pointerleave", () => { hover = null; tip.hidden = true; if (reduced) draw(); });
  layout(true); set("all");
  return {
    resize() { c = fit(canvas); layout(true); if (reduced) draw(); },
    frame(t, dt) {
      const h = Math.min(dt, 1 / 40);
      people.forEach((p) => { const k = 60 + (p.id % 9) * 9; p.vx += ((p.tx - p.x) * k - p.vx * 13) * h; p.vy += ((p.ty - p.y) * k - p.vy * 13) * h; p.x += p.vx * h; p.y += p.vy * h; });
      draw();
    },
  };
}
