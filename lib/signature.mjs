// Recovers the signer of an EIP-191 personal message. Verification only, on
// public inputs, so BigInt timing is not a concern here.
import { keccak256, checksum } from "./abi.mjs";

const P = 0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffefffffc2fn;
const N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
const G = [
  0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798n,
  0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8n,
];
const mod = (a, m) => ((a % m) + m) % m;

function inverse(a, m) {
  let [r0, r1, s0, s1] = [mod(a, m), m, 1n, 0n];
  while (r1) {
    const q = r0 / r1;
    [r0, r1] = [r1, r0 - q * r1];
    [s0, s1] = [s1, s0 - q * s1];
  }
  return mod(s0, m);
}
function power(base, exp, m) {
  let out = 1n;
  for (let b = mod(base, m), e = exp; e > 0n; e >>= 1n) {
    if (e & 1n) out = (out * b) % m;
    b = (b * b) % m;
  }
  return out;
}
function add(a, b) {
  if (!a) return b;
  if (!b) return a;
  let slope;
  if (a[0] === b[0]) {
    if (mod(a[1] + b[1], P) === 0n) return null;
    slope = mod(3n * a[0] * a[0] * inverse(2n * a[1], P), P);
  } else {
    slope = mod((b[1] - a[1]) * inverse(b[0] - a[0], P), P);
  }
  const x = mod(slope * slope - a[0] - b[0], P);
  return [x, mod(slope * (a[0] - x) - a[1], P)];
}
export function multiply(point, k) {
  let out = null;
  for (let p = point, n = mod(k, N); n > 0n; n >>= 1n) {
    if (n & 1n) out = add(out, p);
    p = add(p, p);
  }
  return out;
}
export const BASE = G;

export function pointToAddress([x, y]) {
  const hex = x.toString(16).padStart(64, "0") + y.toString(16).padStart(64, "0");
  return checksum("0x" + keccak256(Buffer.from(hex, "hex")).subarray(12).toString("hex"));
}

export function personalHash(message) {
  const body = Buffer.from(message, "utf8");
  return keccak256(Buffer.concat([Buffer.from(`\x19Ethereum Signed Message:\n${body.length}`, "utf8"), body]));
}

export function recoverAddress(message, signature) {
  if (!/^0x[0-9a-fA-F]{130}$/.test(signature)) return null;
  const r = BigInt("0x" + signature.slice(2, 66));
  const s = BigInt("0x" + signature.slice(66, 130));
  let v = parseInt(signature.slice(130), 16);
  if (v >= 27) v -= 27;
  if (v > 1 || r === 0n || r >= N || s === 0n || s > N / 2n) return null;
  const y2 = mod(r * r * r + 7n, P);
  let y = power(y2, (P + 1n) / 4n, P);
  if (mod(y * y, P) !== y2) return null;
  if (Number(y & 1n) !== v) y = P - y;
  const z = BigInt("0x" + personalHash(message).toString("hex"));
  const ri = inverse(r, N);
  const q = add(multiply([r, y], s * ri), multiply(G, -z * ri));
  return q ? pointToAddress(q) : null;
}
