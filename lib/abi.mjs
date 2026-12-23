// Keccak-256 plus the flat subset of ABI encoding the two rails need.
// Arrays and tuples throw, so an unsupported signature fails at startup
// instead of producing calldata that is quietly wrong.

const MASK = (1n << 64n) - 1n;
const RC = [
  0x0000000000000001n, 0x0000000000008082n, 0x800000000000808an, 0x8000000080008000n,
  0x000000000000808bn, 0x0000000080000001n, 0x8000000080008081n, 0x8000000000008009n,
  0x000000000000008an, 0x0000000000000088n, 0x0000000080008009n, 0x000000008000000an,
  0x000000008000808bn, 0x800000000000008bn, 0x8000000000008089n, 0x8000000000008003n,
  0x8000000000008002n, 0x8000000000000080n, 0x000000000000800an, 0x800000008000000an,
  0x8000000080008081n, 0x8000000000008080n, 0x0000000080000001n, 0x8000000080008008n,
];
const ROT = [1, 3, 6, 10, 15, 21, 28, 36, 45, 55, 2, 14, 27, 41, 56, 8, 25, 43, 62, 18, 39, 61, 20, 44].map(BigInt);
const PIL = [10, 7, 11, 17, 18, 3, 5, 16, 8, 21, 24, 4, 15, 23, 19, 13, 12, 2, 20, 14, 22, 9, 6, 1];
const rotl = (x, n) => ((x << n) | (x >> (64n - n))) & MASK;

function permute(s) {
  const c = new Array(5);
  for (let round = 0; round < 24; round++) {
    for (let i = 0; i < 5; i++) c[i] = s[i] ^ s[i + 5] ^ s[i + 10] ^ s[i + 15] ^ s[i + 20];
    for (let i = 0; i < 5; i++) {
      const d = c[(i + 4) % 5] ^ rotl(c[(i + 1) % 5], 1n);
      for (let j = 0; j < 25; j += 5) s[j + i] ^= d;
    }
    let t = s[1];
    for (let i = 0; i < 24; i++) {
      const j = PIL[i];
      const next = s[j];
      s[j] = rotl(t, ROT[i]);
      t = next;
    }
    for (let j = 0; j < 25; j += 5) {
      const row = s.slice(j, j + 5);
      for (let i = 0; i < 5; i++) s[j + i] = row[i] ^ (~row[(i + 1) % 5] & MASK & row[(i + 2) % 5]);
    }
    s[0] ^= RC[round];
  }
}

export function keccak256(input) {
  const data = typeof input === "string" ? Buffer.from(input, "utf8") : Buffer.from(input);
  const rate = 136;
  const padded = Buffer.alloc((Math.floor(data.length / rate) + 1) * rate);
  data.copy(padded);
  padded[data.length] ^= 0x01;
  padded[padded.length - 1] ^= 0x80;
  const s = new Array(25).fill(0n);
  for (let off = 0; off < padded.length; off += rate) {
    for (let i = 0; i < rate / 8; i++) s[i] ^= padded.readBigUInt64LE(off + i * 8);
    permute(s);
  }
  const out = Buffer.alloc(32);
  for (let i = 0; i < 4; i++) out.writeBigUInt64LE(s[i], i * 8);
  return out;
}

export const isAddress = (v) => typeof v === "string" && /^0x[0-9a-fA-F]{40}$/.test(v);

export function checksum(address) {
  const a = address.slice(2).toLowerCase();
  const hash = keccak256(a).toString("hex");
  return "0x" + [...a].map((ch, i) => (parseInt(hash[i], 16) >= 8 ? ch.toUpperCase() : ch)).join("");
}

