import { $, api, h, money, short, watchSlots, when } from "./common.js";
import { collectTargets, inkSize, narrow } from "./fx.js";
import { onLang, t, words } from "./i18n.js";
import { morph, onMotionChange, still } from "./motion.js";
import { PICTURES } from "./scenes.js";
import { assembleOnView, createStage } from "./stage.js";

const root = document.documentElement;
const clamp = (v) => Math.min(1, Math.max(0, v));
const smooth = (t) => t * t * (3 - 2 * t);
const pageLetters = () => [...document.querySelectorAll(".line, h1, h2")].map((el) => (el.querySelector(".sr") ?? el).textContent).join("").replace(/\s/g, "");
const letters = pageLetters();

// Splits a sentence into letters that can move one by one. Screen readers get it whole.
function split(el, value) {
  const show = h("span", { "aria-hidden": "true" });
  for (const word of words(value)) show.append(word === " " ? " " : h("span", { className: "word" }, [...word].map((ch) => h("span", { className: "ch" }, ch))));
  el.replaceChildren(h("span", { className: "sr" }, value), show);
}

// ---- Opening ---------------------------------------------------------------

// The headline's letters lean away from the pointer.
const HEADLINE = "Give the picture its line.";
const headline = $("h1");
split(headline, t(HEADLINE));

const remember = () => { try { sessionStorage.setItem("ov-opened", "1"); } catch { /* private mode */ } };
const skipEvents = ["pointerdown", "keydown", "wheel", "touchstart", "scroll"];
const show = $("#show");
const LINES = [...PICTURES.map((p) => t(p.line)), ...[...document.querySelectorAll(".line")].map((el) => el.textContent)];

const stage = await createStage({
  letters, dust: narrow() ? 60 : 170, shed: true,
  before(it) {
    it.expect(show, PICTURES[0].name, t(PICTURES[0].line));
    if (!root.classList.contains("opening") || !it.live()) { root.classList.remove("opening"); return false; }
    const { sky } = it;
    root.classList.add("lifted");
    const skip = () => sky.finish();
    const reveal = () => {
      root.classList.remove("opening");
      skipEvents.forEach((e) => removeEventListener(e, skip));
      remember();
    };
    skipEvents.forEach((e) => addEventListener(e, skip, { passive: true }));
    sky.open(collectTargets(narrow() ? 520 : 1000), letters, LINES, { el: show, name: PICTURES[0].name, text: t(PICTURES[0].line) }, narrow() ? 60 : 170, reveal);
    return true;
  },
});
stage.show($("#sunrise"), "sun", t("Sunday’s page is open."));
const MOVING = "#lines, #home-grid, #slip, #fall, .hero";
assembleOnView(stage, $("main"), MOVING);
assembleOnView(stage, $(".foot"), MOVING);

// ---- The example picture -----------------------------------------------------

let shown = 0;
let timer;
function showPicture() {
  const { name, line, alt } = PICTURES[shown];
  stage.show(show, name, t(line));
  show.setAttribute("aria-label", t(alt));
  $("#show-line").textContent = t(line);
}
function nextPicture() {
  shown = (shown + 1) % PICTURES.length;
  stage.sky.finish();
  morph([$("#show-line")], showPicture, { time: 0.9 });
  later();
}
// Changes by itself only while it is being looked at and motion is on.
function later() {
  clearTimeout(timer);
  if (still()) return;
  timer = setTimeout(() => {
    const r = show.getBoundingClientRect();
    if (document.hidden || root.classList.contains("opening") || r.bottom < 80 || document.activeElement === $("#show-next")) later();
    else nextPicture();
  }, 8000);
}
$("#show-next").addEventListener("click", nextPicture);
onMotionChange(later);
later();

let heads = [...headline.querySelectorAll(".ch")];
let centres = [];
const measureHead = () => { centres = heads.map((el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2 + scrollY]; }); };
let leaning = false;
addEventListener("pointermove", (e) => {
  if (e.pointerType !== "mouse" || leaning || still() || scrollY > innerHeight || root.classList.contains("opening")) return;
  leaning = true;
  requestAnimationFrame(() => {
    leaning = false;
    heads.forEach((el, i) => {
      if (!centres[i]) return;
      const [dx, dy] = [centres[i][0] - e.clientX, centres[i][1] - scrollY - e.clientY];
      const d = Math.hypot(dx, dy) || 1;
      const f = Math.max(0, 1 - d / 170) ** 2;
      el.style.transform = f ? `translate(${(dx / d) * f * 20}px,${(dy / d) * f * 20}px) rotate(${(dx / d) * f * 11}deg)` : "";
    });
  });
}, { passive: true });
onMotionChange(() => heads.forEach((el) => { el.style.transform = ""; }));

