import { $, api, h, money } from "./common.js";
import { t, tn } from "./i18n.js";
import { slide } from "./motion.js";

const box = $("#embed");
const id = location.pathname.split("/").at(-1);
const LABEL = { open: "Open", ended: "Deadline passed", paid: "Paid", closed: "Closed, nobody paid" };
let last = "";

async function load() {
  try {
    const job = await api(`/api/v1/jobs/${id}`);
    const now = JSON.stringify(job);
    if (now === last) return;
    last = now;
    box.replaceChildren(
      ...(job.image ? [h("img", { src: job.image, alt: t("Picture for “{title}”", { title: job.title }) })] : []),
      h("p", { className: "caption" }, job.title),
      h("p", {}, `${tn(job.captions, "{reward} reward, {n} caption", "{reward} reward, {n} captions", { reward: money(job) })} `, h("span", { className: "status", "data-s": job.status }, t(LABEL[job.status]))),
      h("p", {}, h("a", { className: "btn main", href: job.url, target: "_blank", rel: "noopener" }, t(job.status === "open" ? "Write a caption" : "See the job"))));
    slide(box, 1);
  } catch (err) {
    if (!last) box.replaceChildren(h("p", { className: "notice" }, err.message));
  }
  parent.postMessage({ ostvelle: id, height: document.documentElement.scrollHeight }, "*");
}
new ResizeObserver(() => parent.postMessage({ ostvelle: id, height: box.offsetHeight }, "*")).observe(box);
load();
setInterval(() => { if (!document.hidden) load(); }, 60_000);
