import { $, HIDDEN, api, copy, h, money, say, short, site, watchSlots, when } from "./common.js";
import { current, fontsFor, onLang, t, tn, translate } from "./i18n.js";
import { busy, closeSheet, labelOf, menuMarker, morph, openSheet, setText, slide, spark, swapPage, swapText, tabs } from "./motion.js";
import { assembleOnView, createStage } from "./stage.js";
import { connect, pending, settle, transact, wallets } from "./wallet.js";

const view = $("#view");
const title = $("#title");
const walletButton = $("#wallet");
const sheet = $("#sheet");
const sheetBody = $("#sheet-body");
const markers = [...document.querySelectorAll(".menu, .bottom")].map(menuMarker);
let stage = null;
let me = null;
let leave = () => {};

const STATUS = { draft: "Draft", open: "Open", ended: "Deadline passed", paid: "Paid", closed: "Closed, nobody paid" };
const badge = (s) => h("span", { className: "status", "data-s": s }, t(STATUS[s]));
const notice = (message) => h("p", { className: "notice" }, message);
const button = (label, onclick, main) => h("button", { className: `btn${main ? " main" : ""}`, type: "button", onclick }, label);
const link = (href, label, main) => h("a", { className: `btn${main ? " main" : ""}`, href }, label);
const field = (label, control, hint) => h("div", { className: "field" }, h("label", { for: control.id }, label), control, hint && h("p", { className: "small muted" }, hint));

// Runs an action from a button, with a busy label and one place for errors.
async function run(btn, label, work) {
  const text = labelOf(btn);
  btn.disabled = true;
  busy(btn, label);
  try {
    return await work((state) => busy(btn, state));
  } catch (err) {
    say(err.message, true);
    return undefined;
  } finally {
    btn.disabled = false;
    setText(btn, text);
  }
}

// ---- Wallet ----------------------------------------------------------------

function setAccount(address) {
  me = address;
  swapText(walletButton, address ? short(address) : t("Connect wallet"), 520);
}
async function signOut() {
  await api("/api/session", { method: "DELETE" }).catch(() => {});
  setAccount(null);
  render();
}
function walletSheet(trigger) {
  if (me) {
    sheetBody.replaceChildren(
      h("h3", { id: "sheet-title" }, t("Your wallet")),
      h("p", { className: "mono" }, me),
      h("div", { className: "row" }, button(t("Copy address"), (e) => copy(me, e.currentTarget)), button(t("Sign out"), async () => { await closeSheet(sheet); signOut(); }), button(t("Close"), () => closeSheet(sheet))),
    );
    return openSheet(sheet, trigger);
  }
  const list = wallets();
  sheetBody.replaceChildren(
    h("h3", { id: "sheet-title" }, t("Connect a wallet")),
    list.length
      ? h("p", {}, t("You will sign a free message to prove the account is yours. It moves no funds."))
      : notice(t("No wallet was found in this browser. Install one, or open this page inside your wallet’s browser.")),
    ...list.map((w) => button(w.info.name, async (e) => {
      const address = await run(e.currentTarget, t("Waiting for your wallet"), () => connect(w, () => { say(t("Your wallet account changed. Connect again to continue.")); signOut(); }));
      if (!address) return;
      await closeSheet(sheet);
      setAccount(address);
      render();
    })),
    h("div", { className: "row" }, button(t("Close"), () => closeSheet(sheet))),
  );
  openSheet(sheet, trigger);
}
walletButton.addEventListener("click", () => walletSheet(walletButton));
function needWallet(trigger) {
  if (me) return false;
  walletSheet(trigger);
  return true;
}

