# Security Policy

## Reporting a vulnerability

If you find a security issue in OSTVELLE, do not open a public GitHub issue. Use GitHub's **Private vulnerability reporting** ("Report a vulnerability") on the affected repository so the issue can be reviewed and fixed before disclosure.

Include:
- The affected repository, file, or HTTP route.
- Steps to reproduce or a minimal proof of concept.
- Potential impact (funds, session integrity, upload parsing, or receipt verification).

## Scope and trust boundaries

- **Non-custodial payments.** Caption rewards are sent directly from the poster's wallet to the chosen writer on Robinhood Chain (chain ID `4663`). OSTVELLE never holds user funds and cannot reverse a confirmed payment.
- **No reward escrow.** Shared contracts (`SliceClaim` and `AnswerEscrow`) are read-only reference contracts not deployed by OSTVELLE. Never send funds to either address; funds sent to them cannot be returned.
- **Image sanitization.** Uploaded JPEG, PNG, and WebP files are parsed and rebuilt by `lib/image.mjs` to strip EXIF, XMP, comment, and trailing metadata before storage. Any other file type is rejected.
- **Receipt verification.** A payment receipt is recorded only when a mined transaction on chain `4663` matches the exact sender, recipient, value, empty calldata (`0x`), and nonce floor of a payment prepared by this server.
- **Pre-launch anti-clone.** No OSTVELLE token contract address has been published. Official addresses appear only on the live Contracts page at launch. Ignore addresses sent in messages or replies.
- **Operator controls.** Operator controls require `ADMIN_TOKEN` to be set in the runtime environment and are never linked from the public interface. Never commit `.env` files, keys, or runtime `data/` directories.
