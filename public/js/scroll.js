// Gives a mouse wheel's steps weight. Only wheel notches are handled: keyboard, anchors,
// the scrollbar, touch and trackpads scroll natively, and any of them ends a glide.
import { still } from "./motion.js";

let to = 0;
let at = 0;
let seen = 0;
let last = 0;
let frame = 0;
const end = () => { cancelAnimationFrame(frame); frame = 0; };
const furthest = () => document.documentElement.scrollHeight - innerHeight;

function step(time) {
  frame = 0;
  // Something else moved the page, so it has the page now.
  if (Math.abs(scrollY - seen) > 2 || still()) return;
  const dt = Math.min(0.05, (time - last) / 1000);
  last = time;
  at += (to - at) * (1 - Math.exp(-dt * 8.5));
  const done = Math.abs(to - at) < 0.5;
  if (done) at = to;
  scrollTo({ top: at, behavior: "instant" });
  seen = scrollY;
  if (!done) frame = requestAnimationFrame(step);
}

// Lists, code and tables that scroll by themselves keep doing so.
function nested(e) {
  for (const el of e.composedPath()) {
    if (el === document.body || el === document.documentElement) return false;
    if (el instanceof Element && el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY)) return true;
  }
  return false;
}

if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
  addEventListener("wheel", (e) => {
    if (e.defaultPrevented || !e.cancelable || still() || e.ctrlKey || e.shiftKey || e.metaKey || e.deltaX || !e.deltaY) return;
    // A wheel reports whole notches of 120; a trackpad already glides and does not.
    if (!e.wheelDeltaY || e.wheelDeltaY % 120 || document.querySelector("dialog[open]") || nested(e)) return;
    const from = frame ? to : scrollY;
    const px = e.deltaMode === 1 ? e.deltaY * 34 : e.deltaMode === 2 ? e.deltaY * innerHeight * 0.9 : e.deltaY;
    const next = Math.min(furthest(), Math.max(0, from + px));
    if (Math.abs(next - scrollY) < 1) return;
    e.preventDefault();
    to = next;
    if (frame) return;
    at = seen = scrollY;
    last = performance.now();
    frame = requestAnimationFrame(step);
  }, { passive: false });
  for (const name of ["keydown", "pointerdown", "touchstart", "hashchange", "popstate"]) addEventListener(name, end, { passive: true });
}