function review(amount) {
  return (prepared) => new Promise((resolve) => {
    let answer = false;
    const done = () => { sheet.removeEventListener("close", done); resolve(answer); };
    sheet.addEventListener("close", done);
    sheetBody.replaceChildren(
      h("h3", { id: "sheet-title" }, t("Pay this writer")),
      h("p", {}, t("The reward goes straight from your wallet to the writer of this caption. This cannot be undone.")),
      h("p", { className: "caption" }, amount),
      h("p", { className: "small muted" }, t("Writer’s account")),
      h("p", { className: "mono" }, prepared.tx.to),
      h("p", { className: "small muted" }, t("A test run of this transaction passed. Your wallet will show the network fee.")),
      h("div", { className: "row" }, button(t("Continue in wallet"), () => { answer = true; closeSheet(sheet); }, true), button(t("Cancel"), () => closeSheet(sheet))),
    );
    openSheet(sheet, document.activeElement);
  });
}
async function sign(btn, request, amount) {
  if (needWallet(btn)) return;
  const receipt = await run(btn, t("Checking the transaction"), (state) => transact(request, me, review(amount), state));
  if (!receipt) return;
  say(t("Confirmed on chain."));
  await render();
  spark($(".status", view) ?? title);
}
// Free steps that the server records. They need a signed-in account but no transaction.
async function record(btn, label, request, done) {
  if (needWallet(btn)) return;
  if (!(await run(btn, label, () => api("/api/act", { method: "POST", body: request })))) return;
  say(done);
  await render();
  spark($(".status", view) ?? title);
}

// ---- Shared pieces ---------------------------------------------------------

const picture = (job, cls) => (job.image ? h("img", { src: job.image, alt: t("Picture for “{title}”", { title: job.title }), className: cls ?? "", loading: "lazy" }) : h("div", { className: cls ?? "thumb" }));
const jobRow = (job) => h("a", { className: "job", href: `/app/claim/${job.id}` },
  picture(job),
  h("div", {}, h("h3", {}, job.title), h("p", { className: "small muted" }, tn(job.captions.length, "{reward} reward, {n} caption", t("{reward} reward, {n} captions"), { reward: money(job) }) + (job.deadline ? t(", closes {date}", { date: when(job.deadline) }) : ""))),
  badge(job.status));
const jobList = (jobs, empty) => (jobs.length ? h("div", { className: "jobs" }, jobs.map(jobRow)) : h("p", { className: "muted" }, empty));
const figures = (rows) => h("dl", { className: "figures" }, rows.map(([label, value]) => h("div", {}, h("dt", {}, label), h("dd", {}, String(value)))));
const receiptLabel = { payWriter: "Writer paid" };
const receiptTable = (rows) => h("div", { className: "scroll" }, h("table", {},
  h("thead", {}, h("tr", {}, [t("Event"), t("For"), t("Amount"), t("When"), t("Transaction")].map((t) => h("th", { scope: "col" }, t)))),
  h("tbody", {}, rows.map((r) => h("tr", {},
    h("td", {}, t(receiptLabel[r.kind])),
    h("td", {}, r.title),
    h("td", {}, money(r)),
    h("td", {}, when(r.at)),
    h("td", { className: "mono" }, r.link ? h("a", { href: r.link, target: "_blank", rel: "noopener noreferrer" }, short(r.hash)) : r.hash))))));
let openTab = 0;
function tabbed(items) {
  const panel = h("div", { role: "tabpanel", tabIndex: 0, id: "panel", className: "stack" });
  const list = h("div", { className: "tabs", role: "tablist" }, items.map(([name], i) =>
    h("button", { role: "tab", type: "button", id: `tab-${i}`, "aria-controls": "panel", "data-tab": String(i) }, name)));
  tabs(list, (i, direction) => {
    openTab = Number(i);
    panel.setAttribute("aria-labelledby", `tab-${i}`);
    const fill = () => panel.replaceChildren(items[i][1]());
    if (direction) morph([panel], fill, { from: $(`#tab-${i}`, list), time: 0.65 });
    else fill();
  }, openTab);
  return h("div", { className: "stack" }, list, panel);
}

// ---- Pages -----------------------------------------------------------------

async function overview() {
  const [{ jobs }, s, { receipts }] = await Promise.all([api("/api/jobs"), api("/api/stats"), api("/api/receipts")]);
  const own = jobs.filter((j) => j.mine || j.claimed);
  return [
    figures([[t("Open jobs"), s.open], [t("Captions sent"), s.captions], [t("Receipts"), s.receipts]]),
    tabbed([
      [t("Open jobs"), () => jobList(jobs.filter((j) => j.status === "open"), t("No job is open right now. Post a picture to start one."))],
      [t("My jobs"), () => jobList(own, me ? t("You have not posted or taken a job yet.") : t("Connect a wallet to see jobs you posted or took."))],
    ]),
    h("h3", {}, t("Last receipt")),
    receipts.length ? receiptTable(receipts.slice(0, 1)) : h("p", { className: "muted" }, t("Nothing has been signed yet.")),
  ];
}

