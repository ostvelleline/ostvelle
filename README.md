# OSTVELLE

Official contract (Robinhood Chain): 0x2b4f4b0519c773f66a70c793175fd4691999445a — ticker $OSTVE

**Give the picture its line.**

Post a picture with a reward. People write captions. You pick one and pay its writer straight from your wallet.

This repository holds the zero-dependency Node.js web application and HTTP server for OSTVELLE: the public landing page, the caption job workspace (`Launch`, `Claim`, `The Grid`, `Plug`, `Receipts`, `Stats`, `Contracts`, `Disclosures`), read-only chain state inspection, four-language support (`en`, `zh`, `ko`, `ja`), and the automated self-test suite.

## Honest mainnet status

| Action or surface | How it runs | Network |
| --- | --- | --- |
| `payWriter` (paying a chosen caption writer) | Direct native ETH transfer from the poster's wallet to the writer | Robinhood Chain mainnet (`4663`) |
| `openJob`, `closeJob`, `claimSquare`, captions, uploads | Recorded on the OSTVELLE server; no on-chain transaction | Off-chain server |
| `SliceClaim` & `AnswerEscrow` status display | Read-only RPC calls (`eth_getCode`, `eth_getBalance`, `receiptCount()`) | Robinhood Chain mainnet (`4663`) |
| Read-only job feed (`/api/v1/jobs`) & embed widget (`/embed.js`) | Public read-only HTTP endpoints, no key required, 120 req/min | Off-chain server |
| Docs Q&A (`POST /api/ask`) | Disabled (`503`) unless an operator configures a chat-completions endpoint | Optional operator endpoint |

Rewards are not locked in a contract while a job is open. The poster promises to pay and may choose not to; a payment counts only once its transaction is mined on chain `4663` and verified in Receipts.

## Contracts and anti-clone

`config/rails.json` configures Robinhood Chain (`4663`) and lists two existing shared contracts that OSTVELLE reads for public status:

- `SliceClaim`: `0xbdfda35a9ad5d5187aa42ac162faa332f390fe39`
- `AnswerEscrow`: `0xca2402fc4c50b1617d8d70c2cc495945ea5e2723`

OSTVELLE did not deploy either contract, and caption rewards never pass through them. `AnswerEscrow` can only forward funds to `SliceClaim`, has no refund path, and funds sent to either address cannot be returned. Do not send funds to them.

No OSTVELLE token contract address or launch handle is published in this repository. Official launch details appear only on the live Contracts page once revealed. Treat any unofficial contract address or impersonator account as untrusted. Detailed rail documentation and verification steps live in `ostvelle-contracts`.

## Repository layout

- `server.mjs` — HTTP server, session signing, upload handling, job/grid/receipt routes, and read-only `/api/v1` API.
- `lib/` — Zero-dependency modules: `abi.mjs` (Keccak-256 & flat ABI codec), `signature.mjs` (EIP-191 signer recovery), `image.mjs` (JPEG/PNG/WebP metadata scrubber), `rail.mjs` (JSON-RPC client & payment matcher), `store.mjs` (atomic JSON store).
- `config/rails.json` — Chain `4663` configuration, shared read-only contract addresses, and action mapping.
- `public/` — Browser assets for the landing page, app views, docs, embed frame, brand marks, and four-language dictionary (`public/js/strings.js`).
- `test/` — Automated unit, HTTP, payment-matching, and four-language coverage tests (`npm test`).

## Quickstart

Requires Node.js 20 or newer. Zero external packages and no build step.

```sh
npm test
npm start
```

The server starts in maintenance mode (`503` on public routes) until switched to live mode by an operator with `ADMIN_TOKEN` configured. Run a single process per `DATA_DIR`; state is persisted as an atomic JSON file.

## Environment variables

See `.env.example` for the complete list of variable names.

| Variable | Purpose |
| --- | --- |
| `HOST`, `PORT`, `DATA_DIR` | Bind address (`127.0.0.1` behind a proxy), port (default `4173`), and persistent data folder (default `data/`). |
| `NODE_ENV` | Set `production` to mark session cookies `Secure` (requires HTTPS). |
| `TRUST_PROXY` | Set `1` only behind a trusted reverse proxy to read `X-Forwarded-For`. |
| `ADMIN_TOKEN` | Long random key enabling operator state controls. When unset, operator controls are disabled. |
| `ASK_BASE`, `ASK_KEY_FILE`, `ASK_MODELS` | Optional chat-completions endpoint for docs Q&A. When unset, Ask returns `503`. |
| `ASK_EFFORT`, `ASK_MAX_TOKENS`, `ASK_DENY_FILE`, `ASK_DAILY_LIMIT` | Optional Q&A tuning and daily request cap (default `low`, `480`, `300`). |

Never commit `.env`, private keys, or runtime `data/` files.

## Payment receipt verification

A receipt is recorded only when a mined transaction on chain `4663` has `status === "0x1"`, matches the exact sender, writer recipient, value, and empty calldata (`0x`) prepared by this server, and carries a nonce greater than or equal to the sender's nonce at preparation time. `Stats` and `Receipts` compute paid totals solely from verified receipts.

## Languages

English (`en`), Simplified Chinese (`zh`), Korean (`ko`), and Japanese (`ja`). Query parameter `?lang=en|zh|ko|ja` takes priority, followed by the visitor's saved choice and browser language. `public/js/strings.js` stores translations keyed by the English source string; `npm test` fails if any public string is untranslated.

## License

MIT — see [LICENSE](LICENSE).
