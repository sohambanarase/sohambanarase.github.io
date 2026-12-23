/* The glass.
   A small ray-marched metaball object that sits over the page and refracts
   whatever headline is behind it. The headline stays real DOM text; a 2D canvas
   copy of it ("the backdrop") is what the shader bends. */

const N = 9;
const SPAN = 3.4;   // how far around itself the glass can see, in object units
const BACK = 1024;  // backdrop resolution, px

const VERT = `#version 300 es
in vec2 a; void main(){ gl_Position = vec4(a,0.,1.); }`;

const FRAG = `#version 300 es
precision highp float;
#define N ${N}
#define SPAN ${SPAN.toFixed(1)}
uniform vec2 uView;      // css px
uniform float uPx;       // device px per css px
uniform vec2 uC;         // object centre, css px, y down
uniform float uS;        // object scale, css px
uniform vec4 uB[N];      // xyz + radius, object units, y up
uniform float uK, uHeat, uHot, uT, uDepth, uClear, uAlpha;
uniform vec2 uLight;
uniform vec3 uRip;       // ripple origin xy, age
uniform vec3 uTint, uBg;
uniform sampler2D uTex;
out vec4 o;

float map(vec3 p){
  float s = 0.;
  for(int i=0;i<N;i++) s += exp(-uK*(length(p-uB[i].xyz)-uB[i].w));
  float d = -log(max(s,1e-9))/uK;
  d += (sin(p.x*5.+uT*.9)*sin(p.y*4.3-uT*.7)*sin(p.z*4.+uT*.5))*(.006+.028*uHeat);
  float r = length(p.xy-uRip.xy);
  d += .022*sin(r*26.-uRip.z*13.)*exp(-r*2.6)*exp(-uRip.z*2.6);
  return d;
}
vec3 nor(vec3 p){
  vec2 e = vec2(.004,-.004);
  return normalize(e.xyy*map(p+e.xyy)+e.yyx*map(p+e.yyx)+e.yxy*map(p+e.yxy)+e.xxx*map(p+e.xxx));
}
float box(vec2 p, vec2 b, float s){ vec2 q=abs(p)-b; return 1.-smoothstep(0.,s,max(q.x,q.y)); }

// a photo-studio environment: two softboxes, a horizon and a floor bounce
vec3 env(vec3 r){
  vec3 sky  = mix(vec3(.74,.90,.95), vec3(.30,.04,.17), uHot);
  vec3 low  = mix(vec3(.05,.24,.30), vec3(.10,.01,.07), uHot);
  vec3 c = mix(low, sky, smoothstep(-.55,.6,r.y));
  vec2 l = r.xy/(abs(r.z)+.55) - uLight*.5;
  float key = box(l-vec2(-.62,.72), vec2(.34,.20), .10);
  float rim = box(l-vec2(.95,-.10), vec2(.07,.55), .10);
  c += key*mix(vec3(1.5,1.55,1.6), vec3(1.9,1.15,.72), uHot);
  c += rim*mix(vec3(.75,1.,1.05), vec3(1.6,.42,.34), uHot);
  c += box(l-vec2(-.2,-1.1), vec2(.6,.08), .2)*mix(vec3(1.,.62,.36), vec3(1.4,.55,.12), uHot)*.7;
  return c;
}
vec3 ember(float t){
  t = clamp(t,0.,1.);
  vec3 c = mix(vec3(.36,.02,.12), vec3(.92,.13,.12), smoothstep(0.,.35,t));
  c = mix(c, vec3(1.,.45,.08), smoothstep(.28,.62,t));
  c = mix(c, vec3(1.,.80,.36), smoothstep(.58,.85,t));
  return mix(c, vec3(1.,.96,.80), smoothstep(.86,1.,t));
}
vec3 back(vec2 q){
  return texture(uTex, clamp(vec2(q.x,-q.y)/SPAN + .5, .001, .999)).rgb;
}

void main(){
  vec2 css = vec2(gl_FragCoord.x, uView.y*uPx-gl_FragCoord.y)/uPx;
  vec2 q = vec2(css.x-uC.x, uC.y-css.y)/uS;
  float pix = 1./(uS*uPx);

  // flat distance drives shadow, caustic and glow outside the object
  float d2 = map(vec3(q,0.));
  vec4 outC = vec4(0.);
  float ds = map(vec3(q+vec2(-.07,.13),0.));
  float sh = exp(-max(ds,0.)*7.)*(1.-uHot)*(1.-uHeat)*.30;
  outC = vec4(vec3(.03,.24,.30)*sh, sh);
  float cst = exp(-pow(abs(map(vec3(q+vec2(-.05,.16),0.))-.03)*22.,2.))*(1.-uHot)*(1.-uHeat);
  outC.rgb += vec3(1.,.93,.80)*cst*.16;
  float gl = exp(-max(d2,0.)*4.2);
  float g = gl*max(uHeat*.9, uHot*.42);
  outC.rgb += mix(vec3(.85,.10,.16), vec3(1.,.42,.10), gl)*g*.62;
  outC.a = min(1., outC.a + g*.20);

  if(d2 < .14){
    vec3 ro = vec3(q, 1.1), rd = vec3(0.,0.,-1.);
    float t = 0., md = 1e3, mt = 0.; bool hit = false;
    for(int i=0;i<34;i++){
      float d = map(ro+rd*t);
      if(d < md){ md = d; mt = t; }
      if(d < .0012){ hit = true; break; }
      t += d*.86; if(t > 2.2) break;
    }
    float cov = hit ? 1. : 1.-smoothstep(0., pix*1.6, md);
    if(cov > 0.){
      vec3 p = ro+rd*(hit?t:mt);
      vec3 n = nor(p);
      float ndv = clamp(-dot(n,rd),0.,1.);
      vec3 rin = refract(rd, n, 1./1.42);
      float ti = .03;
      for(int i=0;i<22;i++){ float d = -map(p+rin*ti); if(d<.0015) break; ti += max(d,.004); }
      vec3 pe = p+rin*ti;
      vec3 ne = -nor(pe);
      vec3 rout = refract(rin, ne, 1.42);
      bool tir = dot(rout,rout) < .01;
      if(tir) rout = reflect(rin, ne);
      vec2 off = rout.xy/max(-rout.z,.35)*uDepth;
      vec2 b = pe.xy + off;
      vec2 ch = (off*.06 + (1.-ndv)*n.xy*.03)*(1.-uClear*.75);
      vec3 tr = vec3(back(b-ch).r, back(b).g, back(b+ch).b);
      tr = mix(tr, env(rout)*.8+uBg*.15, tir ? .75 : .14);

      float thick = clamp(ti,0.,1.6);
      vec3 absorb = exp(-(1.-uTint)*thick*mix(1.25,.22,uClear));
      vec3 cold = tr*absorb;
      float fr = .035+.965*pow(1.-ndv,4.2);
      vec3 rf = env(reflect(rd,n));
      cold = mix(cold, rf, clamp(fr*.82,0.,1.));
      cold += max(rf-1.,0.)*.55;
      // light pooling on the far wall
      cold += pow(clamp(dot(ne,normalize(vec3(.5,-.8,-.3))),0.,1.),5.)*mix(vec3(.55,.8,.8),vec3(.9,.32,.10),uHot)*.32*(1.-uClear*.6);

      float core = thick*.78*pow(ndv,.55);
      float churn = .5+.5*sin(p.x*7.+uT*1.3+sin(p.y*6.-uT)*1.4);
      vec3 mol = ember(uHeat*(.46+core*.80)+(churn-.4)*.16*uHeat);
      mol = mix(mol, tr*mol*1.7, .30*(1.-uHeat));
      mol += max(rf-1.,0.)*.6 + fr*vec3(1.,.36,.16)*.35;
      vec3 col = mix(cold, mol, smoothstep(.02,.72,uHeat));
      col = mix(outC.rgb, col, cov);
      outC = vec4(col, mix(outC.a, 1., cov));
    }
  }
  o = outC*uAlpha;
}`;