async function claim(id) {
  if (id) return jobPage(id);
  const { jobs } = await api("/api/jobs");
  return [
    h("p", { className: "narrow" }, t("Take a job, look at the picture, and send one line. You can rewrite it until the job closes.")),
    jobList(jobs.filter((j) => j.status === "open"), t("No job is open right now.")),
    h("div", { className: "row" }, link("/app/launch", t("Post a picture"))),
  ];
}

async function jobPage(id) {
  const job = await api(`/api/jobs/${encodeURIComponent(id)}`);
  const act = [];
  if (job.mine && job.status === "draft") {
    act.push(h("p", {}, t("Only you can see this job. Opening it is free. You pay the reward from your wallet when you pick a caption.")),
      button(t("Open this job"), (e) => record(e.currentTarget, t("Opening the job"), { kind: "openJob", jobId: id }, t("Your job is open.")), true));
  }
  if (job.mine && job.status === "ended") {
    act.push(h("p", {}, t("The deadline has passed. Pick a caption and pay its writer, or close the job. Everyone will see that a closed job paid nobody.")),
      button(t("Close without paying"), (e) => record(e.currentTarget, t("Closing the job"), { kind: "closeJob", jobId: id }, t("The job is closed."))));
  }
  if (!job.mine && job.status === "open") {
    if (!job.claimed) {
      act.push(button(t("Take this job"), async (e) => {
        if (needWallet(e.currentTarget)) return;
        if (await run(e.currentTarget, t("Taking the job"), () => api(`/api/jobs/${id}/claim`, { method: "POST" }))) render();
      }, true));
    } else {
      const box = h("textarea", { id: "line", maxLength: 180, required: true, value: job.captions.find((c) => c.mine)?.text ?? "" });
      const left = h("p", { className: "small muted" });
      const count = () => { left.textContent = t("{n} characters left", { n: 180 - box.value.length }); };
      box.addEventListener("input", count);
      count();
      act.push(h("form", {
        className: "stack",
        onsubmit: async (e) => {
          e.preventDefault();
          if (await run(e.submitter ?? $("button", e.currentTarget), t("Sending"), () => api(`/api/jobs/${id}/captions`, { method: "POST", body: { text: box.value } }))) {
            say(t("Your caption is saved."));
            render();
          }
        },
      }, field(t("Your caption"), box), left, h("button", { className: "btn main", type: "submit" }, t("Send caption"))));
    }
  }
  const canPick = job.mine && ["open", "ended"].includes(job.status);
  return [h("div", { className: "two" },
    h("div", { className: "stack" }, job.image ? picture(job, "full") : h("p", { className: "panel muted" }, t("The picture for this job was removed."))),
    h("div", { className: "stack" },
      badge(job.status), h("h2", {}, job.title),
      h("p", {}, `${t("{reward} reward.", { reward: money(job) })} ${job.deadline ? t("Closes {date}.", { date: when(job.deadline) }) : tn(job.days, "Runs for {n} day once opened.", "Runs for {n} days once opened.")}`),
      h("p", { className: "small muted" }, t("Posted by {who}", { who: short(job.creator) })),
      act,
      h("div", { className: "row" },
        h("button", { className: "link small", type: "button", onclick: (e) => reportSheet(job, e.currentTarget) }, t("Report this picture")),
        job.mine && job.image && h("button", {
          className: "link small", type: "button",
          onclick: async (e) => {
            if (e.currentTarget.dataset.sure !== "1") { e.currentTarget.dataset.sure = "1"; swapText(e.currentTarget, t("Remove it for good?")); return; }
            if (!(await run(e.currentTarget, t("Removing"), () => api(`/api/jobs/${id}`, { method: "DELETE" })))) return;
            if (job.status === "draft") go("/app");
            else render();
          },
        }, job.status === "draft" ? t("Delete this job") : t("Remove the picture"))))),
    h("section", {}, h("h3", {}, t("Captions")),
      job.captions.length ? job.captions.map((c) => h("div", { className: "entry" },
        h("p", { className: "caption" }, c.text),
        h("p", { className: "small muted" }, short(c.writer) + (c.mine ? t(" (you)") : "") + (c.won ? t(", picked and paid") : "")),
        canPick && button(t("Pick this line"), (e) => sign(e.currentTarget, { kind: "payWriter", jobId: id, captionId: c.id }, money(job)))))
        : h("p", { className: "muted" }, t("No captions yet.")))];
}

