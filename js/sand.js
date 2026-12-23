/* The sand. One cloud of grains, four arrangements:
   poured from above -> dunes -> furnace vortex -> a sentence you can read. */

const VERT = `#version 300 es
in vec4 r; in vec2 word;
uniform vec2 uV; uniform float uT, uP, uPx, uHot, uNarrow;
uniform vec3 uMouse; uniform vec3 uSand, uInk;
out vec4 vC;
const float TAU = 6.2831853;
float step2(float k){ return smoothstep(0.,1.,clamp((uP-k)*1.55 - r.z*.55, 0., 1.)); }
vec3 ember(float t){
  vec3 c = mix(vec3(.80,.08,.14), vec3(1.,.42,.08), smoothstep(0.,.5,t));
  return mix(c, vec3(1.,.82,.42), smoothstep(.5,1.,t));
}
void main(){
  float W = uV.x, H = uV.y;
  vec2 pour = vec2((r.x-.5)*W*.05*(1.+r.y), -H*(.52+r.y*1.1));
  float x = fract(r.x + uT*.006*(.4+r.z)) - .5;
  float ly = floor(r.z*8.)/8.;
  float ridge = sin(x*7.+ly*11.)*.06 + sin(x*15.-ly*9.+uT*.05)*.016;
  vec2 dune = vec2(x*W*1.12, H*(mix(-.04,.42,ly) + ridge + r.w*r.w*r.w*.17));
  dune.y += sin(uT*2.+r.x*90.)*1.2;

  float rad = min(W,H)*(.07+.36*sqrt(r.y));
  float ang = r.x*TAU + uT*(1.5-r.y*1.05) + r.y*5.;
  vec2 mid = mix(vec2(W*.16,-H*.04), vec2(0.,-H*.17), uNarrow);
  vec2 hot = mid + vec2(cos(ang)*rad*1.15, sin(ang)*rad*.62 + (r.w-.5)*rad*.34);
  hot = mix(hot, hot + vec2(0.,-1.)*fract(r.w+uT*.25)*H*.12, step(.9,r.z));

  float a = step2(0.), b = step2(1.), c = step2(2.);
  // grains take a curved way between arrangements, not a straight one
  vec2 p = mix(pour, dune, a);
  p = mix(p, hot, b) + vec2(sin(r.x*40.),cos(r.w*40.))*b*(1.-b)*W*.12;
  p = mix(p, word, c) + vec2(cos(r.w*30.),sin(r.x*30.))*c*(1.-c)*H*.22;
  p += vec2(sin(uT*1.4+r.x*60.),cos(uT*1.2+r.w*60.))*.7*c;

  vec2 dm = p-uMouse.xy; float l = length(dm)+.001;
  p += dm/l*exp(-l*l/9000.)*62.*uMouse.z;

  gl_Position = vec4(p.x/(W*.5), -p.y/(H*.5), 0., 1.);
  float heat = b*(1.-c);
  gl_PointSize = uPx*(1.6+r.y*1.5 + heat*.7 + c*.35);
  vec3 col = uSand*(1.22-r.w*.75+.2*r.y);
  col = mix(col, ember(1.-r.y*.9), heat);
  col = mix(col, mix(uInk, ember(r.w), step(.93,r.z)), c);
  float al = mix(.85, mix(.75,1.,uHot), heat);
  vC = vec4(col, al);
}`;
const FRAG = `#version 300 es
precision mediump float; in vec4 vC; out vec4 o;
void main(){ vec2 q=gl_PointCoord-.5; float a = vC.a*smoothstep(.5,.34,length(q)); o = vec4(vC.rgb*a,a); }`;

