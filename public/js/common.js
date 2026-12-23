import { locale, onLang, t, translate } from "./i18n.js";
import { langSwitch } from "./langs.js";
import { motionButton, setText, swapText, closeSheet } from "./motion.js";

export const HIDDEN = "Revealed at launch";
export const $ = (sel, from = document) => from.querySelector(sel);

// Text only ever enters the page as text nodes, so user captions cannot inject markup.
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key.startsWith("on")) el.addEventListener(key.slice(2), value);
    else if (key in el && !["list", "form", "role"].includes(key)) el[key] = value;
    else el.setAttribute(key, value === true ? "" : value);
  }
  el.append(...kids.flat(Infinity).filter((k) => k !== null && k !== undefined && k !== false));
  return el;
}

export async function api(path, { method = "GET", body, raw } = {}) {
  let res;
  try {
    res = await fetch(path, {
      method,
      headers: raw ? { "content-type": raw.type } : body || method !== "GET" ? { "content-type": "application/json" } : {},
      body: raw ?? (method === "GET" ? undefined : JSON.stringify(body ?? {})),
    });
  } catch {
    throw new Error(t("You appear to be offline. Check the connection and try again."));
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(translate(data.error ?? "Something went wrong on our side.")), { status: res.status });
  return data;
}

export const short = (value) => (value ? `${value.slice(0, 6)}…${value.slice(-4)}` : "");
export const when = (ms) => new Intl.DateTimeFormat(locale(), { dateStyle: "medium", timeStyle: "short" }).format(ms);
export const money = (item) => `${item.amount ?? item.reward}${item.symbol ? ` ${item.symbol}` : ""}`;

export function say(message, bad = false) {
  const live = $("#live");
  live.textContent = "";
  requestAnimationFrame(() => {
    live.textContent = message;
    live.dataset.bad = String(bad);
    live.classList.add("show");
    clearTimeout(say.timer);
    say.timer = setTimeout(() => live.classList.remove("show"), 6000);
  });
}

export async function copy(value, button) {
  const label = (button.dataset.label ??= button.textContent);
  clearTimeout(button.copyTimer);
  try {
    await navigator.clipboard.writeText(value);
    swapText(button, t("Copied"));
  } catch {
    swapText(button, t("Select and copy"));
  }
  button.copyTimer = setTimeout(() => swapText(button, label), 1800);
}

let sitePromise;
export const site = () => (sitePromise ??= api("/api/site"));

let known = {};
export function fillSlots(slots, from = document, put = (el, value) => swapText(el, value, 700)) {
  known = slots;
  for (const el of from.querySelectorAll("[data-slot]")) {
    const key = el.dataset.slot;
    const value = slots[key];
    const shown = !value ? t(HIDDEN) : key === "ca" ? short(value) : key === "ticker" ? value : value.replace(/^https:\/\/(www\.)?|\/$/g, "");
    if (value && (key === "x" || key === "github") && el.tagName !== "A") {
      const link = h("a", { href: value, rel: "noopener noreferrer", target: "_blank", className: el.className });
      link.dataset.slot = key;
      link.textContent = el.textContent;
      el.replaceWith(link);
      put(link, shown);
      continue;
    }
    if (el.textContent !== shown) put(el, shown);
  }
}

onLang(() => () => fillSlots(known, document, setText));

export function watchSlots() {
  let last = "";
  const read = async () => {
    try {
      const { slots } = await api("/api/site");
      const now = JSON.stringify(slots);
      if (now !== last) fillSlots(slots);
      last = now;
    } catch { /* the "Revealed at launch" text already in the page stays correct */ }
  };
  read();
  setInterval(() => { if (!document.hidden) read(); }, 60_000);
}

for (const button of document.querySelectorAll("[data-motion]")) motionButton(button);
for (const box of document.querySelectorAll("[data-langs]")) langSwitch(box, (message) => say(message, true));

if (!["embed", "admin"].includes(document.documentElement.dataset.page)) { import("./cursor.js"); import("./scroll.js"); }

// The pointer lights the nearest stretch of every panel edge, across gaps too.
if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
  let at = null;
  let queued = false;
  const light = () => {
    queued = false;
    const boxes = [...document.querySelectorAll(".panel, .slip, .squares")].map((el) => [el, el.getBoundingClientRect()]);
    for (const [el, r] of boxes) {
      const near = at && Math.hypot(Math.max(0, r.left - at.x, at.x - r.right), Math.max(0, r.top - at.y, at.y - r.bottom)) < 240;
      el.classList.toggle("lit", Boolean(near));
      if (near) { el.style.setProperty("--lx", `${at.x - r.left}px`); el.style.setProperty("--ly", `${at.y - r.top}px`); }
    }
  };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(light); } };
  addEventListener("pointermove", (e) => { at = { x: e.clientX, y: e.clientY }; queue(); }, { passive: true });
  addEventListener("scroll", queue, { passive: true });
  document.documentElement.addEventListener("pointerleave", () => { at = null; queue(); });
}
for (const dialog of document.querySelectorAll("dialog")) {
  dialog.addEventListener("cancel", (e) => { e.preventDefault(); closeSheet(dialog); });
  dialog.addEventListener("click", (e) => { if (e.target === dialog) closeSheet(dialog); });
}
