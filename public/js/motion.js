// Interface motion. Every effect is decorative: state is already correct in the
// DOM before an animation starts, and new input cancels whatever is running.
import { onLang, t } from "./i18n.js";

const IN = "cubic-bezier(.2,.8,.2,1)";
const OUT = "cubic-bezier(.4,0,1,1)";
const root = document.documentElement;
const media = matchMedia("(prefers-reduced-motion: reduce)");
const paused = () => { try { return localStorage.getItem("ov-motion") === "off"; } catch { return false; } };
const listeners = new Set();

export const still = () => root.classList.contains("still");
export const onMotionChange = (fn) => listeners.add(fn);
function apply() {
  root.classList.toggle("still", media.matches || paused());
  for (const fn of listeners) fn(still());
}
media.addEventListener("change", apply);

export function motionButton(button) {
  const label = () => t(paused() ? "Resume motion" : "Pause motion");
  setText(button, label());
  onLang(() => () => setText(button, label()));
  button.addEventListener("click", () => {
    try { localStorage.setItem("ov-motion", paused() ? "on" : "off"); } catch { /* private mode */ }
    apply();
  });
  // Every copy of the button on the page says the same thing.
  onMotionChange(() => { if (button.textContent !== label()) swapText(button, label()); });
}

// ---- Text turning into other text ----------------------------------------------------

// The letter engine, once a page has started it.
let sky = null;
export const useSky = (engine) => { sky = engine; };
const flies = () => Boolean(sky?.ok && sky.mode === "live" && !still() && !document.hidden);

// Runs `change` and lets the letters inside `roots` fly from the old text to the new.
// Without WebGL the new content slides in, and with motion off it fades.
let changing = false;
export function morph(roots, change, options) {
  // A change made while another is being applied is part of the same movement.
  if (changing) return change();
  if (sky?.ok && !still()) sky.finish();
  const flying = flies();
  const old = new Map();
  if (flying) for (const r of roots) for (const el of r.querySelectorAll(".btn")) old.set(el, el.getBoundingClientRect());
  changing = true;
  try {
    if (flying) sky.morph(roots, change, options);
    else change();
  } finally { changing = false; }
  if (!flying) { for (const r of roots) if (r.isConnected && !r.matches("dialog")) slide(r, 1); return undefined; }
  // Buttons stretch to their new size instead of snapping to it.
  const now = [...old].filter(([el]) => el.isConnected).map(([el, a]) => [el, a, el.getBoundingClientRect()]);
  for (const [el, a, b] of now) {
    if (!a.width || !b.width || Math.abs(a.width - b.width) + Math.abs(a.left - b.left) + Math.abs(a.top - b.top) < 1 || Math.abs(a.top - b.top) > 300) continue;
    el.animate([{ transformOrigin: "0 0", transform: `translate(${a.left - b.left}px,${a.top - b.top}px) scale(${a.width / b.width},${a.height / b.height})` }, { transformOrigin: "0 0", transform: "none" }], { duration: 520, easing: IN });
  }
  return undefined;
}
const appear = (list) => list.slice(0, 12).forEach((el, i) => el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420, delay: i * 40, easing: "ease-out", fill: "backwards" }));

let leaving = null;
export async function swapPage(view, render) {
  leaving?.cancel();
  if (flies()) {
    leaving = null;
    morph([view], render, { time: 0.8 });
    appear([...view.children]);
    return true;
  }
  if (!still() && view.childElementCount) {
    leaving = view.animate([{ opacity: 1 }, { opacity: 0, transform: "translateX(-24px)" }], { duration: 130, easing: OUT, fill: "forwards" });
    const mine = leaving;
    await mine.finished.catch(() => {});
    if (leaving !== mine) return false;
  }
  render();
  leaving?.cancel();
  leaving = null;
  if (still()) { view.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120 }); return true; }
  [...view.children].slice(0, 9).forEach((el, i) => el.animate([{ opacity: 0, transform: "translate(24px, 10px)" }, { opacity: 1, transform: "none" }],
    { duration: 340, delay: i * 38, easing: IN, fill: "backwards" }));
  return true;
}

