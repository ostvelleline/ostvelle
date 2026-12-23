// Everything chain-specific comes from config/rails.json. SliceClaim and
// AnswerEscrow are only read. Neither can hold or refund a caption reward.
import { encodeCall, isAddress } from "./abi.mjs";

export class RailError extends Error {
  constructor(message, status = 503) {
    super(message);
    this.status = status;
  }
}

// An action is "server" (recorded here, no transaction) or a native transfer
// { to, value } whose fields are named below.
export const ACTIONS = ["openJob", "closeJob", "claimSquare", "payWriter"];
const FIELDS = { to: ["writer"], value: ["reward"] };

export function validateRails(config) {
  const problems = [];
  if (!config.rpc.length) problems.push("rpc is empty");
  for (const name of ["sliceClaim", "answerEscrow"]) {
    if (!isAddress(config.contracts[name])) problems.push(`contracts.${name} has no valid address`);
  }
  for (const name of ACTIONS) {
    const action = config.actions[name];
    if (action === "server") continue;
    if (!action) problems.push(`actions.${name} is not set`);
    else for (const key of ["to", "value"]) {
      if (!FIELDS[key].includes(action[key])) problems.push(`actions.${name}: unknown ${key} "${action[key]}"`);
    }
  }
  if (!config.reads.receiptCount) problems.push("reads.receiptCount is not set");
  if (!(config.grid.columns > 0 && config.grid.rows > 0)) problems.push("grid size is not set");
  return problems;
}

export function createRail(config) {
  const cache = new Map();
  let chainChecked = false;

  async function send(url, body) {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`RPC returned ${res.status}`);
    return res.json();
  }

  async function rawRpc(calls) {
    if (!config.rpc.length) throw new RailError("The network connection is not available right now.");
    const body = calls.map(([method, params], id) => ({ jsonrpc: "2.0", id, method, params }));
    for (const url of config.rpc) {
      try {
        const reply = await send(url, body.length === 1 ? body[0] : body);
        const list = Array.isArray(reply) ? reply : [reply];
        if (list.length !== body.length) throw new Error("Incomplete RPC batch");
        return body.map(({ id }) => {
          const item = list.find((r) => r.id === id);
          if (!item) throw new Error("Missing RPC reply");
          return item;
        });
      } catch {
        // Try the next endpoint; the URL stays out of logs because it may hold a key.
      }
    }
    throw new RailError("The network did not answer. Try again in a minute.");
  }

  async function rpc(method, params = []) {
    const [reply] = await rawRpc([[method, params]]);
    if (/insufficient funds/i.test(reply.error?.message ?? "")) throw new RailError("Your wallet does not hold enough to cover this payment.", 422);
    if (reply.error) throw new RailError(reply.error.message || "The network rejected the request.", 422);
    return reply.result;
  }

  async function requireChain() {
    if (chainChecked) return;
    if (Number(await rpc("eth_chainId")) !== config.chainId) throw new RailError("The network connection is on the wrong chain.");
    chainChecked = true;
  }

  async function cached(key, ttl, load) {
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < ttl) return hit;
    try {
      const fresh = { value: await load(), at: Date.now(), stale: false };
      cache.set(key, fresh);
      return fresh;
    } catch (err) {
      if (hit) return { ...hit, stale: true };
      throw err;
    }
  }

  const pick = (fields, name) => {
    const value = fields[name];
    if (value === undefined || value === null) throw new RailError(`Missing value for this transaction: ${name}`, 422);
    return value;
  };

  return {
    config,
    problems: validateRails(config),

    async blockNumber() {
      return cached("block", 10_000, async () => {
        await requireChain();
        return Number(await rpc("eth_blockNumber"));
      });
    },

    onServer: (kind) => config.actions[kind] === "server",

    async prepare(kind, fields) {
      const action = config.actions[kind];
      if (!action || action === "server") throw new RailError("This action does not need a transaction.", 400);
      await requireChain();
      const tx = {
        from: fields.account, to: pick(fields, action.to), data: "0x",
        value: "0x" + BigInt(pick(fields, action.value)).toString(16),
      };
      await rpc("eth_call", [tx, "latest"]);
      // Plain transfers look alike, so an older payment must not count as this one.
      const nonce = Number(await rpc("eth_getTransactionCount", [fields.account, "latest"]));
      return { tx, nonce };
    },

    async contracts() {
      return cached("contracts", 30_000, async () => {
        await requireChain();
        const names = ["sliceClaim", "answerEscrow"];
        const replies = await rawRpc(names.flatMap((name) => {
          const to = config.contracts[name];
          return [["eth_getCode", [to, "latest"]], ["eth_getBalance", [to, "latest"]],
            ["eth_call", [{ to, data: encodeCall(config.reads.receiptCount, []) }, "latest"]]];
        }));
        if (replies.some((r) => r.error || !r.result)) throw new RailError("The contracts could not be read right now.");
        return Object.fromEntries(names.map((name, i) => {
          const [code, balance, count] = replies.slice(i * 3, i * 3 + 3).map((r) => r.result);
          return [name, { deployed: code.length > 2, balance: BigInt(balance).toString(), receipts: BigInt(count).toString() }];
        }));
      });
    },

    async receipt(hash) {
      await requireChain();
      return rpc("eth_getTransactionReceipt", [hash]);
    },

    // True only if the mined transaction is exactly the one this server prepared.
    async matches(hash, prepared) {
      const tx = await rpc("eth_getTransactionByHash", [hash]);
      return Boolean(tx)
        && Number(tx.nonce) >= prepared.nonce
        && tx.from.toLowerCase() === prepared.tx.from.toLowerCase()
        && tx.to?.toLowerCase() === prepared.tx.to.toLowerCase()
        && tx.input.toLowerCase() === prepared.tx.data.toLowerCase()
        && BigInt(tx.value) === BigInt(prepared.tx.value);
    },
  };
}