function reportSheet(job, trigger) {
  const reason = h("textarea", { id: "reason", maxLength: 300, required: true });
  sheetBody.replaceChildren(h("form", {
    className: "stack",
    onsubmit: async (e) => {
      e.preventDefault();
      if (!(await run($("button", e.currentTarget), t("Sending"), () => api("/api/report", { method: "POST", body: { jobId: job.id, reason: reason.value } })))) return;
      await closeSheet(sheet);
      say(t("Report sent. A person will review it."));
    },
  }, h("h3", { id: "sheet-title" }, t("Report this picture")), field(t("What is wrong with it?"), reason),
  h("div", { className: "row" }, h("button", { className: "btn main", type: "submit" }, t("Send report")), button(t("Cancel"), () => closeSheet(sheet)))));
  openSheet(sheet, trigger);
}

let openSquare = null;
async function grid() {
  const intro = h("p", { className: "narrow" }, t("Sunday’s page is cut into squares. Claim one open square for free, then write up to 60 characters in it."));
  const data = await api("/api/grid").catch((err) => err);
  if (data instanceof Error) return [intro, notice(data.message), h("div", { className: "row" }, button(t("Try again"), () => render()))];
  const detail = h("div", { className: "panel", "aria-live": "polite" }, h("p", { className: "muted" }, t("Choose a square to see who holds it.")));
  const cells = data.squares.map((s) => h("button", {
    type: "button", className: `sq${s.owner ? " held" : ""}`, "aria-pressed": "false",
    "aria-label": t(!s.owner ? t("Square {n}, open") : s.line ? t("Square {n}, held: {line}") : t("Square {n}, held"), { n: s.square, line: s.line }),
    onclick: (e) => {
      cells.forEach((c) => c.setAttribute("aria-pressed", String(c === e.currentTarget)));
      choose(s, e.currentTarget);
    },
  }, s.line ?? ""));
  const choose = (s, cell) => {
    openSquare = s.square;
    const parts = [h("h3", {}, t("Square {n}", { n: s.square }))];
    if (!s.owner) {
      parts.push(h("p", {}, t("This square is open.")), button(t("Claim this square"), (e) => record(e.currentTarget, t("Claiming the square"), { kind: "claimSquare", square: s.square }, t("The square is yours. Write its line.")), true));
    } else if (s.mine) {
      const input = h("input", { id: "square-line", maxLength: 60, required: true, value: s.line ?? "" });
      parts.push(h("form", {
        className: "stack",
        onsubmit: async (e) => {
          e.preventDefault();
          if (await run($("button", e.currentTarget), t("Saving"), () => api(`/api/grid/${s.square}/line`, { method: "POST", body: { text: input.value } }))) { say(t("Your line is on the page.")); render(); }
        },
      }, field(t("The line in your square"), input), h("button", { className: "btn main", type: "submit" }, t("Save line"))));
    } else {
      parts.push(s.line && h("p", { className: "caption" }, s.line), h("p", { className: "mono" }, s.owner));
    }
    const fill = () => detail.replaceChildren(...parts.filter(Boolean));
    if (cell) morph([detail], fill, { from: cell, time: 0.65 });
    else fill();
  };
  const again = data.squares.findIndex((s) => s.square === openSquare);
  if (again >= 0) { cells[again].setAttribute("aria-pressed", "true"); choose(data.squares[again]); }
  const board = h("div", { className: "squares pick" }, cells);
  board.style.setProperty("--cols", data.columns);
  return [intro, h("div", { className: "scroll" }, board),
    h("p", { className: "small muted" }, t("Updated {date}.", { date: when(data.updated) })), detail];
}

// Re-encoding in the browser applies the camera rotation before metadata is removed.
async function preparePicture(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error(t("Use a JPEG, PNG or WebP picture."));
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error(t("This picture could not be read.")); });
  const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(bitmap.width * scale), height: Math.round(bitmap.height * scale) });
  const c = canvas.getContext("2d");
  c.fillStyle = "#fff";
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise((r) => canvas.toBlob(r, "image/jpeg", 0.88));
  if (!blob || blob.size > 5 * 1024 * 1024) throw new Error(t("This picture is larger than 5 MB. Try a smaller one."));
  return blob;
}

