// The language switch. All four are in view, so changing takes one press.
import { LANGS, current, onLang, setLang, t, translate } from "./i18n.js";
import { menuMarker, morph, still } from "./motion.js";

const pageRoots = () => [...document.body.children].filter((el) => !el.matches("#sky, #live, .skip, script, .flight, .o-pointer") && (el.tagName !== "DIALOG" || el.open));

// The new language arrives as the site's own O: sparks leave the pressed name, the headline
// is set around a ring in the new script, and the ring breaks up again.
const TONES = ["--sodium", "--strontium", "--copper", "--barium"];
const NOISE = "@#%&*+=";
function setRing(from) {
  if (still() || document.hidden) return;
  document.querySelectorAll(".flight.ring").forEach((s) => s.remove());
  const line = [...t("Give the picture its line.").replace(/[\s.。，、]/g, "")];
  const count = innerWidth < 700 ? 18 : 26;
  const R = innerWidth < 700 ? 62 : 92;
  const [x, y] = [from.left + from.width / 2, from.top + from.height / 2];
  const cx = Math.min(innerWidth - R - 28, Math.max(R + 28, x));
  const cy = y + R + 46;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 - Math.PI / 2;
    const [dx, dy] = [cx - x + Math.cos(a) * R, cy - y + Math.sin(a) * R];
    const lean = a + Math.PI / 2;
    const s = Object.assign(document.createElement("span"), { className: "flight ring", textContent: NOISE[i % NOISE.length] });
    s.setAttribute("aria-hidden", "true");
    Object.assign(s.style, { left: `${x}px`, top: `${y}px`, color: `var(${TONES[i % 4]})` });
    document.body.append(s);
    const place = (px, py, turn, size) => `translate(${px}px,${py}px) translate(-50%,-50%) rotate(${turn}rad) scale(${size})`;
    const delay = i * 11;
    setTimeout(() => { s.textContent = line[i % line.length]; }, delay + 330);
    s.animate([
      { transform: place(0, 0, lean - 2, 0.3), opacity: 0 },
      { transform: place(dx, dy, lean, 1), opacity: 1, offset: 0.36, easing: "linear" },
      { transform: place(dx, dy, lean + 0.12, 1), opacity: 1, offset: 0.68, easing: "cubic-bezier(.4,0,1,1)" },
      { transform: place(dx + Math.cos(a) * 46, dy + Math.sin(a) * 30 + 54, lean + 1.4, 0.7), opacity: 0 },
    ], { duration: 1250, delay, easing: "cubic-bezier(.2,.8,.2,1)", fill: "both" }).finished.then(() => s.remove(), () => s.remove());
  }
}

let turn = 0;
export function langSwitch(box, onError = () => {}) {
  box.setAttribute("role", "group");
  const buttons = Object.entries(LANGS).map(([code, { short, name, html }]) => {
    const b = Object.assign(document.createElement("button"), { type: "button", lang: html });
    b.dataset.code = code;
    b.setAttribute("aria-label", name);
    b.append(Object.assign(document.createElement("span"), { textContent: short }));
    if (document.documentElement.dataset.page === "home") b.firstChild.dataset.fx = "";
    return b;
  });
  box.replaceChildren(...buttons);
  const place = menuMarker(box);
  const mark = (code) => {
    box.setAttribute("aria-label", t("Language"));
    for (const b of buttons) {
      if (b.dataset.code === code) b.setAttribute("aria-current", "true");
      else b.removeAttribute("aria-current");
    }
    place();
  };
  mark(current());
  onLang(() => () => mark(current()));
  for (const b of buttons) {
    b.addEventListener("click", async () => {
      const { code } = b.dataset;
      const mine = ++turn;
      mark(code);
      const r = b.getBoundingClientRect();
      // Letters of the chosen name shake while its dictionary and fonts arrive.
      const wait = still() ? null : b.firstChild.animate([{ transform: "none" }, { transform: "translateY(-.22em)" }, { transform: "none" }], { duration: 420, iterations: Infinity, easing: "ease-in-out" });
      try {
        await setLang(code, (commit) => {
          if (mine !== turn) return;
          morph(pageRoots(), commit, { origin: [r.left + r.width / 2, r.top + r.height / 2], time: 1.15 });
          setRing(b.getBoundingClientRect());
        });
      } catch {
        if (mine === turn) { mark(current()); onError(translate("You appear to be offline. Check the connection and try again.")); }
      } finally { wait?.cancel(); }
    });
  }
}
