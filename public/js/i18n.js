// Language of the page. English is the source text, so it needs no dictionary and
// anything untranslated (captions people wrote, wallet errors) is shown as it is.
export const LANGS = {
  en: { name: "English", short: "EN", html: "en", locale: "en" },
  zh: { name: "简体中文", short: "中文", html: "zh-Hans", locale: "zh-CN", col: 0, fonts: "Noto+Sans+SC:wght@400..700&family=Noto+Serif+SC:wght@500;600", faces: ["Noto Serif SC", "Noto Sans SC"] },
  ko: { name: "한국어", short: "한국어", html: "ko", locale: "ko", col: 1, fonts: "Noto+Sans+KR:wght@400..700&family=Noto+Serif+KR:wght@500;600", faces: ["Noto Serif KR", "Noto Sans KR"] },
  ja: { name: "日本語", short: "日本語", html: "ja", locale: "ja", col: 2, fonts: "Noto+Sans+JP:wght@400..700&family=Noto+Serif+JP:wght@500;600", faces: ["Noto Serif JP", "Noto Sans JP"] },
};
const root = document.documentElement;
let lang = "en";
let book = null;
let shapes = [];

export const current = () => lang;
export const locale = () => LANGS[lang].locale;
const fill = (text, vars) => (vars ? text.replace(/\{(\w+)\}/g, (all, key) => vars[key] ?? all) : text);
const find = (key) => (lang === "en" ? undefined : book?.[key]?.[LANGS[lang].col]);
export const t = (key, vars) => fill(find(key) ?? key, vars);
// Only English changes the sentence for one; the other three use the same form.
export const tn = (n, one, many, vars) => t(Number(n) === 1 && lang === "en" ? one : many, { n, ...vars });

// Sentences the server has already filled in are matched against their pattern.
export function translate(message) {
  const direct = find(message);
  if (direct || lang === "en") return direct ?? message;
  for (const { key, test, names } of shapes) {
    const m = message.match(test);
    if (m) return t(key, Object.fromEntries(names.map((name, i) => [name, t(m[i + 1])])));
  }
  return message;
}

// Pieces that stay together on a line. Chinese and Japanese have no spaces, so short
// clauses are kept whole and longer ones are cut between words. Japanese particles and
// endings stay with the word before them.
export function words(value) {
  if (!["zh", "ja"].includes(lang) || !Intl.Segmenter) return value.split(" ").flatMap((w, i) => (i ? [" ", w] : [w]));
  const clauses = value.match(/[^，。、？！：；]+[，。、？！：；]*/g) ?? [value];
  if (clauses.every((c) => c.length <= 8)) return clauses;
  const out = [];
  for (const { segment, isWordLike } of new Intl.Segmenter(lang, { granularity: "word" }).segment(value)) {
    const ending = lang === "ja" && /^[\u3041-\u309f]+$/.test(segment);
    if ((isWordLike && !ending) || segment === " " || !out.length) out.push(segment);
    else out[out.length - 1] += segment;
  }
  return out;
}

// ---- Text that is already in the HTML ------------------------------------------

const fixed = [];
function scan() {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (!node.data.trim() || node.parentElement.closest("script, style, code")) continue;
    const [, lead, , tail] = node.data.match(/^(\s*)([\s\S]*?)(\s*)$/);
    const key = node.data.trim().replace(/\s+/g, " ");
    fixed.push({ el: node, box: node.parentElement, key, shown: key, lead, tail });
  }
  for (const name of ["aria-label", "placeholder", "content"]) {
    for (const el of document.querySelectorAll(name === "content" ? 'meta[name="description"]' : `[${name}]`)) fixed.push({ el, name, key: el.getAttribute(name) });
  }
}
function writeFixed() {
  for (const item of fixed) {
    const { el, name, box, key, shown, lead, tail } = item;
    if (name) { el.setAttribute(name, t(key)); continue; }
    // An animated label ends as a new text node. It is still ours if it says the same.
    if (!el.isConnected && box.isConnected && !box.childElementCount && box.textContent === shown) item.el = box.firstChild;
    item.shown = t(key);
    if (item.el.isConnected) item.el.data = lead + item.shown + tail;
  }
}

// ---- Switching -------------------------------------------------------------------

const sheets = new Map();
function loadSheet(code) {
  const { fonts } = LANGS[code];
  if (!fonts) return Promise.resolve();
  if (!sheets.has(code)) {
    sheets.set(code, new Promise((resolve) => {
      const link = Object.assign(document.createElement("link"), { rel: "stylesheet", href: `https://fonts.googleapis.com/css2?family=${fonts}&display=swap`, onload: resolve, onerror: resolve });
      document.head.append(link);
    }));
  }
  return sheets.get(code);
}
// The letter engine draws from these fonts, so they have to be there before it starts.
// A slow or blocked font host only costs the wait: system fonts take over.
export function fontsFor(text, code = lang, wait = 1800) {
  const { faces = [] } = LANGS[code];
  const load = loadSheet(code).then(() => Promise.all(faces.map((f) => document.fonts.load(`500 44px "${f}"`, text))));
  return Promise.race([load, new Promise((r) => setTimeout(r, wait))]).catch(() => {});
}

async function loadBook() {
  if (book) return;
  const { default: all } = await import("./strings.js");
  book = all;
  shapes = Object.keys(all).filter((k) => /\{\w+\}/.test(k) && k.replace(/\{\w+\}/g, "").trim().length > 8).map((key) => ({
    key, names: [...key.matchAll(/\{(\w+)\}/g)].map((m) => m[1]),
    test: new RegExp(`^${key.split(/\{\w+\}/).map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("(.+?)")}$`),
  }));
}
export async function prepare(code) {
  if (code === "en") return;
  await loadBook();
  const { col } = LANGS[code];
  // Only the characters on this page: the font files are cut into small ranges.
  await fontsFor(fixed.map(({ key }) => book[key]?.[col] ?? "").join(""), code);
}

const listeners = new Set();
// fn(commit) may prepare anything slow and return a function that changes the page at once.
export const onLang = (fn) => listeners.add(fn);
export async function setLang(code, change = (commit) => commit()) {
  await prepare(code);
  lang = code;
  try { localStorage.setItem("ov-lang", code); } catch { /* private mode */ }
  const commits = await Promise.all([...listeners].map((fn) => fn()));
  if (lang !== code) return;
  change(() => {
    root.lang = LANGS[code].html;
    writeFixed();
    for (const commit of commits) commit?.();
  });
}

// boot.js has already chosen the language; everything importing this file waits for it.
scan();
const wanted = root.dataset.lang;
if (Object.hasOwn(LANGS, wanted) && wanted !== "en") {
  try {
    loadSheet(wanted);
    await loadBook();
    lang = wanted;
    root.lang = LANGS[wanted].html;
    writeFixed();
  } catch { /* the English page still works */ }
}
if (root.dataset.page !== "docs" && root.dataset.page !== "closed") root.classList.remove("wait");