// One marker slides between the items of a menu instead of each item owning its own.
export function menuMarker(nav) {
  const bar = document.createElement("i");
  bar.className = "marker";
  bar.setAttribute("aria-hidden", "true");
  nav.append(bar);
  const upright = nav.matches(".menu");
  const place = () => {
    const on = nav.querySelector("[aria-current]");
    bar.style.opacity = on ? "1" : "0";
    if (!on) return;
    bar.style.transform = upright
      ? `translateY(${on.offsetTop}px) scaleY(${on.offsetHeight / 100})`
      : `translateX(${on.offsetLeft}px) scaleX(${on.offsetWidth / 100})`;
  };
  new ResizeObserver(place).observe(nav);
  return place;
}

export function tabs(list, onSelect, first = 0) {
  const buttons = [...list.querySelectorAll('[role="tab"]')];
  const bar = document.createElement("i");
  bar.className = "tab-bar";
  bar.setAttribute("aria-hidden", "true");
  list.append(bar);
  let current = first;
  const place = (to, animate) => {
    const a = buttons[current];
    const b = buttons[to];
    const end = { left: `${b.offsetLeft}px`, width: `${b.offsetWidth}px` };
    bar.getAnimations().forEach((x) => x.cancel());
    Object.assign(bar.style, end);
    if (!animate || still()) return;
    const left = Math.min(a.offsetLeft, b.offsetLeft);
    const right = Math.max(a.offsetLeft + a.offsetWidth, b.offsetLeft + b.offsetWidth);
    bar.animate([
      { left: `${a.offsetLeft}px`, width: `${a.offsetWidth}px` },
      { left: `${left}px`, width: `${right - left}px`, offset: 0.45 },
      end,
    ], { duration: 260, easing: IN });
  };
  const select = (i, animate = true) => {
    const direction = Math.sign(i - current);
    place(i, animate);
    buttons.forEach((b, n) => { b.setAttribute("aria-selected", String(n === i)); b.tabIndex = n === i ? 0 : -1; });
    current = i;
    onSelect(buttons[i].dataset.tab, animate ? direction : 0);
  };
  buttons.forEach((b, i) => {
    b.addEventListener("click", () => select(i));
    b.addEventListener("keydown", (e) => {
      const next = { ArrowRight: (i + 1) % buttons.length, ArrowLeft: (i + buttons.length - 1) % buttons.length, Home: 0, End: buttons.length - 1 }[e.key];
      if (next === undefined) return;
      e.preventDefault();
      buttons[next].focus();
      select(next);
    });
  });
  select(first, false);
  // The list is built off-page, so the bar is placed again once it has a size.
  new ResizeObserver(() => { if (!bar.getAnimations().length) place(current, false); }).observe(list);
}
const stopSwap = (el) => { clearTimeout(el.swapTimer); clearInterval(el.swapTick); };
export function labelOf(el) {
  stopSwap(el);
  return (el.querySelector(".sr") ?? el).textContent;
}
// Sets a label at once and forgets any animation still running on it.
export function setText(el, value) {
  stopSwap(el);
  el.dataset.text = value;
  el.textContent = value;
}
export function slide(el, direction) {
  if (still()) return el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120 });
  return el.animate([{ opacity: 0, transform: `translateX(${direction * 24}px)` }, { opacity: 1, transform: "none" }], { duration: 260, easing: IN });
}