// ---- The picture -----------------------------------------------------------

const art = $("#portrait");
const paper = art.getContext("2d");
const LINE = () => t("Somebody had to row us home.").replace(/\s/g, "");
const serif = () => getComputedStyle(root).getPropertyValue("--serif");
let picture;

// Original scene drawn here, so there is no photo to license.
function paintScene(w, hgt) {
  const c = Object.assign(document.createElement("canvas"), { width: w, height: hgt });
  const g = c.getContext("2d", { willReadFrequently: true });
  const shore = hgt * 0.56;
  const sky1 = g.createLinearGradient(0, 0, 0, shore);
  sky1.addColorStop(0, "#1a2340");
  sky1.addColorStop(1, "#5a6690");
  g.fillStyle = sky1;
  g.fillRect(0, 0, w, shore);
  const lake = g.createLinearGradient(0, shore, 0, hgt);
  lake.addColorStop(0, "#44507a");
  lake.addColorStop(1, "#141b30");
  g.fillStyle = lake;
  g.fillRect(0, shore, w, hgt);
  const burst = (cy, flip, alpha) => {
    g.globalAlpha = alpha;
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * Math.PI * 2;
      const r = w * (0.24 + 0.06 * Math.sin(i * 2.7));
      g.strokeStyle = i % 3 ? "#ffc54d" : "#ff9a7e";
      g.lineWidth = w * 0.012;
      g.beginPath();
      g.moveTo(w * 0.55 + Math.cos(a) * r * 0.2, cy + Math.sin(a) * r * 0.2 * flip);
      g.quadraticCurveTo(w * 0.55 + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r * 0.7 * flip, w * 0.55 + Math.cos(a) * r, cy + (Math.sin(a) * r + r * 0.18) * flip);
      g.stroke();
    }
    g.globalAlpha = 1;
  };
  burst(hgt * 0.27, 1, 1);
  burst(hgt * 0.8, -0.6, 0.3);
  g.fillStyle = "#0c1122";
  g.beginPath();
  g.moveTo(0, shore);
  for (let x = 0; x <= w; x += w / 40) g.lineTo(x, shore - hgt * (0.03 + 0.025 * Math.sin(x / w * 9) + 0.012 * Math.sin(x / w * 23)));
  g.lineTo(w, shore);
  g.fill();
  const [bx, by] = [w * 0.42, hgt * 0.76];
  g.beginPath();
  g.moveTo(bx - w * 0.24, by - hgt * 0.03);
  g.quadraticCurveTo(bx, by + hgt * 0.075, bx + w * 0.24, by - hgt * 0.03);
  g.quadraticCurveTo(bx, by + hgt * 0.005, bx - w * 0.24, by - hgt * 0.03);
  g.fill();
  for (const dx of [-0.07, 0.08]) {
    g.beginPath();
    g.ellipse(bx + w * dx, by - hgt * 0.03, w * 0.042, hgt * 0.05, 0, 0, 7);
    g.ellipse(bx + w * dx, by - hgt * 0.098, w * 0.026, w * 0.028, 0, 0, 7);
    g.fill();
  }
  g.strokeStyle = "#0c1122";
  g.lineWidth = w * 0.01;
  g.beginPath();
  g.moveTo(bx - w * 0.05, by - hgt * 0.03);
  g.lineTo(bx - w * 0.31, by + hgt * 0.06);
  g.stroke();
  return g;
}

