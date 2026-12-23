import "./cursor.js";
import { onLang, t } from "./i18n.js";
import { langSwitch } from "./langs.js";
import { morph, motionButton, onMotionChange, still } from "./motion.js";
import { PICTURES } from "./scenes.js";
import { createStage } from "./stage.js";

const main = document.querySelector("main");
const plate = document.querySelector("#show");
const letters = () => main.textContent.replace(/\s/g, "");
motionButton(document.querySelector("[data-motion]"));
langSwitch(document.querySelector("[data-langs]"));
const stage = await createStage({ letters: letters(), dust: innerWidth < 700 ? 60 : 170, shed: true });
morph([main], () => document.documentElement.classList.remove("wait"), { time: 1 });
onLang(() => () => stage.relabel(letters()));

if (plate.dataset.scene) {
  const show = () => stage.show(plate, plate.dataset.scene, main.querySelector("h1").textContent);
  show();
  onLang(() => show);
} else {
  let i = 0;
  let timer;
  const show = () => stage.show(plate, PICTURES[i].name, t(PICTURES[i].line));
  const later = () => {
    clearInterval(timer);
    if (!still()) timer = setInterval(() => { if (!document.hidden) { i = (i + 1) % PICTURES.length; show(); } }, 7000);
  };
  show();
  later();
  onMotionChange(later);
  onLang(() => show);
}