async function launch() {
  const { symbol } = await site();
  const file = h("input", { id: "file", type: "file", accept: "image/jpeg,image/png,image/webp", required: true });
  const name = h("input", { id: "name", minLength: 3, maxLength: 80, required: true, autocomplete: "off" });
  const reward = h("input", { id: "reward", inputMode: "decimal", required: true, pattern: "\\d+(\\.\\d+)?", autocomplete: "off" });
  const days = h("select", { id: "days" }, [1, 3, 7, 14, 30].map((d) => h("option", { value: d, selected: d === 7 }, tn(d, "{n} day", t("{n} days")))));
  const rights = h("input", { id: "rights", type: "checkbox", required: true });
  const preview = h("img", { className: "full", alt: t("Preview of your picture"), hidden: true });
  let url;
  const drop = () => { if (url) URL.revokeObjectURL(url); url = null; };
  leave = drop;
  file.addEventListener("change", () => {
    drop();
    preview.hidden = !file.files[0];
    if (!file.files[0]) return;
    url = URL.createObjectURL(file.files[0]);
    preview.src = url;
    slide(preview, 1);
  });
  return [h("p", { className: "narrow" }, t("Add a picture and a reward. You check the job, then open it to writers. The reward stays in your wallet until you pick a caption and pay.")),
    h("div", { className: "two" }, h("form", {
      className: "stack",
      onsubmit: async (e) => {
        e.preventDefault();
        const btn = $('button[type="submit"]', e.currentTarget);
        if (needWallet(btn)) return;
        const job = await run(btn, t("Preparing the picture"), async (state) => {
          const raw = await preparePicture(file.files[0]);
          state(t("Uploading"));
          const { id } = await api("/api/uploads", { method: "POST", raw });
          return api("/api/jobs", { method: "POST", body: { title: name.value, reward: reward.value.trim(), days: Number(days.value), imageId: id, rights: rights.checked } });
        });
        if (job) go(`/app/claim/${job.id}`);
      },
    },
    field(t("Picture"), file, t("JPEG, PNG or WebP. Location and camera data are removed.")),
    field(t("Title"), name, t("Tell writers what the picture is for.")),
    field(symbol ? t("Reward in {symbol}", { symbol }) : t("Reward"), reward),
    field(t("Open for"), days),
    h("label", { className: "check" }, rights, t("I own this picture or have permission to publish it.")),
    h("div", { className: "row" }, h("button", { className: "btn main", type: "submit" }, t("Create job")))), preview)];
}

async function plug() {
  const { jobs } = await api("/api/jobs");
  const list = jobs.filter((j) => j.status !== "draft");
  const intro = h("p", { className: "narrow" }, t("Show a job on another site. The embed updates itself, and the read endpoint returns the same facts as JSON."));
  const endpoint = `${location.origin}/api/v1/jobs`;
  const block = (label, value) => h("div", { className: "panel" }, h("h3", {}, label), h("p", { className: "mono" }, value), h("div", { className: "row" }, button(t("Copy"), (e) => copy(value, e.currentTarget))));
  if (!list.length) return [intro, h("p", { className: "muted" }, t("An embed needs an open job, and there is none yet.")), block(t("Read endpoint"), endpoint)];
  const out = h("div", { className: "stack" });
  const select = h("select", { id: "job", onchange: () => fill(true) }, list.map((j) => h("option", { value: j.id }, j.title)));
  const fill = (animate) => {
    const id = select.value;
    const put = () => out.replaceChildren(
      block(t("Embed code"), `<script async src="${location.origin}/embed.js" data-job="${id}"></script>`),
      block(t("Read endpoint"), `${endpoint}/${id}`),
      h("p", {}, h("a", { href: `/embed/${id}`, target: "_blank" }, t("Preview the embed"))));
    if (animate) morph([out], put, { from: select.parentElement, time: 0.65 });
    else put();
  };
  fill(false);
  return [intro, field(t("Job"), select), out];
}

