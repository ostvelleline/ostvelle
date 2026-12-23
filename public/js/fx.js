// Falling Type: one instanced WebGL2 draw call in which every spark is a letter
// taken from text on the page. The same letters open the page as a firework, land
// as its layout, and then stay on as pictures that give way to the pointer.
import { cellSize, cellsOf } from "./scenes.js";

const VERT = `#version 300 es
layout(location=0) in vec2 corner;
layout(location=1) in vec4 place;
layout(location=2) in vec4 cell;
layout(location=3) in vec4 tint;
uniform vec2 view;
out vec2 uv; out vec4 ink;
void main(){
  float c=cos(place.w), s=sin(place.w);
  vec2 p=place.xy+mat2(c,s,-s,c)*(corner*place.z);
  gl_Position=vec4(p.x/view.x*2.-1.,1.-p.y/view.y*2.,0.,1.);
  uv=cell.xy+(corner+.5)*cell.zw; ink=tint;
}`;
const FRAG = `#version 300 es
precision mediump float;
in vec2 uv; in vec4 ink; uniform sampler2D atlas; out vec4 color;
void main(){ float a=texture(atlas,uv).a*ink.a; color=vec4(ink.rgb*a,a); }`;

const FLOATS = 12;
const LIMIT = 16000;
const COLS = 32;
const ROWS = 24;
const FONTS = ["--serif", "--ui", "--mono"];
const CHARS = [...Array.from({ length: 94 }, (_, i) => String.fromCharCode(33 + i)), "’", "“", "”", "…", "·", "‘"];
const FIXED = CHARS.length * FONTS.length;
// What a letter turns into while it travels from one text to the next.
const NOISE = [..."@#%&$*+=/\\<>|{}[]~?!:;"];

// The opening, in seconds. Letters are released in reading order between FALL and
// FALL + ORDER, so the layout is set from the top down.
const LIFT = 0.1;
const BURST = 0.72;
const FALL = 1.5;
const ORDER = 0.5;
const END = 3;
const K = 1.9;

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
export const narrow = () => innerWidth < 700;
export const inkSize = (text) => (/[\u1100-\u11ff\u3000-\u9fff\uac00-\ud7af]/.test(text) ? 1.08 : 1.5);

const rgb = (css) => {
  const hex = css.trim().match(/^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i);
  if (hex) return hex.slice(1).map((v) => parseInt(v, 16) / 255);
  const m = css.match(/[\d.]+/g)?.map(Number) ?? [238, 241, 246];
  return css.startsWith("color(") ? m.slice(0, 3) : m.slice(0, 3).map((v) => v / 255);
};
const WHITE = [1, 0.97, 0.9];
const [SODIUM, COPPER, BARIUM, STRONTIUM] = ["#FFC54D", "#5CC8FF", "#7FE08A", "#FF7A6E"].map(rgb);

// Position of every letter inside an element, relative to the viewport.
function lettersIn(el, skip = ".sr") {
  const out = [];
  const range = document.createRange();
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const parent = node.parentElement;
    if (!node.data.trim() || parent.closest(skip)) continue;
    const near = parent.getBoundingClientRect();
    if (near.bottom < 0 || near.top > innerHeight) continue;
    const own = getComputedStyle(parent);
    const color = rgb(own.color);
    const face = own.fontFamily.includes("Serif 4") ? 0 : own.fontFamily.includes("Mono") ? 2 : 1;
    const clip = parent.closest(".sq, .scroll, .side, .btn, dialog")?.getBoundingClientRect();
    for (let i = 0; i < node.length; i++) {
      if (/\s/.test(node.data[i])) continue;
      const ch = String.fromCodePoint(node.data.codePointAt(i));
      range.setStart(node, i);
      i += ch.length - 1;
      range.setEnd(node, i + 1);
      const r = range.getClientRects()[0];
      if (!r?.width) continue;
      const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
      if (clip && (x < clip.left || x > clip.right || y < clip.top || y > clip.bottom)) continue;
      out.push({ ch, face, color, x, y, size: parseFloat(own.fontSize), alpha: parseFloat(own.opacity) });
    }
  }
  return out;
}

export function collectTargets(budget) {
  const out = [];
  // Borders are transparent during the opening, so their colour comes from the theme.
  const edge = rgb(getComputedStyle(document.documentElement).getPropertyValue("--control"));
  for (const el of document.querySelectorAll("[data-fx]")) {
    // Main buttons have dark text, which cannot be seen until their fill returns.
    const main = el.closest(".btn.main");
    for (const t of lettersIn(el)) if (t.y > 0 && t.y < innerHeight) out.push(main ? { ...t, color: SODIUM } : t);
  }
  const words = out.map((t) => t.ch);
  if (!words.length) return out;
  const add = (x, y, color) => out.push({ ch: words[out.length % words.length], face: 0, color, x, y, size: 10 });
  for (const el of document.querySelectorAll("[data-fx-line]")) {
    const r = el.getBoundingClientRect();
    if (r.top < innerHeight) for (let x = r.left + 6; x < r.right; x += 12) add(x, r.bottom, edge);
  }
  // Button outlines are assembled from letters too.
  for (const el of document.querySelectorAll(".btn:has([data-fx])")) {
    const r = el.getBoundingClientRect();
    if (!r.width || r.top > innerHeight) continue;
    const color = el.matches(".main") ? SODIUM : edge;
    for (let x = r.left + 6; x < r.right; x += 12) { add(x, r.top, color); add(x, r.bottom, color); }
    for (let y = r.top + 11; y < r.bottom - 6; y += 11) { add(r.left, y, color); add(r.right, y, color); }
  }
  if (out.length <= budget) return out;
  const step = out.length / budget;
  return Array.from({ length: budget }, (_, i) => out[Math.floor(i * step)]);
}

