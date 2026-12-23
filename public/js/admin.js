import { $, api, h, say, when } from "./common.js";
import { slide, swapText } from "./motion.js";

const desk = $("#desk");
const NAMES = { ca: "Contract address", ticker: "Ticker", x: "X link", github: "GitHub link" };

function toggle(on, labels, name, change) {
  const text = h("span", {}, labels[Number(on)]);
  const el = h("button", {
    className: "switch", type: "button", role: "switch", "aria-checked": String(on), "aria-label": name,
    onclick: async () => {
      el.disabled = true;
      try {
        await change(!on);
        on = !on;
        el.setAttribute("aria-checked", String(on));
        swapText(text, labels[Number(on)]);
        await refreshLog();
      } catch (err) {
        say(err.message, true);
        if (err.status === 401) login();
      }
      el.disabled = false;
    },
  }, text);
  return el;
}
const post = (body) => api("/api/admin/site", { method: "POST", body });

const log = h("ul", { className: "stack small" });
function showLog(audit) {
  log.replaceChildren(...(audit.length ? audit.map((a) => h("li", {}, `${when(a.at)}: ${a.action}`)) : [h("li", { className: "muted" }, "No changes yet.")]));
}
const refreshLog = async () => showLog((await api("/api/admin/state")).audit);

function login() {
  const key = h("input", { id: "key", type: "password", required: true, autocomplete: "current-password" });
  desk.replaceChildren(h("form", {
    className: "stack",
    onsubmit: async (e) => {
      e.preventDefault();
      try {
        await api("/api/admin/login", { method: "POST", body: { token: key.value } });
        await open();
      } catch (err) { say(err.message, true); }
    },
  }, h("div", { className: "field" }, h("label", { for: "key" }, "Admin key"), key), h("button", { className: "btn main", type: "submit" }, "Sign in")));
}

async function open() {
  const { site, problems, audit, reports } = await api("/api/admin/state");
  showLog(audit);
  const slots = Object.keys(NAMES).map((key) => {
    const input = h("input", { id: key, value: site.slots[key], autocomplete: "off", spellcheck: false });
    const reveal = toggle(site.revealed[key], ["Hidden", "Revealed"], `Reveal ${NAMES[key]}`, (on) => post({ revealed: { [key]: on } }));
    return h("form", {
      className: "panel",
      onsubmit: async (e) => {
        e.preventDefault();
        try {
          const { changes } = await post({ slots: { [key]: input.value } });
          say(changes.length ? "Saved. The value stays hidden until you reveal it." : "Nothing changed.");
          await open();
        } catch (err) { say(err.message, true); }
      },
    }, h("div", { className: "field" }, h("label", { for: key }, NAMES[key]), input), h("div", { className: "row" }, h("button", { className: "btn", type: "submit" }, "Save"), reveal));
  });
  desk.replaceChildren(
    h("section", { className: "panel" }, h("h3", {}, "Site mode"),
      h("p", {}, "In maintenance, visitors see the closed page. You can still open the site while signed in here."),
      toggle(site.mode === "live", ["Maintenance", "Live"], "Site is live", (on) => post({ mode: on ? "live" : "maintenance" })),
      problems.length ? h("div", { className: "notice" }, h("p", {}, "The rails are not connected, so nothing can be signed:"), h("ul", {}, problems.map((p) => h("li", { className: "mono" }, p)))) : h("p", { className: "muted" }, "Rail configuration is complete.")),
    h("h3", {}, "Ticker and links"), ...slots,
    h("section", { className: "panel" }, h("h3", {}, "Rail addresses"), h("p", {}, "Shows the SliceClaim and AnswerEscrow addresses on the Contracts page."),
      toggle(site.showRails, ["Hidden", "Shown"], "Show rail addresses", (on) => post({ showRails: on }))),
    h("h3", {}, "Reports"),
    ...(reports.length ? reports.map((r) => {
      const act = (remove) => async () => {
        try { await api("/api/admin/moderate", { method: "POST", body: { reportId: r.id, remove } }); await open(); } catch (err) { say(err.message, true); }
      };
      return h("div", { className: "panel" }, h("a", { href: `/app/claim/${r.jobId}`, target: "_blank" }, r.title), h("p", {}, r.reason), h("p", { className: "small muted" }, when(r.at)),
        h("div", { className: "row" }, h("button", { className: "btn", type: "button", onclick: act(true) }, "Remove picture"), h("button", { className: "btn", type: "button", onclick: act(false) }, "Dismiss")));
    }) : [h("p", { className: "muted" }, "No open reports.")]),
    h("h3", {}, "Change log"), log,
    h("div", { className: "row" }, h("a", { className: "btn", href: "/" }, "View site"), h("button", { className: "btn", type: "button", onclick: async () => { await api("/api/admin/logout", { method: "POST" }).catch(() => {}); login(); } }, "Sign out")));
  slide(desk, 1);
}
open().catch(login);
