import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { checksum, decodeEvent, encodeCall, keccak256, selector, topic } from "../lib/abi.mjs";
import { BASE, multiply, pointToAddress, recoverAddress } from "../lib/signature.mjs";
import { cleanImage } from "../lib/image.mjs";
import { createRail, validateRails } from "../lib/rail.mjs";
import { addressOf, sign } from "./signer.mjs";
import { startServer } from "./server-host.mjs";

test("keccak and selectors match published values", () => {
  assert.equal(keccak256("").toString("hex"), "c5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470");
  assert.equal(selector("transfer(address to, uint256 amount)"), "a9059cbb");
  assert.equal(topic("Transfer(address indexed from, address indexed to, uint256 value)"), "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef");
  assert.equal(checksum("0x5aaeb6053f3e94c9b9a09f33669435e7ef1beaed"), "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed");
});

test("calldata layout for static and dynamic arguments", () => {
  const data = encodeCall("f(uint256,string)", [5, "abc"]);
  const words = data.slice(10).match(/.{64}/g);
  assert.deepEqual(words.slice(0, 3).map((w) => BigInt("0x" + w)), [5n, 64n, 3n]);
  assert.equal(words[3], "616263".padEnd(64, "0"));
  assert.throws(() => encodeCall("f(uint8)", [256]));
  assert.throws(() => encodeCall("f(uint256[])", [[1]]));
});

test("events decode indexed and plain fields", () => {
  const sig = "Opened(uint256 indexed jobId, uint256 reward)";
  const w = (n) => n.toString(16).padStart(64, "0");
  assert.deepEqual(decodeEvent(sig, { topics: [topic(sig), "0x" + w(7)], data: "0x" + w(9) }), { jobId: "7", reward: "9" });
});

test("signer recovery", () => {
  assert.equal(pointToAddress(multiply(BASE, 1n)), "0x7E5F4552091A69125d5DfCb7b8C2659029395Bdf");
  assert.equal(recoverAddress("hello", sign("hello", 1n)), addressOf(1n));
  assert.notEqual(recoverAddress("hullo", sign("hello", 1n)), addressOf(1n));
});

test("image metadata is removed and other files are refused", () => {
  const seg = (m, body) => Buffer.concat([Buffer.from([0xff, m, 0, body.length + 2]), Buffer.from(body)]);
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8]), seg(0xe0, "JFIF....."), seg(0xe1, "Exif-SECRET"), seg(0xda, "scan"), Buffer.from([1, 2, 0xff, 0, 3, 0xff, 0xd9]), Buffer.from("TRAILING")]);
  const out = cleanImage(jpeg);
  assert.equal(out.type, "image/jpeg");
  assert.ok(!out.data.includes("SECRET") && !out.data.includes("TRAILING") && out.data.includes("JFIF"));
  assert.equal(cleanImage(Buffer.from("<svg onload=alert(1)></svg>")), null);
});

test("rail configuration is complete", async () => {
  const config = JSON.parse(await readFile(new URL("../config/rails.json", import.meta.url), "utf8"));
  assert.equal(config.chainId, 4663);
  assert.deepEqual(validateRails(config), [], "Fill config/rails.json from the deployed ABI");
});

test("a payment counts only if it is the one prepared here", async (t) => {
  const config = JSON.parse(await readFile(new URL("../config/rails.json", import.meta.url), "utf8"));
  const [from, writer] = [addressOf(1n), addressOf(2n)];
  let mined;
  const answers = { eth_chainId: "0x1237", eth_call: "0x", eth_getTransactionCount: "0x5" };
  t.mock.method(globalThis, "fetch", async (url, { body }) => {
    const { id, method } = JSON.parse(body);
    return Response.json({ jsonrpc: "2.0", id, result: method === "eth_getTransactionByHash" ? mined : answers[method] });
  });
  const rail = createRail(config);
  const prepared = await rail.prepare("payWriter", { account: from, writer, reward: "1000" });
  assert.deepEqual(prepared.tx, { from, to: writer, data: "0x", value: "0x3e8" });
  const good = { from, to: writer, input: "0x", value: "0x3e8", nonce: "0x5" };
  for (const [change, expected] of [[{}, true], [{ nonce: "0x4" }, false], [{ value: "0x3e7" }, false], [{ to: from }, false], [{ from: writer }, false]]) {
    mined = { ...good, ...change };
    assert.equal(await rail.matches("0x1", prepared), expected, JSON.stringify(change));
  }
  await assert.rejects(rail.prepare("openJob", { account: from }));
});

