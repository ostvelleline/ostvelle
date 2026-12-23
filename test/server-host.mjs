// Starts the real server on a throwaway data folder and signs in test accounts.
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { addressOf, sign } from "./signer.mjs";

const PIXEL = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const freePort = () => new Promise((resolve) => {
  const s = createServer().listen(0, () => { const { port } = s.address(); s.close(() => resolve(port)); });
});

export async function startServer() {
  const dir = await mkdtemp(path.join(tmpdir(), "ostvelle-"));
  const port = await freePort();
  const token = "test-admin-key";
  const child = spawn(process.execPath, [fileURLToPath(new URL("../server.mjs", import.meta.url))], {
    env: { ...process.env, PORT: String(port), DATA_DIR: dir, ADMIN_TOKEN: token, ASK_BASE: "", ASK_KEY_FILE: "", ASK_MODELS: "", NODE_ENV: "test" },
    stdio: ["ignore", "pipe", "inherit"],
  });
  await new Promise((resolve, reject) => {
    child.stdout.once("data", resolve);
    child.once("exit", (code) => reject(new Error(`Server stopped with code ${code}`)));
  });
  const url = `http://localhost:${port}`;
  const client = (jar) => async (route, body, type = "application/json") => {
    const res = await fetch(url + route, {
      method: body === undefined ? "GET" : "POST",
      headers: { cookie: jar.join("; "), ...(body === undefined ? {} : { "content-type": type }) },
      body: body === undefined || Buffer.isBuffer(body) ? body : JSON.stringify(body),
    });
    for (const c of res.headers.getSetCookie()) jar.push(c.split(";")[0]);
    return { status: res.status, body: await res.json() };
  };
  // Maintenance stays on, so every client also carries the admin preview cookie.
  const adminJar = [];
  const admin = async () => {
    const call = client(adminJar);
    if (!adminJar.length) await call("/api/admin/login", { token });
    return call;
  };
  return {
    url, admin, adminJar, dir,
    async user(key) {
      await admin();
      const jar = [...adminJar];
      const call = client(jar);
      const { body } = await call("/api/nonce", { address: addressOf(key) });
      await call("/api/session", { nonce: body.nonce, signature: sign(body.message, key) });
      call.jar = jar;
      return call;
    },
    async job(call, title, image = PIXEL, reward = "0.01", days = 7) {
      const upload = await call("/api/uploads", image, "image/png");
      return (await call("/api/jobs", { title, reward, days, imageId: upload.body.id, rights: true })).body.id;
    },
    async stop() {
      const gone = new Promise((r) => child.once("exit", r));
      child.kill();
      await gone;
      await rm(dir, { recursive: true, force: true });
    },
  };
}
