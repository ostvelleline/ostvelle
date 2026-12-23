// Joins the letter engine to a page: which drawings are shown, what the pointer
// sets off, and a drawn, motionless version when motion or WebGL is unavailable.
import { TypeSky, inkSize } from "./fx.js";
import { fontsFor } from "./i18n.js";
import { onMotionChange, still, useSky } from "./motion.js";
import { cellSize, cellsOf } from "./scenes.js";

const TONES = ["--text", "--sodium", "--copper", "--barium", "--strontium"];
function paintStill(el, { name, text }) {
  const [w, h] = [el.clientWidth, el.clientHeight];
  if (!w) return;
  el.width = w * 2;
  el.height = h * 2;
  const g = el.getContext("2d");
  const css = getComputedStyle(document.documentElement);
  const colors = TONES.map((t) => css.getPropertyValue(t));
  const cell = cellSize(w);
  const letters = text.replace(/\s/g, "");
  g.scale(2, 2);
  g.font = `600 ${cell * inkSize(text)}px ${css.getPropertyValue("--serif")}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  cellsOf(name, w, h, cell).forEach((c, i) => {
    g.globalAlpha = 0.5 + 0.5 * c.v;
    g.fillStyle = colors[c.tone];
    g.fillText(letters[i % letters.length], c.x, c.y);
  });
}

export async function createStage({ letters, dust, shed = false, before }) {
  const shown = new Map();
  let words = letters;
  const sky = new TypeSky(document.querySelector("#sky"), () => paintAll());
  sky.shed = shed;
  useSky(sky);
  const live = () => sky.ok && !still();
  const paintAll = () => { for (const [el, item] of shown) paintStill(el, item); };
  const wipe = (el) => el.getContext("2d").clearRect(0, 0, el.width, el.height);
  const start = () => {
    if (!live()) { sky.clear(); return paintAll(); }
    for (const [el, item] of shown) { wipe(el); sky.plate(el, item.name, item.text); }
    sky.drift(words, dust);
  };
  await Promise.race([
    Promise.all(['500 44px "Source Serif 4"', '500 44px "Schibsted Grotesk"'].map((f) => document.fonts.load(f, "Aa")).concat(fontsFor(document.body.textContent + letters))),
    new Promise((r) => setTimeout(r, 1500)),
  ]).catch(() => {});
  sky.prepare();

  const stage = {
    sky, live,
    show(el, name, text) {
      const now = shown.get(el);
      if (now?.name === name && now.text === text) return;
      shown.set(el, { name, text });
      if (live()) sky.plate(el, name, text);
      else paintStill(el, { name, text });
    },
    // The drifting letters follow the language of the page.
    relabel(next) { words = next; sky.relabel(next); },
    // Remembered without drawing it, because the opening brings it in.
    expect(el, name, text) { shown.set(el, { name, text }); },
  };
  if (!before?.(stage)) start();
  onMotionChange(start);
  new MutationObserver(() => { if (!live()) setTimeout(paintAll, 200); }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  addEventListener("resize", () => { if (!live()) paintAll(); });

  // Ticking a box or choosing from a list shakes the letters of its label.
  addEventListener("change", (e) => {
    const el = e.target.closest?.("select, input[type=checkbox], input[type=file]");
    if (el && live()) sky.spray(el.closest("label, .field")?.querySelector("label") ?? el.closest("label") ?? el, 14);
  });

  // Controls throw a few letters of their own label when pointed at or focused.
  let last = null;
  const point = (e) => {
    const el = e.target.closest?.("a, button");
    if (el === last) return;
    last = el;
    if (el && live() && !el.disabled && !el.closest("dialog, .squares") && el.textContent.length < 40) sky.spray(el);
  };
  addEventListener("pointerover", (e) => { if (e.pointerType === "mouse") point(e); }, { passive: true });
  addEventListener("focusin", (e) => { if (e.target.matches?.(":focus-visible")) point(e); });
  return stage;
}

// Text below the fold waits, then breaks out of ASCII once, when scrolling reaches it.
const TEXT = "h1, h2, h3, p, li, dt, dd, th, td, label, .btn, .link, .status";
let watcher = null;
export function assembleOnView(stage, root, except = "") {
  if (!stage?.live()) return;
  if (!watcher) {
    watcher = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        watcher.unobserve(e.target);
        if (e.target.classList.contains("waiting")) stage.sky.assemble(e.target, () => e.target.classList.remove("waiting"));
      }
    }, { rootMargin: "0px 0px -2% 0px", threshold: 0.2 });
    onMotionChange((off) => { if (off) for (const el of document.querySelectorAll(".waiting")) { watcher.unobserve(el); el.classList.remove("waiting"); } });
  }
  const below = [...root.querySelectorAll(TEXT)]
    .filter((el) => !el.parentElement.closest(TEXT) && !(except && el.closest(except)))
    .filter((el) => el.getBoundingClientRect().top >= innerHeight);
  for (const el of below) { el.classList.add("waiting"); watcher.observe(el); }
}
