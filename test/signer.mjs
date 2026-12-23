// Signs test messages. The nonce is fixed and the keys are tiny, so never use this for a real account.
import { BASE, multiply, personalHash, pointToAddress } from "../lib/signature.mjs";

const N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
const K = 12345n;
const inverse = (a) => {
  let r = 1n;
  for (let b = a % N, e = N - 2n; e; e >>= 1n) { if (e & 1n) r = r * b % N; b = b * b % N; }
  return r;
};
export const addressOf = (key) => pointToAddress(multiply(BASE, key));
export function sign(message, key) {
  const z = BigInt("0x" + personalHash(message).toString("hex"));
  const R = multiply(BASE, K);
  let s = inverse(K) * (z + R[0] * key) % N;
  let v = Number(R[1] & 1n);
  if (s > N / 2n) { s = N - s; v ^= 1; }
  return "0x" + R[0].toString(16).padStart(64, "0") + s.toString(16).padStart(64, "0") + (27 + v).toString(16);
}