const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;

/* Shapes the glass can be cast into. Each returns [x, y, z, r] per ball. */
const CASTS = {
  flow: (i, t) => {
    if (i === 0) return [0.02 * Math.sin(t * 0.6), 0, 0, 0.36];
    const a = (i / (N - 1)) * TAU + t * 0.22 + i;
    const d = 0.42 + 0.13 * Math.sin(t * 0.5 + i * 2.1);
    return [Math.cos(a) * d * 1.25, Math.sin(a) * d * 0.9, 0.1 * Math.sin(t * 0.4 + i), 0.17 + 0.05 * Math.sin(i * 3.7)];
  },
  ring: (i, t) => {
    const a = (i / N) * TAU + t * 0.25;
    return [Math.cos(a) * 0.56, Math.sin(a) * 0.56, 0.12 * Math.sin(a * 2 + t * 0.5), 0.2];
  },
  s: (i, t) => {
    const P = [[0.4, 0.55], [0.12, 0.72], [-0.2, 0.62], [-0.3, 0.32], [0, 0.03], [0.3, -0.28], [0.22, -0.6], [-0.1, -0.7], [-0.4, -0.53]];
    return [P[i][0], P[i][1], 0.03 * Math.sin(t + i), 0.185];
  },
  bars: (i, t) => {
    const col = i < 1 ? 0 : i < 3 ? 1 : i < 5 ? 2 : 3;
    const row = [0, 0, 1, 0, 1, 0, 1, 2, 3][i];
    const x = [-0.6, -0.2, 0.2, 0.6][col];
    const h = [0.3, 0.36, 0.52, 0.42][col];
    return [x, -0.55 + row * h + 0.015 * Math.sin(t + col), 0, 0.185];
  },
  ball: (i) => (i === 0 ? [0, 0, 0, 0.8] : [0, 0, 0, 0.3]),
};
const ORDER = ["flow", "s", "ring", "bars"];

