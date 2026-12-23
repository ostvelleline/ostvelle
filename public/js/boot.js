// Runs before first paint: theme, motion preference, and whether the opening plays.
(() => {
  const root = document.documentElement;
  // Touching window.localStorage can itself throw, for example in a third-party iframe.
  const read = (store, key) => { try { return window[store].getItem(key); } catch { return null; } };
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches || read("localStorage", "ov-motion") === "off";
  root.classList.toggle("still", still);
  // Language: a link's ?lang= wins, then the last choice, then the browser's own.
  const known = (tag) => ["en", "zh", "ko", "ja"].find((code) => tag?.toLowerCase().split("-")[0] === code);
  const asked = known(new URLSearchParams(location.search).get("lang"));
  if (asked) try { localStorage.setItem("ov-lang", asked); } catch { /* private mode */ }
  const { page } = root.dataset;
  root.dataset.lang = page === "admin" ? "en" : asked ?? known(read("localStorage", "ov-lang")) ?? navigator.languages?.map(known).find(Boolean) ?? "en";
  // Text stays hidden for a moment instead of flashing in the wrong language.
  if (root.dataset.lang !== "en" || (!still && (page === "docs" || page === "closed"))) {
    root.classList.add("wait");
    setTimeout(() => root.classList.remove("wait"), 3500);
  }
  if (root.dataset.page === "app") root.dataset.theme = read("localStorage", "ov-theme") ?? "day";
  if (root.dataset.page !== "home") return;
  const nav = performance.getEntriesByType("navigation")[0]?.type;
  if (still || location.hash || nav === "back_forward" || read("sessionStorage", "ov-opened")) return;
  root.classList.add("opening");
  // The page must appear even if the engine never loads.
  setTimeout(() => root.classList.remove("opening"), 6000);
})();