// A label scrambles through ASCII and settles letter by letter. The accessible name
// changes immediately. Used for labels too small to be worth a flight.
const NOISE = "@#%&$*+=/\\<>|{}[]~?!:;";
const noise = () => NOISE[Math.floor(Math.random() * NOISE.length)];
export function swapText(el, next, duration = 420) {
  if (el.dataset.text === next) return;
  stopSwap(el);
  if (still()) { setText(el, next); return; }
  if (flies() && !el.closest("dialog")) sky.spray(el, 5);
  el.dataset.text = next;
  const name = Object.assign(document.createElement("span"), { className: "sr", textContent: next });
  const wrap = Object.assign(document.createElement("span"), { className: "letters" });
  wrap.setAttribute("aria-hidden", "true");
  const chars = [...next];
  const letters = chars.map((ch, i) => {
    const s = Object.assign(document.createElement("span"), { textContent: ch });
    if (ch.trim()) {
      s.dataset.a = noise();
      s.animate([{ transform: `translateY(${i % 2 ? "" : "-"}.8em) rotate(${i % 2 ? 16 : -16}deg)`, opacity: 0 }, { transform: "none", opacity: 1 }],
        { duration: duration * 0.55, delay: (i / chars.length) * duration * 0.3, easing: IN, fill: "backwards" });
    }
    return s;
  });
  wrap.append(...letters);
  el.replaceChildren(name, wrap);
  const start = performance.now();
  el.swapTick = setInterval(() => {
    const p = (performance.now() - start) / duration;
    letters.forEach((s, i) => {
      if (s.dataset.a === undefined) return;
      if (p > 0.35 + (i / chars.length) * 0.6) delete s.dataset.a;
      else s.dataset.a = noise();
    });
    if (p >= 1) { clearInterval(el.swapTick); el.textContent = next; }
  }, 45);
}

export function spark(el) {
  if (still() || !el?.offsetParent) return;
  const box = el.getBoundingClientRect();
  const letters = el.textContent.replace(/\s/g, "") || "ov";
  const { color } = getComputedStyle(el);
  for (let i = 0; i < 12; i++) {
    const s = Object.assign(document.createElement("span"), { className: "flight", textContent: letters[i % letters.length] });
    s.setAttribute("aria-hidden", "true");
    Object.assign(s.style, { left: `${box.left + box.width / 2}px`, top: `${box.top}px`, color });
    document.body.append(s);
    const a = (i / 12) * Math.PI * 2;
    const [x, y] = [Math.cos(a) * 46, Math.sin(a) * 34];
    s.animate([
      { transform: "none", opacity: 1 },
      { transform: `translate(${x}px,${y}px) rotate(${x}deg)`, opacity: 1, offset: 0.5 },
      { transform: `translate(${x * 1.15}px,${y + 30}px) rotate(${x * 1.6}deg)`, opacity: 0 },
    ], { duration: 480, easing: "ease-out" }).finished.then(() => s.remove(), () => s.remove());
  }
}

export function openSheet(dialog, trigger) {
  // The trigger's letters become the sheet's text while the sheet grows out of it.
  const from = trigger?.isConnected ? trigger : undefined;
  if (dialog.open) return;
  morph([dialog], () => dialog.showModal(), { from, time: 0.7 });
  if (still() || !from) { dialog.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120 }); return; }
  const a = from.getBoundingClientRect();
  const b = dialog.getBoundingClientRect();
  dialog.animate([
    { transform: `translate(${a.left + a.width / 2 - b.left - b.width / 2}px,${a.top + a.height / 2 - b.top - b.height / 2}px) scale(${a.width / b.width},${a.height / b.height})`, opacity: 0.2 },
    { transform: "none", opacity: 1 },
  ], { duration: 280, easing: IN });
}
export async function closeSheet(dialog) {
  if (!dialog.open || dialog.classList.contains("leaving")) return;
  if (flies()) sky.scatter(dialog);
  dialog.classList.add("leaving");
  await dialog.animate([{ opacity: 1 }, { opacity: 0, transform: still() ? "none" : "translateY(24px)" }], { duration: still() ? 120 : 180, easing: OUT, fill: "forwards" }).finished.then((a) => { dialog.close(); a.cancel(); }, () => dialog.close());
  dialog.classList.remove("leaving");
}

export function busy(el, label) {
  const wave = document.createElement("span");
  wave.className = "wave";
  wave.setAttribute("aria-hidden", "true");
  [...label].forEach((ch, i) => {
    const s = Object.assign(document.createElement("span"), { textContent: ch });
    s.style.animationDelay = `${i * 60}ms`;
    wave.append(s);
  });
  el.replaceChildren(Object.assign(document.createElement("span"), { className: "sr", textContent: label }), wave);
}