export class TypeSky {
  constructor(canvas, onLost = () => {}) {
    this.canvas = canvas;
    this.gl = canvas.getContext("webgl2", { alpha: true, antialias: false, powerPreference: "low-power" });
    this.ok = Boolean(this.gl);
    this.mode = "idle";
    this.dust = [];
    this.plates = new Map();
    this.drops = [];
    this.sparks = [];
    this.rings = [];
    this.flows = [];
    this.hold = 0;
    this.wake = 0;
    if (canvas.showPopover) canvas.popover = "manual";
    this.trails = narrow() ? 3 : 4;
    this.pointer = { x: -1e4, y: -1e4, at: -1e9 };
    this.gust = 0;
    this.frames = [];
    this.tick = this.tick.bind(this);
    if (!this.ok) return;
    canvas.addEventListener("webglcontextlost", () => {
      this.ok = false;
      this.finish();
      this.stop();
      this.settle();
      onLost();
    });
    this.resize();
    addEventListener("resize", () => {
      if (!this.ok) return;
      this.finish();
      this.settle();
      this.resize();
      for (const p of this.dust) { p.hx = rand(0, this.w); p.hy = rand(0, this.h); }
      for (const [el, plate] of this.plates) if (el.clientWidth !== plate.w || el.clientHeight !== plate.h) this.plate(el, plate.name, plate.text, false);
    });
    document.addEventListener("visibilitychange", () => (document.hidden ? this.stop() : this.run()));
    const move = (e) => {
      const p = this.pointer;
      if (this.shed && e.pointerType === "mouse" && this.mode === "live" && p.x > -1e3) {
        this.travel = (this.travel ?? 0) + Math.hypot(e.clientX - p.x, e.clientY - p.y);
        if (this.travel > 34 && this.sparks.length < 60) {
          this.travel = 0;
          this.spark(pick(this.letters), e.clientX, e.clientY, rand(-30, 30), rand(-60, 0), 0, 0.5);
        }
      }
      this.pointer = { x: e.clientX, y: e.clientY, at: performance.now() };
    };
    addEventListener("pointermove", move, { passive: true });
    addEventListener("pointerdown", (e) => { move(e); this.ripple(e.clientX, e.clientY, 240); }, { passive: true });
    const away = () => { this.pointer = { x: -1e4, y: -1e4, at: -1e9 }; };
    addEventListener("pointerup", (e) => { if (e.pointerType !== "mouse") away(); }, { passive: true });
    addEventListener("pointercancel", away, { passive: true });
    addEventListener("blur", away);
    document.documentElement.addEventListener("pointerleave", away);
    let last = scrollY;
    addEventListener("scroll", () => {
      this.gust = clamp(this.gust + (scrollY - last) * 0.5, -140, 140);
      this.trail(scrollY - last);
      last = scrollY;
      this.blockersAt = 0;
    }, { passive: true });
  }

  // ---- Letters on the GPU ----------------------------------------------------