export function parseSignature(signature) {
  const m = /^\s*([A-Za-z_$][\w$]*)\s*\(([^()]*)\)\s*$/.exec(signature ?? "");
  if (!m) throw new Error(`Unsupported signature: ${signature}`);
  const params = m[2].trim() === "" ? [] : m[2].split(",").map((raw) => {
    const words = raw.trim().split(/\s+/);
    let type = words[0];
    if (type === "uint" || type === "int") type += "256";
    if (!/^(u?int\d{1,3}|address|bool|bytes([1-9]|[12]\d|3[0-2])?|string)$/.test(type)) {
      throw new Error(`Unsupported type: ${type}`);
    }
    const indexed = words.includes("indexed");
    const name = words.slice(1).filter((w) => w !== "indexed")[0] ?? null;
    return { type, indexed, name };
  });
  return { name: m[1], params, canonical: `${m[1]}(${params.map((p) => p.type).join(",")})` };
}

export const selector = (signature) => keccak256(parseSignature(signature).canonical).subarray(0, 4).toString("hex");
export const topic = (signature) => "0x" + keccak256(parseSignature(signature).canonical).toString("hex");

const isDynamic = (type) => type === "string" || type === "bytes";
const word = (n) => BigInt.asUintN(256, n).toString(16).padStart(64, "0");
const strip = (hex) => String(hex).replace(/^0x/, "");

function encodeStatic(type, value) {
  if (type === "address") {
    if (!isAddress(value)) throw new Error("Invalid address argument");
    return strip(value).toLowerCase().padStart(64, "0");
  }
  if (type === "bool") return word(value ? 1n : 0n);
  if (type.startsWith("bytes")) {
    const size = Number(type.slice(5));
    const hex = strip(value).toLowerCase();
    if (!/^[0-9a-f]*$/.test(hex) || hex.length !== size * 2) throw new Error(`Invalid ${type} argument`);
    return hex.padEnd(64, "0");
  }
  const n = BigInt(value);
  const bits = BigInt(type.replace(/\D/g, ""));
  const signed = type.startsWith("int");
  const min = signed ? -(1n << (bits - 1n)) : 0n;
  const max = signed ? (1n << (bits - 1n)) - 1n : (1n << bits) - 1n;
  if (n < min || n > max) throw new Error(`Value out of range for ${type}`);
  return word(n);
}

export function encodeCall(signature, values) {
  const { params } = parseSignature(signature);
  if (params.length !== values.length) throw new Error("Argument count does not match the signature");
  const head = [];
  let tail = "";
  params.forEach((p, i) => {
    if (!isDynamic(p.type)) return head.push(encodeStatic(p.type, values[i]));
    const bytes = p.type === "string" ? Buffer.from(String(values[i]), "utf8") : Buffer.from(strip(values[i]), "hex");
    head.push(word(BigInt(params.length * 32 + tail.length / 2)));
    const hex = bytes.toString("hex");
    tail += word(BigInt(bytes.length)) + hex.padEnd(Math.ceil(hex.length / 64) * 64, "0");
  });
  return "0x" + selector(signature) + head.join("") + tail;
}

export function decodeWord(type, hex) {
  const w = strip(hex).slice(0, 64);
  if (w.length !== 64) throw new Error("Empty contract response");
  if (type === "address") return checksum("0x" + w.slice(24));
  if (type === "bool") return BigInt("0x" + w) !== 0n;
  if (type.startsWith("uint")) return BigInt("0x" + w).toString();
  if (type.startsWith("int")) return BigInt.asIntN(256, BigInt("0x" + w)).toString();
  if (/^bytes\d+$/.test(type)) return "0x" + w.slice(0, Number(type.slice(5)) * 2);
  throw new Error(`Unsupported return type: ${type}`);
}

export function decodeEvent(signature, log) {
  const { params } = parseSignature(signature);
  if (log.topics?.[0]?.toLowerCase() !== topic(signature)) return null;
  const data = strip(log.data ?? "0x");
  const out = {};
  let t = 1;
  let d = 0;
  for (const p of params) {
    const raw = p.indexed ? log.topics[t++] : data.slice(d * 64, ++d * 64);
    if (p.name && !isDynamic(p.type)) out[p.name] = decodeWord(p.type, raw);
  }
  return out;
}
