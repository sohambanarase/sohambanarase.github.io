/* Elastic headlines. Every row is set flush to both edges by solving for the
   font's width axis, and letters soften and spread under the pointer while the
   rest of the row gives way. Also knows how to repaint itself onto a canvas,
   which is what the glass refracts. */

const STOPS = [50, 75, 100, 125, 150];
let ruler, cache = {}, metrics;

function widths(ch) {
  if (cache[ch]) return cache[ch];
  if (!ruler) {
    ruler = document.createElement("span");
    ruler.style.cssText = "position:absolute;left:0;top:-999px;visibility:hidden;white-space:pre;font:900 200px Anybody;font-kerning:none";
    document.body.append(ruler);
  }
  ruler.textContent = ch.repeat(4);
  return (cache[ch] = STOPS.map((s) => { ruler.style.fontStretch = `${s}%`; return ruler.getBoundingClientRect().width / 800; }));
}
const at = (w, s) => { const k = Math.max(0, Math.min(3.999, (s - 50) / 25)), i = k | 0; return w[i] + (w[i + 1] - w[i]) * (k - i); };
const clamp = (v) => Math.max(50, Math.min(150, v));

export class Melt {
  constructor(el) {
    this.el = el;
    el.querySelectorAll(".part").forEach((p) => {
      const t = p.textContent; p.textContent = "";
      for (const c of t) { const s = document.createElement("span"); s.className = c === " " ? "gap" : "ch"; s.textContent = c === " " ? "" : c; p.append(s); }
    });
    el.querySelectorAll(".line").forEach((l) => [...l.childNodes].forEach((n) => { if (n.nodeType === 3) { if (n.textContent.trim() || !n.previousSibling || !n.nextSibling) n.remove(); else { const g = document.createElement("span"); g.className = "gap"; n.replaceWith(g); } } }));
  }
  layout() {
    const cs = getComputedStyle(this.el);
    this.fs = parseFloat(cs.fontSize); this.lh = parseFloat(cs.lineHeight);
    const box = this.el.getBoundingClientRect();
    this.left = box.left; this.width = box.width;
    const stacked = innerWidth < 760;
    this.el.classList.toggle("stacked", stacked);
    const rows = [...this.el.querySelectorAll(stacked ? ".part" : ".line")];
    this.rows = rows.map((r) => {
      const kids = [...r.querySelectorAll(".ch, .gap")].filter((k) => stacked ? k.parentNode === r : true);
      const chars = kids.map((k) => ({ el: k, gap: k.className === "gap", c: k.textContent, w: k.className === "gap" ? null : widths(k.textContent), amp: 0, s: -1, x: 0, adv: 0 }));
      const gaps = chars.filter((c) => c.gap).length * 0.17;
      let lo = 50, hi = 150;
      for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2, t = chars.reduce((a, c) => a + (c.gap ? 0 : at(c.w, m)), gaps); if (t * this.fs > this.width) hi = m; else lo = m; }
      return { r, chars, base: lo, total: chars.reduce((a, c) => a + (c.gap ? 0 : at(c.w, lo)), 0) };
    });
    this.apply(null, 1);
    this.rows.forEach((r) => { r.top = r.r.getBoundingClientRect().top + scrollY; });
    if (!metrics) {
      const x = document.createElement("canvas").getContext("2d"); x.font = "900 100px AnybodyCut";
      const m = x.measureText("x"); metrics = { a: m.fontBoundingBoxAscent / 100, d: m.fontBoundingBoxDescent / 100 };
    }
  }
  /* ptr: {x, y} in page coordinates or null */
  apply(ptr, dt) {
    const k = 1 - Math.exp(-dt * 8);
    this.rows?.forEach((row) => {
      const cy = (row.top || 0) + this.lh / 2; let live = false;
      for (const c of row.chars) {
        if (c.gap) continue;
        let g = 0;
        if (ptr) { const dx = (this.left + c.x + c.adv / 2 - ptr.x) / (this.fs * 0.42), dy = (cy - ptr.y) / (this.fs * 0.55); g = Math.exp(-(dx * dx + dy * dy)); }
        c.amp += (g - c.amp) * k; if (c.amp > 0.004) live = true; else c.amp = 0;
      }
      if (!live && row.rest && row.fs === this.fs) return;
      // widen the warm letters, then squeeze the row until it is flush again
      const want = row.chars.map((c) => (c.gap ? 0 : clamp(row.base + 62 * c.amp)));
      let lo = -100, hi = 20;
      for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2, t = row.chars.reduce((a, c, j) => a + (c.gap ? 0 : at(c.w, clamp(want[j] + m * (1 - c.amp * 0.8)))), 0); if (t > row.total) hi = m; else lo = m; }
      let x = 0;
      row.chars.forEach((c, j) => {
        if (c.gap) { c.x = x; x += 0.17 * this.fs; return; }
        const s = Math.round(clamp(want[j] + lo * (1 - c.amp * 0.8)) * 2) / 2;
        c.adv = at(c.w, s) * this.fs; c.x = x; x += c.adv;
        if (s !== c.s || row.fs !== this.fs) { c.s = s; c.el.style.fontStretch = `${s}%`; c.el.style.width = `${c.adv.toFixed(2)}px`; }
      });
      row.rest = !live; row.fs = this.fs;
    });
  }
  paint(x, scroll, H, color) {
    if (!this.rows || !metrics) return;
    x.fillStyle = color; x.textBaseline = "alphabetic"; x.font = `900 ${this.fs}px AnybodyCut`; x.fontKerning = "none";
    for (const row of this.rows) {
      const top = row.top - scroll; if (top > H || top + this.lh * 1.3 < 0) continue;
      const y = top + (this.lh - (metrics.a + metrics.d) * this.fs) / 2 + metrics.a * this.fs;
      for (const c of row.chars) {
        if (c.gap) continue;
        x.save(); x.translate(this.left + c.x, y); x.scale(c.adv / (at(c.w, 75) * this.fs), 1); x.fillText(c.c, 0, 0); x.restore();
      }
    }
  }
}