async function receipts() {
  const { receipts: rows } = await api("/api/receipts");
  return [h("p", { className: "narrow" }, t("Every row is a confirmed payment to a writer that was prepared on OSTVELLE.")),
    rows.length ? receiptTable(rows) : h("p", { className: "muted" }, t("Nothing has been signed yet."))];
}

async function stats() {
  const s = await api("/api/stats");
  return [
    figures([[t("Jobs opened"), s.jobs], [t("Captions sent"), s.captions], [t("Jobs paid"), s.paidJobs], [s.symbol ? t("Rewards paid in {symbol}", { symbol: s.symbol }) : t("Rewards paid"), s.paid]]),
    h("div", { className: "prose" }, h("h3", {}, t("How these are counted")),
      h("p", {}, t("Jobs paid and rewards paid come from the confirmed transactions in Receipts. Jobs opened and captions sent come from our server, with one current line per writer on each job.")),
      h("p", {}, t("Activity on the shared SliceClaim and AnswerEscrow contracts is not counted here.")),
      h("p", { className: "muted" }, t("Updated {date}.", { date: when(s.updated) })))];
}

function disclosures() {
  const part = (name, ...text) => [h("h3", {}, t(name)), ...text.map((line) => h("p", {}, line))];
  return [h("div", { className: "prose" },
    part("What is on chain", t("Paying a writer is a transaction on Robinhood Chain (4663). The reward goes straight from the wallet of the person who posted the job to the writer.")),
    part("What is on our server", t("Pictures, titles, captions, job status, who holds each square and what it says, and reports are stored on our server. Opening, taking or closing a job and claiming a square are free and are not transactions.")),
    part("Rewards are not locked", t("No contract holds the reward while a job is open. The person who posted it promises to pay, and may not. Look at the reward as an offer until the payment appears in Receipts.")),
    part("Shared contracts", t("SliceClaim and AnswerEscrow are existing contracts that OSTVELLE did not deploy. AnswerEscrow can only pass funds to SliceClaim, so neither can hold, pay or refund a caption reward. We read their public state and show it on Contracts. Never send funds to either address, because they cannot be returned.")),
    part("What can go wrong", t("A payment cannot be reversed. Whoever posted a job decides which caption wins, and may pick none. If they pick none, they can close the job after the deadline and nobody is paid. Rewards can lose value.")),
    part("Pictures and captions", t("Post only pictures you own or have permission to publish. Everyone can see your captions and the account that wrote them.")),
    part("Moderation", t("Anyone can report a picture. A person reviews each report and may remove the picture. Removing it does not pay anyone.")),
    part("Ask", t("Ask is an AI model that reads the docs. It can be wrong. Your question is sent to the model’s provider, so leave out private details.")))];
}

async function contracts() {
  const { slots, rails, chain } = await api("/api/site");
  const live = rails ? await api("/api/contracts").catch(() => null) : null;
  const facts = (key) => {
    const c = live?.contracts[key];
    return h("p", { className: "small muted" }, c
      ? [t(c.deployed ? t("Live on {chain}.") : t("No contract found on {chain}."), { chain: chain.name }),
        tn(c.receipts, "Balance {balance}, {n} contract receipt.", t("Balance {balance}, {n} contract receipts."), { balance: `${c.balance.replace(/(\.\d{6})\d+$/, "$1")} ${c.symbol}` }),
        t(live.stale ? t("Last read {date}.") : t("Read {date}."), { date: when(live.updated) })].join(" ")
      : t("The network did not answer, so live details are missing."));
  };
  const row = (name, value, empty = t(HIDDEN), extra = null) => h("div", { className: "panel" }, h("h3", {}, name),
    h("p", { className: value ? "mono" : "muted" }, value ?? empty),
    value && extra,
    value && h("div", { className: "row" }, button(t("Copy address"), (e) => copy(value, e.currentTarget)),
      chain.explorer && h("a", { className: "btn", href: `${chain.explorer.replace(/\/$/, "")}/address/${value}`, target: "_blank", rel: "noopener noreferrer" }, t("View on explorer"))));
  const railEmpty = t("This address is not available right now. Do not accept one from anywhere else.");
  return [
    notice(t("Copies appear quickly. An address is official only if it is on this page. Check every character, and ignore addresses sent in messages or replies.")),
    row("SliceClaim", rails?.sliceClaim, railEmpty, facts("sliceClaim")), row("AnswerEscrow", rails?.answerEscrow, railEmpty, facts("answerEscrow")),
    h("p", { className: "narrow" }, t("These two are shared contracts that OSTVELLE reads. They do not hold caption rewards. Do not send funds to them.")),
    row(t("OSTVELLE contract"), slots.ca),
    h("dl", { className: "slots" }, [[t("Ticker"), "ticker"], ["X", "x"], ["GitHub", "github"]].map(([label, key]) =>
      h("div", {}, h("dt", {}, label), h("dd", {}, slots[key] && key !== "ticker" ? h("a", { href: slots[key], target: "_blank", rel: "noopener noreferrer" }, slots[key]) : slots[key] ?? t(HIDDEN))))),
    h("p", { className: "small muted" }, t("When you pay a writer, the review step and your wallet both show the writer’s account before you sign.")),
  ];
}