const SIZES = [28, 25, 22, 20, 18, 16, 14, 12, 11, 10, 9, 8, 7];
let drawn = -1;
let ramp;
function drawPicture(p) {
  const step = Math.min(SIZES.length - 1, Math.floor(p * SIZES.length));
  if (step === drawn) return;
  drawn = step;
  const cell = SIZES[step] * 2; // the canvas is stored at 2x
  const cols = Math.ceil(art.width / cell);
  const rows = Math.ceil(art.height / cell);
  picture ??= paintScene(420, 504);
  if (!ramp) {
    // Order this caption's own letters by how much ink they hold.
    const pad = Object.assign(document.createElement("canvas"), { width: 48, height: 48 }).getContext("2d", { willReadFrequently: true });
    pad.font = `600 36px ${serif()}`;
    ramp = [...new Set(LINE())].map((ch) => {
      pad.clearRect(0, 0, 48, 48);
      pad.fillText(ch, 6, 36);
      return [ch, pad.getImageData(0, 0, 48, 48).data.reduce((n, v, i) => (i % 4 === 3 ? n + v : n), 0)];
    }).sort((a, b) => a[1] - b[1]).map(([ch]) => ch);
  }
  const src = picture.getImageData(0, 0, 420, 504).data;
  paper.fillStyle = "#0e1220";
  paper.fillRect(0, 0, art.width, art.height);
  paper.font = `600 ${cell * Math.min(1.25, inkSize(LINE()))}px ${serif()}`;
  paper.textAlign = "center";
  paper.textBaseline = "middle";
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const sx = Math.min(419, Math.floor((x + 0.5) * cell / 2));
      const sy = Math.min(503, Math.floor((y + 0.5) * cell / 2));
      const i = (sy * 420 + sx) * 4;
      const light = (0.3 * src[i] + 0.59 * src[i + 1] + 0.11 * src[i + 2]) / 255;
      if (light < 0.08) continue;
      const ch = ramp[Math.min(ramp.length - 1, Math.floor(light * 1.3 * ramp.length))];
      const boost = 1.35;
      paper.fillStyle = `rgb(${src[i] * boost},${src[i + 1] * boost},${src[i + 2] * boost})`;
      paper.fillText(ch, (x + 0.5) * cell, (y + 0.5) * cell);
    }
  }
}

// ---- The pick --------------------------------------------------------------

const CAPTIONS = ["We came for the quiet.", "The lake applauded first.", "Somebody had to row us home."];
const lineEls = [...document.querySelectorAll("#lines .line")];
let winners = [];
let losers = [];
let moves = [];
function writeLines() {
  lineEls.forEach((el, i) => split(el, t(CAPTIONS[i])));
  winners = [...lineEls[2].querySelectorAll(".ch")];
  losers = lineEls.slice(0, 2).flatMap((el) => [...el.querySelectorAll(".ch")]);
  moves = [];
}
writeLines();
function plotMoves() {
  winners.forEach((el) => { el.style.transform = ""; });
  const free = new Set(losers);
  moves = winners.map((el, i) => {
    const same = [...free].find((l) => l.textContent.toLowerCase() === el.textContent.toLowerCase());
    // The winner can be longer than the two lines it takes its letters from.
    const from = same ?? [...free][0] ?? losers[i % losers.length];
    free.delete(from);
    const [a, b] = [from.getBoundingClientRect(), el.getBoundingClientRect()];
    return { el, from, x: a.left - b.left, y: a.top - b.top, delay: (i / winners.length) * 0.45 };
  });
}
function drawPick(p) {
  for (const m of moves) {
    const t = smooth(clamp((p * 1.05 - m.delay) / 0.5));
    m.el.style.transform = t === 1 ? "" : `translate(${m.x * (1 - t)}px,${m.y * (1 - t) - Math.sin(t * Math.PI) * 40}px) rotate(${Math.sin(t * Math.PI) * 18}deg)`;
    m.el.style.opacity = t > 0 ? "1" : "0";
    m.from.style.opacity = t > 0 ? "0.14" : "1";
  }
  const rest = losers.filter((l) => !moves.some((m) => m.from === l));
  for (const l of rest) l.style.opacity = String(1 - 0.72 * p);
}

// ---- Footer letters and morning ---------------------------------------------

const fall = $("#fall");
const fallen = [...fall.querySelectorAll(".piece")];
const fallBox = fall.querySelector("svg").viewBox.baseVal;
function drawFall(p) {
  // Moves are set in screen pixels; the drawing has its own units.
  const unit = fallBox.width / Math.max(1, fall.clientWidth);
  fallen.forEach((s, i) => {
    const t = smooth(clamp(p * 1.6 - ((i * 5) % 8) * 0.075));
    s.style.transform = t === 1 ? "" : `translateY(${(t - 1) * (180 + (i % 3) * 70) * unit}px) rotate(${(1 - t) * (i % 2 ? 34 : -28)}deg)`;
    s.style.opacity = String(t);
  });
}

// ---- Scroll -----------------------------------------------------------------