export class Sand {
  constructor(canvas, { reduced }) {
    this.canvas = canvas; this.reduced = reduced;
    const gl = (this.gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false }));
    if (!gl) throw new Error("no webgl2");
    this.narrow = innerWidth < 760;
    this.n = this.narrow ? 15000 : 46000;
    this.p = 0; this.hot = 0; this.mouse = [0, 0, 0]; this.sand = [0.7, 0.6, 0.4]; this.ink = [0, 0, 0];
    const mk = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
    const pr = (this.prog = gl.createProgram());
    gl.attachShader(pr, mk(gl.VERTEX_SHADER, VERT)); gl.attachShader(pr, mk(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr); gl.useProgram(pr);
    const attr = (name, data, size) => {
      const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      const l = gl.getAttribLocation(pr, name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 0, 0); return b;
    };
    const rnd = new Float32Array(this.n * 4).map(Math.random);
    attr("r", rnd, 4);
    this.words = new Float32Array(this.n * 2);
    this.wordBuf = attr("word", this.words, 2);
    this.u = Object.fromEntries(["uV", "uT", "uP", "uPx", "uHot", "uNarrow", "uMouse", "uSand", "uInk"].map((k) => [k, gl.getUniformLocation(pr, k)]));
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); this.dead = true; });
    this.resize();
  }
  resize() {
    const r = this.canvas.getBoundingClientRect();
    if (!r.width) return;
    this.w = r.width; this.h = r.height; this.narrow = this.w < 760;
    this.px = Math.min(devicePixelRatio || 1, 2);
    this.canvas.width = this.w * this.px; this.canvas.height = this.h * this.px;
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    this.spell();
  }
  /* sample the filled pixels of the sentence and hand each grain one of them */
  spell() {
    const lines = this.narrow ? ["Oh, I", "get it."] : ["Oh, I get it."];
    const c = document.createElement("canvas"), x = c.getContext("2d", { willReadFrequently: true });
    const F = (s) => `900 ${s}px AnybodyCut, sans-serif`;
    x.font = F(100);
    const widest = Math.max(...lines.map((l) => x.measureText(l).width));
    const size = Math.min((this.w * (this.narrow ? 0.88 : 0.84) * 100) / widest, this.h * (this.narrow ? 0.24 : 0.46));
    const lh = size * 0.86, W = (c.width = Math.ceil((widest * size) / 100) + 8), H = (c.height = Math.ceil(lh * lines.length + size * 0.35));
    x.font = F(size); x.textBaseline = "alphabetic"; x.textAlign = "center";
    lines.forEach((l, i) => x.fillText(l, W / 2, size * 0.86 + i * lh));
    const d = x.getImageData(0, 0, W, H).data, pts = [];
    const st = Math.max(1, Math.floor(size / 170));
    for (let j = 0; j < H; j += st) for (let i = 0; i < W; i += st) if (d[(j * W + i) * 4 + 3] > 128) pts.push(i, j);
    const cy = this.narrow ? -this.h * 0.19 : -this.h * 0.14, m = pts.length / 2;
    for (let i = 0; i < this.n; i++) {
      const k = m ? ((Math.random() * m) | 0) * 2 : 0;
      this.words[i * 2] = pts[k] - W / 2 + (Math.random() - 0.5) * st;
      this.words[i * 2 + 1] = pts[k + 1] - H / 2 + cy + (Math.random() - 0.5) * st;
    }
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.wordBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.words);
  }
  frame(t) {
    if (this.dead || !this.w) return;
    const gl = this.gl, u = this.u;
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(u.uV, this.w, this.h); gl.uniform1f(u.uT, this.reduced ? 3 : t); gl.uniform1f(u.uP, this.p);
    gl.uniform1f(u.uPx, this.px); gl.uniform1f(u.uHot, this.hot); gl.uniform1f(u.uNarrow, this.narrow ? 1 : 0);
    gl.uniform3fv(u.uMouse, this.mouse); gl.uniform3fv(u.uSand, this.sand); gl.uniform3fv(u.uInk, this.ink);
    gl.drawArrays(gl.POINTS, 0, this.n);
  }
}
