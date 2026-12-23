// Runs on other people's sites, so it only inserts one iframe and resizes it.
(() => {
  const script = document.currentScript;
  const id = script?.dataset.job;
  if (!/^[0-9a-f]{32}$/.test(id ?? "")) return;
  const { origin } = new URL(script.src);
  const frame = document.createElement("iframe");
  frame.src = `${origin}/embed/${id}`;
  const lang = (document.documentElement.lang || navigator.language).slice(0, 2);
  frame.title = { zh: "OSTVELLE 上的配文任务", ko: "OSTVELLE 캡션 의뢰", ja: "OSTVELLEのキャプション依頼" }[lang] ?? "Caption job on OSTVELLE";
  frame.loading = "lazy";
  frame.style.cssText = "width:100%;max-width:480px;height:420px;border:1px solid #727D95;border-radius:2px";
  script.after(frame);
  addEventListener("message", (e) => {
    if (e.origin !== origin || e.source !== frame.contentWindow || e.data?.ostvelle !== id) return;
    const height = Number(e.data.height);
    if (height > 0) frame.style.height = `${Math.min(900, height + 2)}px`;
  });
})();