const [secPicture, secPick, morning] = ["#picture", "#pick", "#morning"].map((s) => $(s));
function progress(el) {
  const r = el.getBoundingClientRect();
  if (!narrow()) return clamp(-r.top / Math.max(1, r.height - innerHeight));
  return clamp((innerHeight * 0.75 - r.top) / (r.height * 0.8));
}
let queued = false;
let drawnAt = 0;
let settled = null;
// Drawings follow the page with a little weight, whatever moved it: wheel, keys or a link.
function draw(time = performance.now()) {
  queued = false;
  const f = fall.getBoundingClientRect();
  const goal = still() ? [1, 1, 1] : [progress(secPicture), progress(secPick), clamp((innerHeight - f.top) / (f.height + 90))];
  const k = 1 - Math.exp(-Math.min(0.05, Math.max(0.008, (time - drawnAt) / 1000)) * 11);
  drawnAt = time;
  settled = still() || !settled ? goal : settled.map((v, i) => (Math.abs(goal[i] - v) < 0.002 ? goal[i] : v + (goal[i] - v) * k));
  drawPicture(settled[0]);
  drawPick(settled[1]);
  drawFall(settled[2]);
  if (settled.some((v, i) => v !== goal[i])) queue();
  root.dataset.theme = morning.getBoundingClientRect().top < innerHeight * 0.6 ? "day" : "night";
}
const queue = () => { if (!queued) { queued = true; requestAnimationFrame(draw); } };
addEventListener("scroll", queue, { passive: true });
let width = innerWidth;
addEventListener("resize", () => { if (innerWidth !== width) { width = innerWidth; plotMoves(); measureHead(); } queue(); });
onMotionChange(queue);
document.fonts.ready.then(() => { ramp = undefined; drawn = -1; plotMoves(); measureHead(); queue(); });

// ---- Live data ---------------------------------------------------------------

function onceSeen(el, fn) {
  const io = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting)) { io.disconnect(); fn(); }
  }, { threshold: 0.25 });
  io.observe(el);
}
function drop(el, value, gap, animate) {
  el.append(h("span", { className: "sr" }, value));
  const show = h("span", { "aria-hidden": "true" });
  el.append(show);
  let word = null;
  [...value].forEach((ch, i) => {
    if (ch === " ") { word = null; show.append(" "); return; }
    if (!word) show.append(word = h("span", { className: "word" }));
    const s = h("span", { className: "ch" }, ch);
    word.append(s);
    if (animate && !still()) {
      s.animate([{ transform: `translateY(-${90 + (i % 5) * 26}px) rotate(${(i % 7) * 9 - 27}deg)`, opacity: 0 }, { transform: "none", opacity: 1 }],
        { duration: 620, delay: i * gap, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" });
    }
  });
}

// Live parts are written again in the new language without asking the server twice.
const live = [];
const once = (el, fn, animate) => (animate ? onceSeen(el, fn) : fn());

const gridBox = $("#home-grid");
api("/api/grid").then((grid) => { live.push(() => writeGrid(grid, false)); writeGrid(grid, true); })
  .catch((err) => gridBox.replaceChildren(h("p", { className: "notice" }, err.message)));
function writeGrid(grid, animate) {
  const page = h("ul", { className: "squares" });
  page.style.setProperty("--cols", grid.columns);
  once(gridBox, () => {
    for (const s of grid.squares) {
      const cell = h("li", { className: s.owner ? "sq held" : "sq" });
      page.append(cell);
      if (s.owner) drop(cell, s.line ?? short(s.owner), 14, animate);
      else cell.append(h("span", { className: "sr" }, t("Square {n}, open", { n: s.square })));
    }
  }, animate);
  gridBox.replaceChildren(h("div", { className: "scroll" }, page), h("p", { className: "small muted" }, t("Updated {date}.", { date: when(grid.updated) })));
}

const slip = $("#slip");
api("/api/receipts").then(({ receipts }) => { live.push(() => writeSlip(receipts, false)); writeSlip(receipts, true); })
  .catch((err) => slip.replaceChildren(h("p", { className: "notice" }, err.message)));
function writeSlip(receipts, animate) {
  const r = receipts.find((x) => x.kind === "payWriter");
  if (!r) return slip.replaceChildren(h("p", { className: "caption" }, t("No line has been paid yet.")), h("p", { className: "muted" }, t("The first payment will be printed here with its transaction hash.")));
  return once(slip, () => {
    const hash = h(r.link ? "a" : "p", { className: "mono hash", href: r.link });
    slip.replaceChildren(h("p", { className: "caption" }, r.line), h("p", {}, t("Paid {amount} to {who}", { amount: money(r), who: short(r.writer) })), h("p", { className: "muted small" }, when(r.at)), hash);
    drop(hash, r.hash, 9, animate);
  }, animate);
}

onLang(() => () => {
  stage.sky.finish();
  split(headline, t(HEADLINE));
  heads = [...headline.querySelectorAll(".ch")];
  writeLines();
  showPicture();
  stage.show($("#sunrise"), "sun", t("Sunday’s page is open."));
  stage.relabel(pageLetters());
  for (const write of live) write();
  ramp = undefined;
  drawn = -1;
  plotMoves();
  measureHead();
  draw();
});

watchSlots();