test("jobs, squares and hidden launch values over HTTP", async () => {
  const host = await startServer();
  try {
    assert.equal((await fetch(host.url)).status, 503, "starts in maintenance");
    const admin = await host.admin();
    const site = await admin("/api/site");
    assert.equal(site.body.rails.sliceClaim, "0xbdfda35a9ad5d5187aa42ac162faa332f390fe39");
    assert.equal(site.body.rails.answerEscrow, "0xca2402fc4c50b1617d8d70c2cc495945ea5e2723");
    const secret = addressOf(9n);
    await admin("/api/admin/site", { slots: { ca: secret } });
    const hidden = await admin("/api/site");
    assert.equal(hidden.body.slots.ca, null);
    assert.ok(!JSON.stringify(hidden.body).includes(secret));

    const poster = await host.user(1n);
    const writer = await host.user(2n);
    const job = await host.job(poster, "A quiet lake");
    assert.equal((await writer(`/api/jobs/${job}/claim`, {})).status, 409, "a draft takes no writers");
    assert.equal((await writer("/api/act", { kind: "openJob", jobId: job })).status, 403);
    assert.equal((await poster("/api/act", { kind: "openJob", jobId: job })).status, 200);
    assert.equal((await poster("/api/act", { kind: "closeJob", jobId: job })).status, 409, "not before the deadline");
    assert.equal((await poster("/api/act", { kind: "payWriter", jobId: job })).status, 400, "a payment is never recorded without a transaction");
    assert.equal((await writer(`/api/jobs/${job}/claim`, {})).status, 200);
    assert.equal((await writer(`/api/jobs/${job}/captions`, { text: "We came for the quiet." })).body.captions.length, 1);

    assert.equal((await poster("/api/act", { kind: "claimSquare", square: 3 })).status, 200);
    assert.equal((await writer("/api/act", { kind: "claimSquare", square: 3 })).status, 409, "one owner per square");
    assert.equal((await poster("/api/act", { kind: "claimSquare", square: 4 })).status, 409, "one square per account");
    assert.equal((await writer("/api/grid/3/line", { text: "Mine" })).status, 403);
    assert.equal((await poster("/api/grid/3/line", { text: "Row us home" })).status, 200);
    const { body } = await poster("/api/grid");
    assert.equal(body.squares.length, 48);
    assert.deepEqual(body.squares[2], { square: 3, owner: addressOf(1n), mine: true, line: "Row us home" });
    assert.equal((await poster("/api/stats")).body.jobs, 1);
    assert.equal((await poster("/api/receipts")).body.receipts.length, 0);
  } finally {
    await host.stop();
  }
});

test("every public sentence exists in all four languages", async () => {
  const read = (file) => readFile(new URL(`../${file}`, import.meta.url), "utf8");
  const { default: book } = await import("../public/js/strings.js");
  const marks = (s) => [...s.matchAll(/\{\w+\}/g)].map(String).sort().join();
  for (const [key, forms] of Object.entries(book)) {
    assert.equal(forms.length, 3, key);
    for (const form of forms) assert.ok(form && marks(form) === marks(key), `${key} -> ${form}`);
  }
  const used = new Set();
  const string = '"((?:[^"\\\\\\n]|\\\\.)*)"';
  for (const file of ["app", "common", "home", "wallet", "motion", "embed-view", "langs", "closed"]) {
    const code = await read(`public/js/${file}.js`);
    for (const m of code.matchAll(new RegExp(`\\b(?:t|translate|part)\\((?:[^"()\`]*\\? )?${string}(?: : ${string})?`, "g"))) for (const s of m.slice(1)) if (s) used.add(s);
    for (const m of code.matchAll(new RegExp(`\\btn\\([^"]*${string}, ${string}`, "g"))) used.add(m[2]);
  }
  for (const m of (await read("public/js/app.js")).match(/const PAGES = \{[\s\S]*?\};/)[0].matchAll(/\["([^"]+)"/g)) used.add(m[1]);
  for (const m of (await read("public/js/scenes.js")).matchAll(/(?:line|alt): "([^"]+)"/g)) used.add(m[1]);
  for (const page of ["index", "app", "docs", "maintenance", "404", "embed"]) {
    const html = (await read(`public/${page}.html`)).replace(/<(script|style|code)[\s\S]*?<\/\1>/g, "<x>");
    for (const m of html.matchAll(/>([^<]+)</g)) used.add(m[1].replace(/\s+/g, " ").trim());
    for (const m of html.matchAll(/(?:aria-label|placeholder)="([^"]+)"/g)) used.add(m[1]);
  }
  const server = (await read("server.mjs")).split("const adminRoutes")[0];
  for (const m of server.matchAll(/fail\(\d+, "([^"]+)"/g)) used.add(m[1]);
  for (const m of (await read("lib/rail.mjs")).matchAll(/RailError\("([^"]+)"/g)) used.add(m[1]);
  const plain = new Set(["", "OSTVELLE", "X", "GitHub", "This action does not need a transaction.", "That key is not valid."]);
  assert.deepEqual([...used].filter((s) => !Object.hasOwn(book, s) && !plain.has(s)), []);
  assert.ok(used.size > 250, `only ${used.size} sentences were found`);
});

test("sign-in works with the message in each language", async () => {
  const host = await startServer();
  try {
    await host.admin();
    for (const [lang, word] of [["en", "Sign in"], ["zh", "登录"], ["ko", "로그인"], ["ja", "サインイン"], ["id", "Sign in"], ["constructor", "Sign in"]]) {
      const send = (route, body) => fetch(host.url + route, { method: "POST", headers: { "content-type": "application/json", cookie: host.adminJar.join("; ") }, body: JSON.stringify(body) }).then((r) => r.json());
      const { nonce, message } = await send("/api/nonce", { address: addressOf(5n), lang });
      assert.ok(message.includes(word), message);
      assert.equal((await send("/api/session", { nonce, signature: sign(message, 5n) })).address, addressOf(5n));
    }
  } finally { await host.stop(); }
});
