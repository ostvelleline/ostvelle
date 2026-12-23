import { mkdir, readFile, rename, writeFile, unlink } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import path from "node:path";

const empty = () => ({
  secret: randomBytes(32).toString("hex"),
  site: {
    mode: "maintenance",
    slots: { ca: "", ticker: "", x: "", github: "" },
    revealed: { ca: false, ticker: false, x: false, github: false },
    showRails: true,
  },
  jobs: {},
  uploads: {},
  squares: {},
  prepared: {},
  receipts: [],
  reports: [],
  audit: [],
});

export async function openStore(dir) {
  const file = path.join(dir, "state.json");
  const media = path.join(dir, "media");
  await mkdir(media, { recursive: true });
  let state = empty();
  try {
    state = { ...state, ...JSON.parse(await readFile(file, "utf8")) };
  } catch (err) {
    // A damaged file must stop the server. Starting empty would overwrite real jobs.
    if (err.code !== "ENOENT") throw new Error(`Cannot read ${file}: ${err.message}`);
  }

  let queue = Promise.resolve();
  let lastError = null;
  const save = () => {
    const write = queue.then(async () => {
      const temp = `${file}.tmp`;
      await writeFile(temp, JSON.stringify(state), { mode: 0o600 });
      await rename(temp, file);
      lastError = null;
    });
    queue = write.catch((err) => { lastError = err; });
    return write;
  };
  await save();

  return {
    state,
    save,
    healthy: () => lastError === null,
    putMedia: (id, data) => writeFile(path.join(media, id), data, { mode: 0o600 }),
    getMedia: (id) => readFile(path.join(media, id)),
    dropMedia: (id) => unlink(path.join(media, id)).catch((err) => { if (err.code !== "ENOENT") throw err; }),
  };
}
