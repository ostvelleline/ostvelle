import { api, site } from "./common.js";
import { current, t } from "./i18n.js";

const found = new Map();
addEventListener("eip6963:announceProvider", (e) => found.set(e.detail.info.uuid, e.detail));
dispatchEvent(new Event("eip6963:requestProvider"));

let provider = null;
export const wallets = () => {
  const list = [...found.values()];
  return list.length || !window.ethereum ? list : [{ info: { name: t("Browser wallet"), uuid: "injected" }, provider: window.ethereum }];
};

function explain(err) {
  if (err?.code === 4001) return new Error(t("You declined the request in your wallet. Nothing was sent."));
  if (err?.code === -32002) return new Error(t("Your wallet already has a request open. Finish it there first."));
  return err instanceof Error && !err.code ? err : new Error(err?.shortMessage ?? err?.message ?? t("Your wallet returned an error."));
}
const ask = async (method, params) => {
  try { return await provider.request({ method, params }); } catch (err) { throw explain(err); }
};

export async function useChain() {
  const { chain } = await site();
  const id = `0x${chain.id.toString(16)}`;
  if (Number(await ask("eth_chainId")) === chain.id) return;
  try {
    await provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId: id }] });
  } catch (err) {
    const code = err?.code ?? err?.data?.originalError?.code;
    if (code === 4001) throw explain(err);
    if (!chain.rpc || !chain.name || !chain.currency.symbol) throw new Error(t("Add chain {id} to your wallet, then try again.", { id: chain.id }));
    await ask("wallet_addEthereumChain", [{
      chainId: id, chainName: chain.name, nativeCurrency: chain.currency, rpcUrls: [chain.rpc],
      ...(chain.explorer ? { blockExplorerUrls: [chain.explorer] } : {}),
    }]);
  }
  if (Number(await ask("eth_chainId")) !== chain.id) throw new Error(t("Your wallet is on another network. Switch it and try again."));
}

function watch(onChange) {
  provider.on?.("accountsChanged", onChange);
}

export async function connect(choice, onChange) {
  provider = choice.provider;
  const [address] = await ask("eth_requestAccounts");
  if (!address) throw new Error(t("Your wallet did not share an account."));
  await useChain();
  const { nonce, message } = await api("/api/nonce", { method: "POST", body: { address, lang: current() } });
  const hex = "0x" + [...new TextEncoder().encode(message)].map((b) => b.toString(16).padStart(2, "0")).join("");
  const signature = await ask("personal_sign", [hex, address]);
  const session = await api("/api/session", { method: "POST", body: { nonce, signature } });
  watch(onChange);
  return session.address;
}

// After a reload the session cookie survives but the provider has to be found again.
async function resume(address) {
  if (provider) return;
  for (const { provider: p } of wallets()) {
    const accounts = await p.request({ method: "eth_accounts" }).catch(() => []);
    if (accounts.some((a) => a.toLowerCase() === address.toLowerCase())) { provider = p; return; }
  }
  throw new Error(t("Open the wallet you signed in with, then try again."));
}

const PENDING = "ov-pending";
const readPending = () => { try { return JSON.parse(localStorage.getItem(PENDING)) ?? []; } catch { return []; } };
const writePending = (list) => { try { localStorage.setItem(PENDING, JSON.stringify(list)); } catch { /* private mode */ } };
export const pending = readPending;

export async function settle(item, onState = () => {}) {
  for (let i = 0; i < 90; i++) {
    const result = await api("/api/tx/confirm", { method: "POST", body: item }).catch((err) => {
      if (err.status && err.status < 500 && err.status !== 429) {
        writePending(readPending().filter((p) => p.hash !== item.hash));
        throw err;
      }
      return { state: "pending" };
    });
    if (result.state !== "pending") {
      writePending(readPending().filter((p) => p.hash !== item.hash));
      if (result.state === "failed") throw new Error(t("The transaction failed on chain. The reward did not move."));
      return result;
    }
    onState(t("Waiting for the network"));
    await new Promise((r) => setTimeout(r, 3000));
  }
  throw new Error(t("The network is slow. This page will check the transaction again when you reload."));
}

// review(prepared) shows what is about to be signed and resolves false to stop.
export async function transact(request, address, review, onState) {
  await resume(address);
  await useChain();
  onState(t("Checking the transaction"));
  const prepared = await api("/api/tx/prepare", { method: "POST", body: request });
  if (!(await review(prepared))) return null;
  onState(t("Waiting for your wallet"));
  const hash = await ask("eth_sendTransaction", [prepared.tx]);
  const item = { id: prepared.id, hash };
  writePending([...readPending(), item]);
  onState(t("Waiting for the network"));
  return (await settle(item, onState)).receipt;
}