// ---- Router ----------------------------------------------------------------

const PAGES = {
  "": ["Overview", overview], claim: ["Claim", claim], grid: ["The Grid", grid], launch: ["Launch", launch], plug: ["Plug", plug],
  receipts: ["Receipts", receipts], stats: ["Stats", stats], disclosures: ["Disclosures", disclosures], contracts: ["Contracts", contracts],
};
// Each page has a drawing, set in the letters of its own name.
const EMBLEMS = { "": "burst", claim: "quote", grid: "squares", launch: "frame", plug: "plug", receipts: "slip", stats: "tally", disclosures: "eye", contracts: "chain" };
function showEmblem() {
  const [, , key = ""] = location.pathname.replace(/\/$/, "").split("/");
  stage?.show($("#emblem"), Object.hasOwn(EMBLEMS, key) ? EMBLEMS[key] : "lost", title.textContent);
}
// The page at the current address: its name, and its content once loaded.
function route() {
  const [, , key = "", id] = location.pathname.replace(/\/$/, "").split("/");
  const [name, load] = (Object.hasOwn(PAGES, key) && PAGES[key]) || ["Page not found", () => [h("p", {}, t("There is nothing at this address.")), h("div", { className: "row" }, link("/app", t("Go to Overview"), true))]];
  const content = () => Promise.resolve().then(() => load(id)).catch((err) => [notice(err.message), h("div", { className: "row" }, button(t("Try again"), () => render()))])
    .then(async (list) => {
      const parts = list.flat(Infinity).filter(Boolean);
      // Letters can only fly in a font that has arrived.
      if (["zh", "ko", "ja"].includes(current())) await fontsFor(parts.map((el) => el.textContent).join(""), current(), 900);
      return parts;
    });
  return { key, name: t(name), content };
}
let turn = 0;
let opened = null;
async function render({ from, focus } = {}) {
  const mine = ++turn;
  const { key, name, content } = route();
  leave();
  leave = () => {};
  if (opened !== location.pathname) { openTab = 0; openSquare = null; opened = location.pathname; }
  for (const a of document.querySelectorAll(".menu a, .bottom a, .more-list a")) {
    const on = a.pathname === `/app${key ? `/${key}` : ""}`;
    if (on) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  }
  // On a phone, pages inside the More sheet mark the More button as current.
  if ($(".more-list a[aria-current]")) $("#more-open").setAttribute("aria-current", "true");
  else $("#more-open").removeAttribute("aria-current");
  for (const place of markers) place();
  document.title = `${name} | OSTVELLE`;
  if (focus) { title.focus({ preventScroll: true }); scrollTo({ top: 0, behavior: "instant" }); }
  // The letters of the pressed label, and of the old title, become the new title.
  if (title.textContent !== name) morph([title], () => { title.textContent = name; }, { from, time: 0.7 });
  showEmblem();
  const slow = setTimeout(() => {
    if (mine !== turn) return;
    const p = h("p", { className: "muted" });
    busy(p, t("Loading"));
    view.replaceChildren(p);
  }, 450);
  const parts = await content();
  clearTimeout(slow);
  if (mine !== turn) return;
  await swapPage(view, () => { if (mine === turn) view.replaceChildren(...parts); });
  if (mine === turn) assembleOnView(stage, view, ".squares");
}

