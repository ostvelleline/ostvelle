import "./common.js";
import { onLang } from "./i18n.js";
import { morph } from "./motion.js";
import { assembleOnView, createStage } from "./stage.js";

const page = document.querySelector(".prose");
const heading = () => document.querySelector("h1").textContent;
const plain = () => heading().replace(/\s/g, "");
createStage({ letters: plain(), dust: innerWidth < 700 ? 22 : 64 }).then((stage) => {
  const emblem = () => stage.show(document.querySelector("#emblem"), "book", heading());
  emblem();
  morph([...document.querySelectorAll(".top, .toc, .prose")], () => document.documentElement.classList.remove("wait"));
  assembleOnView(stage, page);
  onLang(() => () => { emblem(); stage.relabel(plain()); });
});

// The letters of the pressed link fly into the section it leads to.
for (const a of document.querySelectorAll(".toc a")) {
  a.addEventListener("click", () => {
    const target = document.querySelector(a.hash);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (!target.classList.contains("waiting")) morph([target], () => {}, { from: a, time: 0.7 });
    }));
  });
}
