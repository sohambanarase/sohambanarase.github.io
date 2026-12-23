/* Edge refraction for small panes (nav). Chromium can run an SVG displacement
   map as a backdrop filter; other browsers keep the plain frosted blur. */

export function initLiquid(els) {
  const chromium = !!(navigator.userAgentData?.brands?.some((b) => b.brand === "Chromium"));
  if (!chromium) return;
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("width", 0); svg.setAttribute("height", 0); svg.setAttribute("aria-hidden", "true");
  svg.style.position = "absolute";
  document.body.append(svg);
  els.forEach((el, i) => {
    const id = `lens-${i}`, f = document.createElementNS(NS, "filter");
    for (const [k, v] of Object.entries({ id, x: 0, y: 0, filterUnits: "userSpaceOnUse", primitiveUnits: "userSpaceOnUse", "color-interpolation-filters": "sRGB" })) f.setAttribute(k, v);
    svg.append(f);
    const build = () => {
      const w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight); if (!w || !h) return;
      const R = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 20, h / 2), rim = Math.min(18, h * 0.38);
      const c = document.createElement("canvas"); c.width = w; c.height = h;
      const x = c.getContext("2d"), im = x.createImageData(w, h);
      for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
        const cx = px + 0.5 - w / 2, cy = py + 0.5 - h / 2, qx = Math.abs(cx) - (w / 2 - R), qy = Math.abs(cy) - (h / 2 - R);
        const ox = Math.max(qx, 0), oy = Math.max(qy, 0), l = Math.hypot(ox, oy), d = l + Math.min(Math.max(qx, qy), 0) - R;
        let nx, ny; if (qx > 0 && qy > 0) { nx = ox / l; ny = oy / l; } else if (qx > qy) { nx = 1; ny = 0; } else { nx = 0; ny = 1; }
        const k = Math.max(0, Math.min(1, 1 + d / rim)), b = k * k * (d > 0 ? 0 : 1), o = (py * w + px) * 4;
        im.data[o] = 128 - Math.sign(cx) * nx * b * 127; im.data[o + 1] = 128 - Math.sign(cy) * ny * b * 127; im.data[o + 2] = 128; im.data[o + 3] = 255;
      }
      x.putImageData(im, 0, 0);
      f.setAttribute("width", w); f.setAttribute("height", h);
      f.innerHTML = `<feGaussianBlur in="SourceGraphic" stdDeviation="3" result="s"/><feImage href="${c.toDataURL()}" x="0" y="0" width="${w}" height="${h}" result="m"/><feDisplacementMap in="s" in2="m" scale="46" xChannelSelector="R" yChannelSelector="G"/>`;
      el.style.setProperty("--lens", `url(#${id})`);
    };
    new ResizeObserver(build).observe(el);
  });
}