// Another language: the page is built again beside the old one, then swapped in the
// same movement as the rest. What was typed, ticked or attached is carried over.
onLang(async () => {
  const mine = ++turn;
  const { name, content } = route();
  const stop = leave;
  leave = () => {};
  const parts = await content();
  return () => {
    title.textContent = name;
    document.title = `${name} | OSTVELLE`;
    setText(walletButton, me ? short(me) : t("Connect wallet"));
    setTheme(document.documentElement.dataset.theme);
    if (mine === turn) {
      const old = new Map([...view.querySelectorAll("input[id], textarea[id], select[id]")].map((el) => [el.id, el]));
      stop();
      view.replaceChildren(...parts);
      for (const el of view.querySelectorAll("input[id], textarea[id], select[id]")) {
        const was = old.get(el.id);
        if (!was) continue;
        if (el.type === "file") el.files = was.files;
        else if (el.type === "checkbox") el.checked = was.checked;
        else el.value = was.value;
        el.dispatchEvent(new Event(el.matches("textarea, input:not([type=file], [type=checkbox])") ? "input" : "change"));
      }
    }
    for (const place of markers) place();
    showEmblem();
    stage?.relabel(menuLetters());
    requestAnimationFrame(() => { if (mine === turn) assembleOnView(stage, view, ".squares"); });
  };
});
function go(path, from) {
  history.pushState(null, "", path);
  return render({ from, focus: true });
}
document.addEventListener("click", async (e) => {
  const a = e.target.closest("a[href]");
  if (!a || a.target || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  if (a.origin !== location.origin || !/^\/app(\/|$)/.test(a.pathname)) return;
  e.preventDefault();
  if ($("#more").open) await closeSheet($("#more"));
  // A label inside the closed sheet has no position, so its letters fly from the More button.
  if (a.pathname !== location.pathname) go(a.pathname, a.closest("#more") ? $("#more-open") : a);
});
addEventListener("popstate", () => render({ focus: true }));

// ---- Controls ---------------------------------------------------------------

const switches = document.querySelectorAll("[data-theme-switch]");
function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  for (const s of switches) {
    s.setAttribute("aria-checked", String(theme === "night"));
    s.setAttribute("aria-label", t("Night colours"));
    setText($("span", s), theme === "night" ? t("Night") : t("Day"));
  }
}
setTheme(document.documentElement.dataset.theme);
for (const s of switches) {
  s.addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "night" ? "day" : "night";
    try { localStorage.setItem("ov-theme", next); } catch { /* private mode */ }
    const r = s.getBoundingClientRect();
    const sheetOpen = s.closest("dialog");
    // The change of light spreads from the switch and shakes every letter it passes.
    morph(sheetOpen ? [sheetOpen] : [$(".side"), $(".bar"), $(".page")], () => setTheme(next), { origin: [r.left + 20, r.top + r.height / 2], time: 1 });
    stage?.sky.ripple(r.left + 20, r.top + r.height / 2, 420);
  });
}
$("#more-open").addEventListener("click", (e) => openSheet($("#more"), e.currentTarget));

const askBox = $("#ask");
$("#ask-open").addEventListener("click", (e) => openSheet(askBox, e.currentTarget));
$("#ask-close").addEventListener("click", () => closeSheet(askBox));
$("#ask-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const answer = $("#answer");
  const reply = await run($('button[type="submit"]', e.currentTarget), t("Asking"), () => api("/api/ask", { method: "POST", body: { question: $("#question").value, lang: current() } })
    .catch((err) => ({ answer: err.message })));
  morph([answer], () => { answer.classList.remove("muted"); answer.textContent = translate(reply.answer); });
});

// ---- Start -------------------------------------------------------------------

const menuLetters = () => [...document.querySelectorAll(".menu a")].map((a) => a.textContent).join("").replace(/\s/g, "");
createStage({ letters: menuLetters(), dust: innerWidth < 700 ? 22 : 64 })
  .then((it) => { stage = it; showEmblem(); assembleOnView(stage, view, ".squares"); });
watchSlots();
api("/api/session").then(({ address }) => { if (address) setAccount(address); }).catch(() => {}).finally(async () => {
  await render();
  // A transaction sent just before the page closed is picked up again here.
  for (const item of pending()) {
    settle(item).then(() => { say(t("A pending transaction is confirmed.")); render(); }).catch((err) => say(err.message, true));
  }
});