  // Call once the fonts are ready.
  prepare() {
    if (!this.ok || this.program) return;
    const { gl } = this;
    const CELL = narrow() ? 80 : 112;
    const GLYPH = CELL * 0.6875;
    this.scale = CELL / GLYPH;
    const sheet = document.createElement("canvas");
    const total = FIXED;
    const fixedRows = Math.ceil(total / COLS);
    sheet.width = COLS * CELL;
    sheet.height = fixedRows * CELL;
    const c = sheet.getContext("2d", { willReadFrequently: true });
    c.fillStyle = "#fff";
    c.textAlign = "center";
    this.index = new Map();
    this.uv = new Float32Array(COLS * ROWS * 2);
    this.cellW = 1 / COLS;
    this.cellH = 1 / ROWS;
    const css = getComputedStyle(document.documentElement);
    FONTS.forEach((font, face) => {
      c.font = `500 ${GLYPH}px ${css.getPropertyValue(font)}`;
      CHARS.forEach((ch, n) => {
        const i = face * CHARS.length + n;
        const x = (i % COLS) * CELL;
        const y = Math.floor(i / COLS) * CELL;
        const m = c.measureText(ch);
        c.fillText(ch, x + CELL / 2, y + CELL / 2 + (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2);
        this.index.set(face + ch, i);
        this.uv[i * 2] = (i % COLS) / COLS;
        this.uv[i * 2 + 1] = Math.floor(i / COLS) / ROWS;
      });
    });
    const px = c.getImageData(0, 0, sheet.width, sheet.height).data;
    this.ink = new Float32Array(total);
    for (let i = 0; i < total; i++) {
      const [x, y] = [(i % COLS) * CELL, Math.floor(i / COLS) * CELL];
      for (let j = 0; j < CELL; j += 4) for (let k = 0; k < CELL; k += 4) this.ink[i] += px[((y + j) * sheet.width + x + k) * 4 + 3];
    }
    this.byInk = Array.from({ length: total }, (_, i) => i).sort((a, b) => this.ink[a] - this.ink[b]);
    // Added letters count as the densest, so their trails are made of plain ones.
    this.rank = new Uint16Array(COLS * ROWS).fill(total - 1);
    this.byInk.forEach((g, i) => { this.rank[g] = i; });
    this.noise = NOISE.map((ch) => this.index.get(`0${ch}`));
    // Chinese and Korean have far too many letters to draw ahead of time. They are
    // added here the first time each one is needed, replacing the oldest when full.
    const extra = document.createElement("canvas");
    extra.width = sheet.width;
    extra.height = (ROWS - fixedRows) * CELL;
    this.extra = { CELL, GLYPH, fixedRows, c: extra.getContext("2d", { willReadFrequently: true }), next: 0, size: (ROWS - fixedRows) * COLS, owner: [], from: ROWS, to: -1 };
    Object.assign(this.extra.c, { fillStyle: "#fff", textAlign: "center" });

    const program = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { this.ok = false; return; }
    this.program = program;
    gl.useProgram(program);
    this.view = gl.getUniformLocation(program, "view");
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    this.data = new Float32Array(LIMIT * FLOATS);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(i + 1);
      gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, FLOATS * 4, i * 16);
      gl.vertexAttribDivisor(i + 1, 1);
    }
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, sheet.width, ROWS * CELL, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, sheet);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  glyph(ch, face = 0) {
    const known = this.index.get(face + ch);
    if (known !== undefined) return known;
    const { CELL, GLYPH, fixedRows, c, size, owner } = this.extra;
    const n = this.extra.next++ % size;
    if (owner[n]) this.index.delete(owner[n]);
    owner[n] = face + ch;
    const i = fixedRows * COLS + n;
    const [x, y] = [(n % COLS) * CELL, Math.floor(n / COLS) * CELL];
    c.font = `500 ${GLYPH}px ${getComputedStyle(document.documentElement).getPropertyValue(FONTS[face])}`;
    c.save();
    c.beginPath();
    c.rect(x, y, CELL, CELL);
    c.clip();
    c.clearRect(x, y, CELL, CELL);
    const m = c.measureText(ch);
    c.fillText(ch, x + CELL / 2, y + CELL / 2 + (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2);
    c.restore();
    this.index.set(face + ch, i);
    this.uv[i * 2] = (i % COLS) / COLS;
    this.uv[i * 2 + 1] = Math.floor(i / COLS) / ROWS;
    this.extra.from = Math.min(this.extra.from, Math.floor(n / COLS));
    this.extra.to = Math.max(this.extra.to, Math.floor(n / COLS));
    return i;
  }
  // Sends the rows that gained letters to the GPU, once per frame at most.
  upload() {
    const { from, to, CELL, fixedRows, c } = this.extra;
    if (to < from) return;
    const { gl } = this;
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, (fixedRows + from) * CELL, gl.RGBA, gl.UNSIGNED_BYTE, c.getImageData(0, from * CELL, c.canvas.width, (to - from + 1) * CELL));
    gl.generateMipmap(gl.TEXTURE_2D);
    this.extra.from = ROWS;
    this.extra.to = -1;
  }
  // A few steps lighter in ink, used for trails.
  lighter(g, by) { return this.byInk[Math.floor(this.rank[g] * (1 - by * 0.2))]; }
  put(g, x, y, size, turn, color, alpha) {
    if (alpha <= 0.004 || this.count >= LIMIT) return;
    const d = this.data;
    let i = this.count++ * FLOATS;
    d[i++] = x; d[i++] = y; d[i++] = size * this.scale; d[i++] = turn;
    d[i++] = this.uv[g * 2]; d[i++] = this.uv[g * 2 + 1]; d[i++] = this.cellW; d[i++] = this.cellH;
    d[i++] = color[0]; d[i++] = color[1]; d[i++] = color[2]; d[i] = Math.min(1, alpha);
  }

  resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    this.w = innerWidth;
    this.h = innerHeight;
    this.canvas.width = this.w * dpr;
    this.canvas.height = this.h * dpr;
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  }

  // Theme colours, eased so the letters change together with the page.
  readColors(time, dt) {
    if (!this.goal || time - this.colorsAt > 150) {
      const css = getComputedStyle(document.documentElement);
      this.goal = [css.color, ...["--sodium", "--copper", "--barium", "--strontium", "--muted"].map((n) => css.getPropertyValue(n))].map(rgb);
      this.colors ??= this.goal.map((c) => [...c]);
      this.colorsAt = time;
    }
    const k = Math.min(1, dt * 7);
    this.colors.forEach((c, i) => { for (let j = 0; j < 3; j++) c[j] += (this.goal[i][j] - c[j]) * k; });
  }

  // ---- What can be on screen --------------------------------------------------

  makeDust(letters, n) {
    this.letters = letters;
    return Array.from({ length: n }, () => ({
      dust: true, g: this.glyph(pick(letters)), x: rand(0, this.w), y: rand(0, this.h), size: rand(13, 26), turn: rand(-0.5, 0.5), alpha: rand(0.12, 0.28),
    })).map((p) => ({ ...p, hx: p.x, hy: p.y, vx: 0, vy: 0, shown: 0, phase: rand(0, 6.28) }));
  }
  // New letters for the ones already drifting.
  relabel(letters) {
    this.letters = letters;
    if (this.ok && this.program) for (const p of this.dust) p.g = this.glyph(pick(letters));
  }
  drift(letters, n) {
    if (!this.ok) return;
    this.dust = this.makeDust(letters, n);
    if (this.mode === "idle") this.mode = "live";
    this.run();
  }

  // Sets a drawing in letters over `el`, or turns the drawing already there into another one.
  plate(el, name, text, kick = true) {
    if (!this.ok || !el.clientWidth) return;
    const [w, h] = [el.clientWidth, el.clientHeight];
    const cell = cellSize(w);
    const own = [...text.replace(/\s/g, "")].map((ch) => this.glyph(ch));
    // Chinese and Korean letters fill their whole square, so they are set smaller.
    const size = cell * inkSize(text);
    const goals = cellsOf(name, w, h, cell).map((c, i) => ({
      hx: c.x, hy: c.y, tone: c.tone, life: c.life, v: c.v,
      g: own[i % own.length], alpha: w < 320 ? 0.7 + 0.3 * c.v : 0.5 + 0.5 * c.v, size,
    }));
    const old = this.plates.get(el)?.parts ?? [];
    const fresh = !old.length;
    // Neighbours stay roughly together, so the change reads as one shape becoming another.
    const by = (p) => p.hx + p.hy * 0.35 + rand(-w, w) * 0.12;
    const sorted = old.map((p) => [by(p), p]).sort((a, b) => a[0] - b[0]).map(([, p]) => p);
    const order = goals.map((p) => [by(p), p]).sort((a, b) => a[0] - b[0]).map(([, p]) => p);
    const parts = order.map((goal, i) => {
      const from = sorted[Math.floor((i * sorted.length) / order.length)];
      const spare = sorted.length < order.length && i && from === sorted[Math.floor(((i - 1) * sorted.length) / order.length)];
      const p = {
        ...goal, seed: Math.random(), next: goal.g, turn: 0, wait: kick ? (goal.hx / w) * 0.28 + rand(0, 0.12) : 0,
        x: goal.hx, y: goal.hy, vx: 0, vy: 0, shown: 0,
      };
      if (from) {
        Object.assign(p, { x: from.x, y: from.y, vx: from.vx, vy: from.vy, shown: spare ? 0 : from.shown, g: from.g });
        if (kick) {
          const a = Math.atan2(p.y - h / 2, p.x - w / 2) + rand(-0.5, 0.5);
          const f = rand(120, 420);
          p.vx += Math.cos(a) * f;
          p.vy += Math.sin(a) * f - 160;
        }
      } else if (kick) {
        Object.assign(p, { x: goal.hx + rand(-60, 60), y: goal.hy - rand(80, 320), vy: rand(100, 300) });
      }
      return p;
    });
    // Letters the new drawing does not need drop out of it.
    if (kick && sorted.length > order.length) {
      const r = el.getBoundingClientRect();
      const step = Math.ceil(sorted.length / Math.min(60, sorted.length - order.length));
      for (let i = 0; i < sorted.length; i += step) { const p = sorted[i]; this.sparks.push({ g: p.g, x: r.left + p.x, y: r.top + p.y, vx: rand(-90, 90), vy: rand(-160, 20), size: p.size, tone: p.tone, life: 1, fade: 0.9, turn: 0 }); }
    }
    this.plates.set(el, { name, text, w, h, parts, born: performance.now(), fresh });
    if (this.mode === "idle") this.mode = "live";
    this.run();
  }
  removePlate(el) { this.plates.delete(el); }

  // The letters of a heading fall into place.
  assemble(el, done) {
    if (!this.ok || this.mode !== "live") return done();
    const box = el.getBoundingClientRect();
    const letters = lettersIn(el);
    if (!letters.length || this.drops.reduce((n, d) => n + d.parts.length, letters.length) > 2400) return done();
    const gap = Math.min(0.022, 0.4 / letters.length);
    this.drops.push({
      el, done, at: null, length: letters.length * gap + 0.75,
      parts: letters.map((t, i) => ({
        g: this.glyph(t.ch, t.face), x: t.x - box.left, y: t.y - box.top, size: t.size, color: t.color,
        dx: rand(-150, 150), dy: -rand(140, 420), turn: rand(-1.4, 1.4), delay: i * gap, salt: i % 3 ? null : SODIUM, seed: i * 7,
      })),
    });
  }

  // ---- One text becoming another ------------------------------------------------------

  // Letters on screen inside `roots`. Colours are kept as theme tones where they
  // match one, so letters in flight follow a theme change like everything else.
  read(roots, skip) {
    const css = getComputedStyle(document.documentElement);
    const tones = [css.color, ...["--sodium", "--copper", "--barium", "--strontium", "--muted"].map((n) => css.getPropertyValue(n))].map(rgb);
    const bar = document.querySelector(".bottom")?.getBoundingClientRect();
    const out = [];
    for (const root of roots) {
      // The phone menu covers what scrolls beneath it.
      const floor = bar?.height && !root.matches(".bottom, dialog") && !root.closest(".bottom, dialog") ? bar.top : this.h;
      for (const t of lettersIn(root, skip)) {
        if (t.y < 0 || t.y > floor || t.x < 0 || t.x > this.w || !t.alpha) continue;
        const tone = tones.findIndex((c) => c.every((v, i) => Math.abs(v - t.color[i]) < 0.01));
        out.push({ ...t, tone, g: this.glyph(t.ch, t.face) });
      }
    }
    const most = narrow() ? 1500 : 2800;
    return out.length <= most ? out : Array.from({ length: most }, (_, i) => out[Math.floor((i * out.length) / most)]);
  }

  // Letters of the old text break into plain ASCII and land as the new text. The page
  // itself changes at once inside `change`; only its ink is hidden until they arrive.
  morph(roots, change, { time = 0.8, origin, from } = {}) {
    const mine = (el) => roots.some((r) => r.contains(el) || el.contains(r));
    const now = performance.now();
    const before = this.read(roots, ".sr, .hush, .waiting");
    if (from?.isConnected) before.push(...this.read([from], ".sr"));
    // Anything still in the air carries on from where it is.
    for (const f of this.flows.filter((it) => it.roots.some(mine))) {
      if (!f.landed) before.push(...f.parts.map((p) => this.place(f, p, f.at === null ? 0 : (now - f.at) / 1000)));
      this.settle(f);
    }
    for (const d of this.drops) if (mine(d.el)) { d.over = true; d.done(); }
    this.drops = this.drops.filter((d) => !d.over);
    change();
    const after = this.read(roots, ".sr, .waiting");
    if (!after.length) return;
    const order = (a, b) => Math.round(a.y / 22) - Math.round(b.y / 22) || a.x - b.x;
    before.sort(order);
    after.sort(order);
    const far = origin && Math.max(...after.map((p) => Math.hypot(p.x - origin[0], p.y - origin[1])), 1);
    const [top, tall] = [after[0].y, Math.max(120, after.at(-1).y - after[0].y)];
    const wild = narrow() ? 0.6 : 1;
    const parts = after.map((to, i) => {
      const a = before[Math.floor((i * before.length) / after.length)] ?? { ...to, x: to.x + rand(-140, 140) * wild, y: to.y - rand(40, 240) * wild, alpha: 0 };
      const push = rand(18, 74) * wild;
      const out = origin ? Math.atan2(to.y - origin[1], to.x - origin[0]) + rand(-0.6, 0.6) : rand(0, 6.28);
      const wait = origin ? Math.hypot(to.x - origin[0], to.y - origin[1]) / far : (to.y - top) / tall;
      return { a, to, ox: Math.cos(out) * push, oy: Math.sin(out) * push - rand(0, 26), delay: (wait * 0.32 + rand(0, 0.08)) * time, span: 0.6 * time, spin: rand(-1.1, 1.1), seed: Math.floor(rand(0, 997)), salt: i % 3 ? 0 : 1 + (i % 2) };
    });
    // Letters the new text has no place for fall off the page.
    const spare = before.length - after.length;
    if (spare > 0) {
      const step = Math.ceil(before.length / Math.min(70, spare));
      for (let i = 0; i < before.length; i += step) this.spark(pick(NOISE), before[i].x, before[i].y, rand(-90, 90), rand(-150, 10), i % 2, 0.8);
    }
    for (const r of roots) r.classList.add("hush");
    const flow = { roots, parts, at: null, length: time, y: scrollY, landed: false };
    this.flows.push(flow);
    flow.guard = setTimeout(() => this.settle(flow), time * 1000 + 1500);
    this.raise();
    this.run();
  }
  place(f, { a, to, ox, oy, delay, span, spin }, t) {
    const s = clamp((t - delay) / span, 0, 1);
    const e = s < 0.5 ? 4 * s ** 3 : 1 - (2 - 2 * s) ** 3 / 2;
    const arc = Math.sin(Math.PI * s);
    return { ...to, s, arc, x: mix(a.x, to.x, e) + ox * arc, y: mix(a.y, to.y, e) + oy * arc, size: mix(a.size, to.size, e), alpha: mix(a.alpha, to.alpha, e), turn: spin * arc, e };
  }
  drawFlows(time) {
    const color = [0, 0, 0];
    const ink = (p) => (p.tone >= 0 ? this.colors[p.tone] : p.color);
    for (const f of this.flows) {
      f.at ??= time;
      const t = (time - f.at) / 1000;
      // Scrolling moves the page away from the letters' goals, so they let go early.
      if (!f.landed && Math.abs(scrollY - f.y) > 4) f.length = Math.min(f.length, t);
      if (t >= f.length && !f.landed) this.land(f);
      const fade = 1 - clamp((t - f.length) / 0.16, 0, 1);
      if (!fade) { f.over = true; continue; }
      for (const p of f.parts) {
        const at = this.place(f, p, t);
        const [c0, c1] = [ink(p.a), ink(p.to)];
        const salt = p.salt ? at.arc * 0.85 : 0;
        for (let j = 0; j < 3; j++) color[j] = mix(mix(c0[j], c1[j], at.e), this.colors[p.salt][j], salt);
        const g = at.s < 0.08 ? p.a.g : at.s > 0.84 ? p.to.g : this.noise[(p.seed + Math.floor(t * 20)) % this.noise.length];
        this.put(g, at.x, at.y, at.size, at.turn, color, at.alpha * fade);
      }
    }
    this.flows = this.flows.filter((f) => !f.over);
    if (this.raised && !this.flows.length && time > this.hold) this.lower();
  }
  land(f) {
    f.landed = true;
    clearTimeout(f.guard);
    for (const r of f.roots) if (!this.flows.some((o) => o !== f && !o.landed && o.roots.includes(r))) r.classList.remove("hush");
  }
  // Drops one flow, or everything, and shows the page as it is.
  settle(only) {
    for (const f of only ? [only] : this.flows) if (!f.landed) this.land(f);
    this.flows = only ? this.flows.filter((f) => f !== only) : [];
    if (only) return;
    for (const d of this.drops) d.done();
    this.drops = [];
    this.lower();
  }
  // The letters of something that is closing scatter.
  scatter(el) {
    if (!this.ok || this.mode !== "live") return;
    for (const f of this.flows.filter((it) => it.roots.includes(el))) this.settle(f);
    const all = this.read([el], ".sr");
    const step = Math.max(1, Math.ceil(all.length / 130));
    for (let i = 0; i < all.length; i += step) this.spark(i % 2 ? pick(NOISE) : all[i].ch, all[i].x, all[i].y, rand(-130, 130), rand(-230, -20), i % 3, 0.8);
    this.hold = performance.now() + 900;
    this.raise();
  }
  // Open dialogs sit above every z-index. A popover opened later sits above them.
  raise() {
    if (!this.canvas.showPopover) return;
    if (this.canvas.matches(":popover-open")) this.canvas.hidePopover();
    this.canvas.showPopover();
    this.raised = true;
  }
  lower() {
    if (this.raised && this.canvas.matches(":popover-open")) this.canvas.hidePopover();
    this.raised = false;
  }
  // Scrolling shakes a few letters off the text that is entering or leaving.
  trail(by) {
    if (this.mode !== "live" || !this.blockers?.length) return;
    this.wake += Math.abs(by);
    if (this.wake < 64 || this.sparks.length > 70) return;
    this.wake = 0;
    const seen = this.blockers.filter((r) => r.height < 260 && r.width > 30 && r.top > 0 && r.top < this.h);
    for (let i = 0; i < 3 && seen.length; i++) {
      const r = pick(seen);
      this.spark(pick(NOISE), rand(r.left, r.right), by > 0 ? r.bottom : r.top, rand(-24, 24), by > 0 ? rand(20, 90) : rand(-190, -90), i, 0.62);
    }
  }

  spark(ch, x, y, vx, vy, tone, alpha = 0.9) {
    this.sparks.push({ g: this.glyph(ch), x, y, vx, vy, tone, size: rand(12, 19), life: alpha, fade: 1.1, turn: rand(-0.6, 0.6) });
  }
  // A few letters of a control's own label jump off it.
  spray(el, n = 7) {
    if (!this.ok || this.mode !== "live") return;
    const text = (el.textContent ?? "").replace(/\s/g, "");
    const r = el.getBoundingClientRect();
    if (!text || !r.width) return;
    for (let i = 0; i < n; i++) this.spark(pick(text), r.left + (r.width * (i + 0.5)) / n, r.top + 4, rand(-50, 50), rand(-190, -90), i % 2 ? 1 : 0, 0.85);
  }
  ripple(x, y, force) {
    if (!this.ok || this.mode !== "live") return;
    if (this.rings.length > 3) this.rings.shift();
    this.rings.push({ x, y, r: 0, force });
  }

  // ---- Opening ------------------------------------------------------------------

  // `lines` are real captions: each ray of the firework spells one of them.
  open(targets, letters, lines, plate, n, done) {
    if (!this.ok || !targets.length) return done();
    this.plate(plate.el, plate.name, plate.text, false);
    const r = plate.el.getBoundingClientRect();
    const drawn = [...(this.plates.get(plate.el)?.parts ?? [])];
    this.dust = this.makeDust(letters, n);
    const R = clamp(0.62 * Math.min(this.w, this.h), 230, 700);
    this.g = 0.68 * R;
    this.origin = { x: this.w * 0.5, y: this.h * 0.36 };
    const text = targets.map((t) => ({ ...t, g: this.glyph(t.ch, t.face), turn: 0, alpha: 1, land: t.y / this.h }));
    const art = drawn.map((p) => ({ part: p, g: p.g, x: r.left + p.hx, y: r.top + p.hy, size: p.size, tone: p.tone, alpha: p.alpha, turn: 0, land: 0.25 + 0.75 * (1 - p.hy / Math.max(1, r.height)) }));
    const rest = this.dust.map((p) => ({ part: p, g: p.g, x: p.hx, y: p.hy, size: p.size, tone: 0, alpha: p.alpha, turn: p.turn, land: Math.random() }));
    const all = [...text, ...art, ...rest].map((p) => [Math.random(), p]).sort((a, b) => a[0] - b[0]).map(([, p]) => p);
    let i = 0;
    const golden = Math.PI * (3 - Math.sqrt(5));
    const rays = Math.ceil(all.length / 13);
    const tight = narrow() ? 0.72 : 1;
    for (let ray = 0; i < all.length; ray++) {
      // Even directions on a sphere, seen from the front: the shell is round, not flat.
      const z = 0.95 * (1 - (2 * ((ray % rays) + 0.5)) / rays);
      const flat = Math.sqrt(1 - z * z);
      const a = ray * golden;
      const [dx, dy] = [Math.cos(a) * flat, Math.sin(a) * flat];
      const core = ray % 4 === 0;
      const back = dx < 0;
      const reach = (core ? 0.5 : 1) * rand(0.93, 1.05);
      // A ray that points at the viewer looks shorter, so it carries fewer letters.
      const full = lines[ray % lines.length];
      const line = [...full.slice(0, Math.ceil(full.length * clamp(flat * reach * tight * 1.1, 0.12, 1)))];
      const hue = core ? pick([COPPER, STRONTIUM]) : SODIUM;
      for (let j = 0; j < line.length && i < all.length; j++) {
        if (line[j] === " ") continue;
        const p = all[i++];
        const s = (back ? line.length - j : j + 1) / line.length;
        const v = K * R * reach * (0.3 + 0.7 * s);
        Object.assign(p, {
          vx: dx * v, vy: dy * v, ray: this.glyph(line[j]), lean: Math.atan2(dy, dx) + (back ? Math.PI : 0), tip: s,
          salt: hue, big: mix(11, 21, (z + 1) / 2) * (core ? 0.8 : 1) * (narrow() ? 0.8 : 1), seed: Math.random(),
          start: FALL + ORDER * p.land + rand(0, 0.12),
        });
        p.until = Math.min(END, p.start + rand(0.72, 0.9));
      }
    }
    this.flying = all;
    this.done = done;
    this.mode = "opening";
    this.startAt = null;
    this.t = 0;
    this.run();
  }

  // Ends the opening at once. Safe to call at any time.
  finish() {
    if (this.mode !== "opening") return;
    this.mode = "live";
    // Letters carry on from wherever they are, so skipping never cuts.
    for (const p of this.flying) {
      if (!p.part) continue;
      const [x, y] = this.at(p, Math.max(this.t, BURST));
      const box = p.part.dust ? { left: 0, top: 0 } : (p.box ??= this.boxOf(p.part));
      Object.assign(p.part, { x: x - box.left, y: y - box.top, shown: 1, wait: 0 });
    }
    this.flying = [];
    const { done } = this;
    this.done = null;
    done?.();
  }
  boxOf(part) {
    for (const [el, plate] of this.plates) if (plate.parts.includes(part)) return el.getBoundingClientRect();
    return { left: 0, top: 0 };
  }

  flight(p, t) {
    const e = Math.exp(-K * t);
    const a = (1 - e) / K;
    return [this.origin.x + p.vx * a, this.origin.y + p.vy * a + this.g * (t / K - a / K), p.vx * e, p.vy * e + this.g * a];
  }
  // Closed form in t, so trails are just earlier samples of the same path.
  at(p, t) {
    if (t <= p.start) return this.flight(p, t - BURST);
    const [x0, y0, vx, vy] = this.flight(p, p.start - BURST);
    const span = p.until - p.start;
    const s = clamp((t - p.start) / span, 0, 1);
    const [h0, m0, h1] = [2 * s ** 3 - 3 * s ** 2 + 1, (s ** 3 - 2 * s ** 2 + s) * span, 3 * s ** 2 - 2 * s ** 3];
    return [h0 * x0 + m0 * vx + h1 * p.x, h0 * y0 + m0 * vy + h1 * p.y];
  }

  drawOpening(t) {
    if (t < BURST) {
      // The rocket, with letters shaken loose behind it.
      for (let i = 0; i < 22; i++) {
        const s = (t - i * 0.016 - LIFT) / (BURST - LIFT);
        if (s < 0) break;
        const y = mix(this.h + 30, this.origin.y, 1 - (1 - s) ** 2.4);
        const loose = i * 0.9;
        this.put(this.flying[i % this.flying.length].ray, this.origin.x + Math.sin(i * 12.9 + t * 9) * loose, y + i * i * 0.12, 30 - i * 0.9, Math.sin(i * 7) * i * 0.05, i < 3 ? WHITE : SODIUM, (1 - i / 22) * (1 - s * 0.35));
      }
      return;
    }
    const age = t - BURST;
    const hot = 1 - smooth(clamp(age / 0.5, 0, 1));
    const fade = 1 - clamp((t - END) / 0.22, 0, 1);
    const color = [0, 0, 0];
    for (const p of this.flying) {
      const land = smooth(clamp((t - p.start) / (p.until - p.start), 0, 1));
      const goal = p.color ?? this.colors[p.tone];
      const white = Math.max(hot, p.tip > 0.9 ? 0.55 * (1 - land) : 0);
      for (let j = 0; j < 3; j++) color[j] = mix(mix(p.salt[j], WHITE[j], white), goal[j], land);
      const size = mix(p.big * (0.6 + 0.4 * clamp(age / 0.3, 0, 1)), p.size, land);
      const turn = mix(p.lean, p.turn, land);
      // The ray's caption letter becomes the letter its place on the page needs.
      const g = land < 0.3 ? p.ray : land > 0.62 ? p.g : this.byInk[(p.g + Math.floor(t * 30)) % this.byInk.length];
      const glint = land > 0 ? 1 : 0.72 + 0.28 * Math.sin(t * 22 + p.seed * 40);
      const alpha = mix((0.62 + 0.38 * p.tip) * glint, p.alpha, land) * (p.part ? 1 : fade);
      for (let i = land < 0.9 ? this.trails : 0; i > 0; i--) {
        const back = t - i * 0.032;
        if (back <= BURST) continue;
        const [x, y] = this.at(p, back);
        this.put(this.lighter(g, i), x, y, size * (1 - i * 0.06), turn, color, alpha * (0.32 - i * 0.065) * (1 - land));
      }
      const [x, y] = this.at(p, t);
      this.put(g, x, y, size, turn, color, alpha);
    }
  }

  // ---- After the opening ----------------------------------------------------------

  readBlockers(time) {
    if (this.blockersAt && time - this.blockersAt < 400) return;
    this.blockersAt = time;
    this.blockers = [...document.querySelectorAll("p,h1,h2,h3,a,button,li,canvas.art,canvas.plate,table,label,input,dd,.panel,.squares,.slip,.chip,.caption,.muted")]
      .map((el) => el.getBoundingClientRect())
      .filter((r) => r.width && r.bottom > -20 && r.top < this.h + 20 && r.height < this.h * 1.2);
  }

  drawDust(dt, time) {
    this.readBlockers(time);
    const damp = 2 * Math.sqrt(60);
    for (const p of this.dust) {
      const bx = p.hx + Math.sin(time * 0.0004 + p.phase) * 14;
      const by = p.hy + Math.cos(time * 0.00033 + p.phase) * 11 - this.gust * (0.3 + p.alpha * 2);
      const dx = bx - this.pointer.x;
      const dy = by - this.pointer.y;
      const d = Math.hypot(dx, dy) || 1;
      const push = d < 180 ? 1 - d / 180 : 0;
      p.vx += (60 * (bx + (dx / d) * push * 60 - p.x) - damp * p.vx) * dt;
      p.vy += (60 * (by + (dy / d) * push * 60 - p.y) - damp * p.vy) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const hidden = this.blockers.some((r) => p.x > r.left - 14 && p.x < r.right + 14 && p.y > r.top - 14 && p.y < r.bottom + 14);
      p.shown += ((hidden ? 0 : 1) - p.shown) * Math.min(1, dt * 6);
      this.put(p.g, p.x, p.y, p.size * (1 + push * 0.35), p.turn + push * 0.6 * Math.sign(dx), this.colors[push > 0.25 ? 1 : 0], p.alpha * p.shown * (1 + push * 1.8));
    }
  }

  drawPlates(dt, time) {
    const boxes = [...this.plates].map(([el, plate]) => [plate, el.getBoundingClientRect()]);
    const s = time / 1000;
    for (const [plate, r] of boxes) {
      if (r.bottom < -60 || r.top > this.h + 60 || !r.width) continue;
      const { w, h, parts } = plate;
      let [mx, my, force] = [this.pointer.x - r.left, this.pointer.y - r.top, 1];
      // With no pointer nearby, a slow draught wanders over the drawing instead.
      if (time - this.pointer.at > 2600 || mx < -140 || my < -140 || mx > w + 140 || my > h + 140) {
        [mx, my, force] = [w * (0.5 + 0.42 * Math.sin(s * 0.55)), h * (0.5 + 0.4 * Math.sin(s * 0.83 + 1)), 0.22];
      }
      const reach = clamp(w * 0.24, 54, 128);
      const age = (time - plate.born) / 1000;
      const stiff = age < 1.3 ? 44 : 78;
      const damp = 2 * Math.sqrt(stiff) * 0.86;
      const pull = this.gust * 0.16;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        const on = age > p.wait;
        let hx = p.hx;
        let hy = p.hy - pull * (0.4 + p.seed);
        let glow = 1;
        if (p.life === 2) { hx += Math.sin(s * 1.3 + p.hy * 0.012) * w * 0.012; hy += Math.cos(s * 1.05 + p.hx * 0.01) * w * 0.01; }
        else if (p.life === 1) glow = 0.35 + 0.65 * (1 - ((s * 1.5 - (p.hy / h) * 2.4 + Math.sin(p.hx * 0.37) * 3 + 60) % 1));
        else if (p.life === 3) glow = 0.62 + 0.38 * Math.sin(s * 2.1 + p.seed * 20);
        else if (p.life === 4) glow = 0.62 + 0.38 * Math.sin(Math.hypot(p.hx - w / 2, p.hy - h / 2) * (9 / w) - s * 3.2);
        else hy += Math.sin(s * 1.2 + p.hx * 0.02) * 1.1;
        const dx = p.x - mx;
        const dy = p.y - my;
        const d = Math.hypot(dx, dy) || 1;
        const near = d < reach ? (1 - d / reach) * force : 0;
        let ax = near * 7200 * (dx / d);
        let ay = near * 7200 * (dy / d);
        for (const ring of this.rings) {
          const [qx, qy] = [r.left + p.x - ring.x, r.top + p.y - ring.y];
          const q = Math.hypot(qx, qy) || 1;
          if (Math.abs(q - ring.r) < 46) { ax += (qx / q) * ring.force * 24; ay += (qy / q) * ring.force * 24; }
        }
        if (on) { ax += stiff * (hx - p.x); ay += stiff * (hy - p.y); } else ay += 260;
        p.vx += (ax - damp * p.vx) * dt;
        p.vy += (ay - damp * p.vy) * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.shown += (1 - p.shown) * Math.min(1, dt * (on ? 5 : 1));
        // A letter slips to another one now and then, and always comes back to its caption.
        if (p.g !== p.next) { if (on && Math.random() < dt * 5) p.g = p.next; } else if (Math.random() < dt * 0.1) p.g = parts[Math.floor(Math.random() * parts.length)].next;
        const speed = Math.min(1, Math.hypot(p.vx, p.vy) / 420);
        this.put(p.g, r.left + p.x, r.top + p.y, p.size * (1 + near * 0.5), clamp(p.vx * 0.0028, -0.8, 0.8), this.colors[near > 0.3 && force === 1 ? 1 : p.tone], p.alpha * p.shown * mix(glow, 1, Math.max(speed, near)));
      }
    }
  }

  drawDrops(time) {
    for (const drop of this.drops) {
      drop.at ??= time;
      const t = (time - drop.at) / 1000;
      const r = drop.el.getBoundingClientRect();
      for (const p of drop.parts) {
        const s = clamp((t - p.delay) / 0.75, 0, 1);
        if (!s) continue;
        for (let i = s < 0.85 ? 2 : 0; i >= 0; i--) {
          const q = (1 - clamp(s - i * 0.05, 0, 1)) ** 3;
          const color = p.salt && s < 0.6 && document.documentElement.dataset.theme === "night" ? p.salt : p.color;
          const g = s < 0.72 ? this.noise[(p.seed + Math.floor(t * 20)) % this.noise.length] : p.g;
          this.put(i ? this.lighter(g, i) : g, r.left + p.x + p.dx * q, r.top + p.y + p.dy * q, p.size, p.turn * q, color, Math.min(1, s * 4) * (i ? 0.2 / i : 1));
        }
      }
      if (t >= drop.length) { drop.over = true; drop.done(); }
    }
    this.drops = this.drops.filter((d) => !d.over || time - d.at < d.length * 1000 + 40);
  }

  drawSparks(dt) {
    for (const p of this.sparks) {
      p.vy += 560 * dt;
      p.vx *= 1 - 1.2 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.turn += p.vx * 0.02 * dt;
      p.life -= dt * p.fade;
      this.put(p.g, p.x, p.y, p.size, p.turn, this.colors[p.tone], Math.min(0.95, p.life * 1.4));
    }
    this.sparks = this.sparks.filter((p) => p.life > 0 && p.y < this.h + 40);
  }

  // ---- Loop --------------------------------------------------------------------------

  run() {
    if (!this.ok || !this.program || this.raf || document.hidden || this.mode === "idle") return;
    this.last = null;
    this.raf = requestAnimationFrame(this.tick);
  }
  stop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }
  clear() {
    this.finish();
    this.stop();
    this.mode = "idle";
    this.dust = [];
    this.sparks = [];
    this.rings = [];
    this.plates.clear();
    this.settle();
    if (this.ok) { this.gl.clearColor(0, 0, 0, 0); this.gl.clear(this.gl.COLOR_BUFFER_BIT); }
  }

  // Slow devices lose trails first, then background letters, then half of each drawing.
  measure(dt) {
    this.frames.push(dt);
    if (this.frames.length < 30) return;
    const mean = this.frames.reduce((a, b) => a + b, 0) / 30;
    this.frames = [];
    if (mean <= 0.022) return;
    if (this.trails) this.trails = Math.max(0, this.trails - 2);
    else if (this.mode === "live" && this.dust.length > 24) this.dust.length = Math.floor(this.dust.length * 0.6);
    else if (this.mode === "live" && mean > 0.03) for (const plate of this.plates.values()) if (plate.parts.length > 500) plate.parts = plate.parts.filter((_, i) => i % 2);
  }

  tick(time) {
    this.raf = requestAnimationFrame(this.tick);
    const dt = this.last ? Math.min((time - this.last) / 1000, 0.033) : 0.016;
    if (this.last) this.measure((time - this.last) / 1000);
    this.last = time;
    this.readColors(time, dt);
    this.count = 0;
    if (this.mode === "opening") {
      this.startAt ??= time;
      this.t = (time - this.startAt) / 1000;
      if (this.t >= END) document.documentElement.classList.remove("opening");
      if (this.t >= END + 0.22) this.finish();
      else this.drawOpening(this.t);
    }
    if (this.mode === "live") {
      this.gust *= Math.exp(-3 * dt);
      for (const ring of this.rings) ring.r += 760 * dt;
      this.rings = this.rings.filter((ring) => ring.r < 900);
      this.drawDust(dt, time);
      this.drawPlates(dt, time);
      this.drawDrops(time);
      this.drawSparks(dt);
      this.drawFlows(time);
    }
    const { gl } = this;
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(this.view, this.w, this.h);
    this.upload();
    if (!this.count) return;
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, this.count * FLOATS);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.count);
  }
}