export class Glass {
  constructor(canvas, { reduced }) {
    this.canvas = canvas;
    this.reduced = reduced;
    const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("no webgl2");
    this.gl = gl;
    this.back = document.createElement("canvas");
    this.back.width = this.back.height = BACK;
    this.bctx = this.back.getContext("2d", { alpha: false });
    this.balls = Array.from({ length: N }, () => ({ x: 0, y: 1.6, z: 0, r: 0.01, vx: 0, vy: 0, vz: 0 }));
    this.flat = new Float32Array(N * 4);
    this.pose = { x: innerWidth * 0.7, y: innerHeight * 0.4, s: 200, depth: 0.55, clear: 0, alpha: 0, cast: "flow" };
    this.cur = { ...this.pose };
    this.hot = 0; this.heat = 1; this.hold = 0; this.holding = false;
    this.cast = 0; this.k = 9;
    this.pointer = { x: -9999, y: -9999, on: false };
    this.light = { x: 0, y: 0 };
    this.rip = { x: 0, y: 0, t: 9 };
    this.quality = 1; this.slow = 0; this.fast = 0;
    this.tint = [0.62, 0.92, 0.94]; this.bg = [1, 1, 1];
    this.dirty = true;
    this.init();
    canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); this.dead = true; canvas.hidden = true; });
    this.resize();
  }

  init() {
    const gl = this.gl;
    const sh = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const p = (this.prog = gl.createProgram());
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    gl.useProgram(p);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(p, "a");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    this.u = {};
    for (const n of ["uView", "uPx", "uC", "uS", "uB", "uK", "uHeat", "uHot", "uT", "uDepth", "uClear", "uAlpha", "uLight", "uRip", "uTint", "uBg", "uTex"])
      this.u[n] = gl.getUniformLocation(p, n);
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]])
      gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.uniform1i(this.u.uTex, 0);
    gl.enable(gl.SCISSOR_TEST);
  }

  resize() {
    // innerHeight jumps on phones when the URL bar hides; measure the canvas box instead
    const r = this.canvas.getBoundingClientRect();
    this.w = r.width || innerWidth; this.h = r.height || innerHeight;
    this.px = Math.min(Math.max(devicePixelRatio || 1, 1.5), 1.75) * this.quality;
    this.canvas.width = Math.round(this.w * this.px);
    this.canvas.height = Math.round(this.h * this.px);
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    this.dirty = true;
  }

  /* hold to melt, let go to cast the next shape */
  press() { this.holding = true; }
  release() {
    if (!this.holding) return false;
    this.holding = false;
    if (this.hold > 0.75) { this.cast = (this.cast + 1) % ORDER.length; return true; }
    return false;
  }
  /* skip the springs, e.g. when the glass reappears somewhere else */
  settle(cast) { this.balls.forEach((b, i) => { const [x, y, z, r] = CASTS[cast](i, 0); Object.assign(b, { x, y, z, r, vx: 0, vy: 0, vz: 0 }); }); this.k = 14; }
  ripple(x, y) {
    this.rip = { x: (x - this.cur.x) / this.cur.s, y: (this.cur.y - y) / this.cur.s, t: 0 };
  }
  hits(x, y) {
    return this.cur.alpha > 0.5 && Math.hypot(x - this.cur.x, y - this.cur.y) < this.cur.s * 0.95;
  }

  adapt(dt) {
    if (dt > 0.1) return;               // tab switch, not a slow frame
    if (dt > 1 / 42) this.slow++; else this.slow = Math.max(0, this.slow - 0.5);
    if (this.slow > 24 && this.quality > 0.4) {
      this.quality = Math.max(0.4, this.quality * 0.78); this.slow = 0; this.resize();
    }
  }

  frame(t, dt, drawBack) {
    if (this.dead) return;
    const c = this.cur, p = this.pose, gl = this.gl;
    const snap = this.reduced ? 1 : 1 - Math.exp(-dt * 7);
    c.x = lerp(c.x, p.x, this.lockX ? 1 : snap);
    c.y = this.lockY ? p.y : lerp(c.y, p.y, snap);
    for (const k of ["s", "depth", "clear", "alpha"]) c[k] = lerp(c[k], p[k], snap);
    if (c.alpha < 0.01 && p.alpha === 0) {
      if (!this.blank) { gl.scissor(0, 0, this.canvas.width, this.canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); this.blank = true; }
      return;
    }
    this.adapt(dt);

    this.hold = lerp(this.hold, this.holding ? 1 : 0, 1 - Math.exp(-dt * (this.holding ? 2.4 : 1.7)));
    const base = this.hot * 0.6 * (1 - c.clear);
    this.heat = lerp(this.heat, Math.max(base, this.hold), this.reduced ? 1 : 1 - Math.exp(-dt * 3));

    // balls are little springs chasing the current cast
    const name = p.cast === "flow" ? ORDER[this.cast] : p.cast;
    const mx = (this.pointer.x - c.x) / c.s, my = (c.y - this.pointer.y) / c.s;
    const near = this.pointer.on && !this.reduced ? Math.max(0, 1 - Math.hypot(mx, my) / 2) : 0;
    const stiff = lerp(46, 16, this.hold), damp = lerp(7.5, 4.5, this.hold);
    const h = Math.min(dt, 1 / 30);
    this.balls.forEach((b, i) => {
      let [x, y, z, r] = CASTS[name](i, this.reduced ? 0 : t);
      if (this.hold > 0.02) {               // melting pulls everything back to a swirling gather
        const f = CASTS.flow(i, t * 3);
        x = lerp(x, f[0] * 0.8, this.hold); y = lerp(y, f[1] * 0.8, this.hold); r = lerp(r, f[3], this.hold);
      }
      if (near && p.cast === "flow") {
        const pull = near * (i === N - 1 && name === "flow" ? 0.85 : 0.13);
        x += (mx - x) * pull; y += (my - y) * pull;
      }
      if (this.reduced) { b.x = x; b.y = y; b.z = z; b.r = r; }
      else {
        b.vx += ((x - b.x) * stiff - b.vx * damp) * h;
        b.vy += ((y - b.y) * stiff - b.vy * damp) * h;
        b.vz += ((z - b.z) * stiff - b.vz * damp) * h;
        b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
        b.r = lerp(b.r, r, 1 - Math.exp(-dt * 4));
      }
      this.flat.set([b.x, b.y, b.z, b.r], i * 4);
    });
    this.k = lerp(this.k, name === "ball" ? 14 : name === "flow" ? 9 : 13, 0.06);
    this.rip.t += dt;

    // refresh the copy of the patch of page behind the glass
    const b = this.bctx;
    const z = BACK / (SPAN * c.s);
    b.setTransform(z, 0, 0, z, BACK / 2 - c.x * z, BACK / 2 - c.y * z);
    drawBack(b, this.w, this.h);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, this.back);
    gl.generateMipmap(gl.TEXTURE_2D);

    const W = this.canvas.width, H = this.canvas.height, q = this.px;
    gl.scissor(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    this.blank = false;
    // only shade the area the glass and its glow can reach
    const R = c.s * (this.heat > 0.15 || this.hot > 0.3 ? 2.1 : 1.6);
    const x0 = Math.max(0, (c.x - R) * q), x1 = Math.min(W, (c.x + R) * q);
    const y0 = Math.max(0, H - (c.y + R) * q), y1 = Math.min(H, H - (c.y - R) * q);
    if (x1 <= x0 || y1 <= y0) return;
    gl.scissor(x0 | 0, y0 | 0, Math.ceil(x1 - x0), Math.ceil(y1 - y0));
    const u = this.u;
    gl.uniform2f(u.uView, this.w, this.h); gl.uniform1f(u.uPx, q);
    gl.uniform2f(u.uC, c.x, c.y); gl.uniform1f(u.uS, c.s);
    gl.uniform4fv(u.uB, this.flat);
    gl.uniform1f(u.uK, this.k); gl.uniform1f(u.uHeat, this.heat); gl.uniform1f(u.uHot, this.hot);
    gl.uniform1f(u.uT, this.reduced ? 2 : t); gl.uniform1f(u.uDepth, c.depth); gl.uniform1f(u.uClear, c.clear);
    gl.uniform1f(u.uAlpha, c.alpha);
    gl.uniform2f(u.uLight, this.light.x, this.light.y);
    gl.uniform3f(u.uRip, this.rip.x, this.rip.y, this.rip.t);
    gl.uniform3fv(u.uTint, this.tint); gl.uniform3fv(u.uBg, this.bg);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
