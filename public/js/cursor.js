// The pointer is the logo's O: half of it set as a line, half still arriving as sparks.
// Over a control, the ring is set in that control's own letters. Mouse only.
import { onMotionChange, still } from "./motion.js";

const root = document.documentElement;
const BOX = 112;
const SPARKS = "*+=%#@&*+";
const TONES = ["--sodium", "--strontium", "--copper", "--barium"];
const TYPED = 'input:not([type="checkbox"], [type="radio"], [type="file"]), textarea, select, iframe';
const PRESS = 'a, button, label, summary, [role="tab"], [type="checkbox"], [type="file"]';
const PROSE = "p, h1, h2, h3, li, dt, dd, th, td, code, pre";
const RADIUS = { air: 17, press: 29, prose: 9, off: 11 };

let box;
let dot;
let pen;
let on = false;
let frame = 0;
let last = 0;
let kind = "air";
let label = "";
let words = null; // the control being pointed at, whose own text stays clear
let colors = [];
let theme;
const want = { x: 0, y: 0 };
const ring = { x: 0, y: 0, vx: 0, vy: 0, r: 0, kick: 0, turn: 0, mix: 0 };

function build() {
  const holder = Object.assign(document.createElement("div"), { className: "o-pointer" });
  holder.setAttribute("aria-hidden", "true");
  box = document.createElement("canvas");
  dot = document.createElement("i");
  const scale = Math.min(3, Math.max(2, devicePixelRatio));
  box.width = box.height = BOX * scale;
  pen = box.getContext("2d");
  pen.scale(scale, scale);
  pen.textAlign = "center";
  pen.textBaseline = "middle";
  holder.append(box, dot);
  document.body.append(holder);
  // An open dialog covers the whole page, so the pointer is raised above it again.
  if (holder.showPopover) {
    holder.popover = "manual";
    const raise = () => { if (holder.matches(":popover-open")) holder.hidePopover(); holder.showPopover(); };
    raise();
    for (const d of document.querySelectorAll("dialog")) new MutationObserver(() => { if (d.open) raise(); }).observe(d, { attributes: true, attributeFilter: ["open"] });
  }
}

function look(target) {
  if (!target?.closest) return;
  const control = target.closest(PRESS);
  words = control;
  if (target.closest(TYPED)) kind = "typed";
  else if (control) {
    kind = control.disabled ? "off" : "press";
    const text = (control.querySelector(".sr") ?? control).textContent.replace(/\s/g, "");
    label = text.length > 1 ? [...text].slice(0, 16) : [...SPARKS];
  } else kind = target.closest(PROSE) ? "prose" : "air";
}

function draw(time) {
  frame = 0;
  if (!on) return;
  const dt = Math.min(0.05, (time - last) / 1000 || 0.016);
  last = time;
  const pull = 1 - Math.exp(-dt * 20);
  const [px, py] = [ring.x, ring.y];
  ring.x += (want.x - ring.x) * pull;
  ring.y += (want.y - ring.y) * pull;
  ring.vx += ((ring.x - px) / dt - ring.vx) * 0.25;
  ring.vy += ((ring.y - py) / dt - ring.vy) * 0.25;
  ring.r += ((RADIUS[kind] ?? 0) - ring.r) * (1 - Math.exp(-dt * 14));
  ring.mix += ((kind === "press" ? 1 : 0) - ring.mix) * (1 - Math.exp(-dt * 12));
  ring.kick *= Math.exp(-dt * 7);
  const speed = Math.hypot(ring.vx, ring.vy);
  ring.turn += dt * (0.5 + Math.min(5, speed / 260));
  box.style.transform = `translate(${ring.x - BOX / 2}px,${ring.y - BOX / 2}px)`;
  dot.style.transform = `translate(${want.x}px,${want.y}px)`;

  if (theme !== root.dataset.theme) {
    theme = root.dataset.theme;
    const css = getComputedStyle(root);
    colors = TONES.map((tone) => css.getPropertyValue(tone));
  }
  pen.clearRect(0, 0, BOX, BOX);
  let clear = null;
  if (words?.isConnected) {
    const range = document.createRange();
    range.selectNodeContents(words);
    clear = range.getBoundingClientRect();
    if (!clear.width) clear = words.getBoundingClientRect();
  }
  // How visible a point of the ring is: nothing is drawn over the words of a control.
  const open = (x, y) => {
    if (!clear) return 1;
    const away = Math.max(clear.left - x, x - clear.right, clear.top - y, y - clear.bottom);
    return Math.min(1, Math.max(0, (away - 3) / 5));
  };
  if (ring.r > 1) {
    const text = getComputedStyle(root).color;
    const r = Math.min(BOX / 2 - 10, ring.r + ring.kick * 16);
    const stretch = Math.min(0.3, speed / 5200);
    const way = Math.atan2(ring.vy, ring.vx);
    pen.save();
    pen.translate(BOX / 2, BOX / 2);
    pen.rotate(way);
    pen.scale(1 + stretch, 1 - stretch * 0.6);
    pen.rotate(-way);
    // The set half. It opens as a control's letters take its place.
    const gap = ring.mix * Math.PI * 0.5;
    if (gap < 1.5 && kind !== "press") {
      pen.strokeStyle = text;
      pen.globalAlpha = kind === "off" || kind === "prose" ? 0.45 : 1;
      pen.lineWidth = 1.75;
      pen.beginPath();
      pen.arc(0, 0, r, ring.turn + Math.PI / 2 + gap, ring.turn + Math.PI * 1.5 - gap);
      pen.stroke();
    }
    // The arriving half.
    const full = ring.mix > 0.35;
    const chars = full ? label : [...SPARKS];
    const span = full ? Math.PI * 2 : Math.PI;
    const size = full ? 11 : 10;
    pen.font = `600 ${size}px "Source Serif 4", "Noto Serif JP", "Noto Serif SC", "Noto Serif KR", Georgia, serif`;
    if (kind !== "prose") chars.forEach((ch, i) => {
      const a = (full ? ring.turn * 0.35 : ring.turn) - Math.PI / 2 + ((i + 0.5) / chars.length) * span;
      const loose = full ? 0 : Math.min(9, speed / 190) * ((i * 7) % 5) / 4;
      pen.save();
      pen.rotate(a);
      pen.translate(r + loose + ring.kick * ((i * 5) % 7) * 2, 0);
      pen.rotate(Math.PI / 2);
      pen.globalAlpha = (kind === "off" ? 0.45 : full ? 1 : 0.72 + 0.28 * Math.sin(time / 130 + i * 2.1)) * open(ring.x + Math.cos(a) * r, ring.y + Math.sin(a) * r);
      pen.fillStyle = colors[i % colors.length];
      pen.fillText(ch, 0, 0);
      pen.restore();
    });
    pen.restore();
  }
  frame = requestAnimationFrame(draw);
}

function hide() {
  on = false;
  cancelAnimationFrame(frame);
  frame = 0;
  root.classList.remove("o-cursor");
}
function move(e) {
  if (e.pointerType !== "mouse" || still()) { if (on) hide(); return; }
  want.x = e.clientX;
  want.y = e.clientY;
  if (on) return;
  if (!box) build();
  on = true;
  Object.assign(ring, { x: want.x, y: want.y, vx: 0, vy: 0, r: 0 });
  look(e.target);
  root.classList.add("o-cursor");
  last = performance.now();
  frame ||= requestAnimationFrame(draw);
}

if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
  addEventListener("pointermove", move, { passive: true });
  addEventListener("pointerover", (e) => { if (on) { look(e.target); root.classList.toggle("o-typed", kind === "typed"); } }, { passive: true });
  addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse") ring.kick = 1; else if (on) hide(); }, { passive: true });
  root.addEventListener("pointerleave", () => { if (on) hide(); });
  onMotionChange((off) => { if (off && on) hide(); });
}
