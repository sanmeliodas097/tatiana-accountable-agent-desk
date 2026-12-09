# BUILD-NOTES — Tatiana Agent Desk (app builder)

Built: 9 Des 2026 ~21:35 WIB. Deadline submit: 10 Des 2026 06:59 WIB.
Stack: Node v24.22.1, JavaScript only (CommonJS, no build step), Express 4,
`@x402/concordium@2.33.0` + `@x402/core@2.33.0` + `@concordium/web-sdk@12.1.0`.

## Files created

| File | What it does |
|---|---|
| `app/server.js` | Express server: `GET /`, `GET /.well-known/agent-card.json`, `POST /api/agent/triage` (x402), `GET /api/agent/triage/verify?receipt=<id>` |
| `app/agent-card.json` | PLACEHOLDER ERC-8004 card (name Tatiana, skills ["triage-verdict"], wallet "TBD") — chain builder replaces it; do NOT edit after it is hashed/registered |
| `app/lib/config.js` | Env config + tiny .env loader (no dotenv dep). Testnet constants: CAIP-2 `ccd:4221…0f27`, registry `<12802,0>`, price 1,000,000 microCCD |
| `app/lib/triage.js` | Deterministic keyword triage: duplicate > valid > needs-more-evidence, with reasons |
| `app/lib/receipts.js` | Local receipt store `data/receipts.json` + canonical-JSON SHA-256 receipt hash |
| `app/lib/x402.js` | PaymentRequirements builder (parsePrice + enhancePaymentRequirements with live feePayer), 402 encode/decode, facilitator verify+settle via `HTTPFacilitatorClient` |
| `app/lib/verify.js` | Public 6-check verifier (read-only gRPC + badge-check REST, never sends a tx) |
| `app/scripts/pay.js` | Paying client: POST → 402 → sender-sign V1 sponsored tx → resend with PAYMENT-RESPONSE → print verdict + receipt. Args: `--report`, `--server`, `--key-file`, `--out` |
| `app/scripts/anchor.js` | Anchor receipt hash via `registerData` (DataBlob ≤256 B, ~180 B payload). Needs `CONCORDIUM_TESTNET_KEY_FILE`; without it prints MENUNGGU KEY and exits 2 |
| `app/.env.example` | All env vars, no real values |
| `app/.gitignore` | node_modules, .env, key files, receipts.json |
| `app/package.json` | `npm run dev` / `npm start` → `node server.js` |

## How to run

```bash
cd app
npm install          # already done in this VM
npm run dev          # http://localhost:3000
node scripts/pay.js --report "Reentrancy in withdraw... steps to reproduce... impact..." [--server http://localhost:3000]
node scripts/anchor.js --receipt rcpt_<id>   # after payment, once key exists
```

## Test results (9 Des 2026 ~21:40 WIB)

- `node --check` passes on all 9 JS files; `agent-card.json` is valid JSON.
- Triage unit checks: reentrancy + repro + impact → `valid`; "duplicate of #12" → `duplicate`; "it broke" → `needs-more-evidence` (5 reasons).
- Server live: `GET /` → 200, `GET /.well-known/agent-card.json` → 200 (byte-exact file).
- `POST /api/agent/triage` without payment → **HTTP 402** with `PAYMENT-REQUIRED` header (base64) + JSON body: x402Version 2, scheme `exact`, network `ccd:4221…0f27`, asset CCD, amount `1000000`, `extra.feePayer = 3DG5CPMm8SX6yFymJBs8C37ijkenDa3irdVF47pcUZ87KEkXrE` (live from OpenTab `/supported`, verified 200).
- `GET /api/agent/triage/verify?receipt=<missing>` → 200, check 1 fail, others not run. With a test receipt: all 6 checks returned with correct pass/fail/skip statuses (payment tx unknown → fail with explorer link; agent checks → skip, token not configured; anchor → fail "not anchored yet").
- `scripts/anchor.js` without key → prints MENUNGGU KEY, exit 2 (script complete, waiting on key).
- `scripts/pay.js` without key → clean error "buyer key missing…", exit 1.
- Live infra probed: OpenTab facilitator `/supported` 200; `HTTPFacilitatorClient.getSupported()` OK; gRPC-web read of registry instance `<12802,0>` OK (owner `3dt3UM…13hhB`, 22 methods).
- Test receipt used for verify testing was deleted; `data/receipts.json` reset to `{}`.

## Gotcha fixed during build

`HTTPFacilitatorClient` is exported from `@x402/core/server`, NOT `@x402/core/facilitator`
(the latter only exports `x402Facilitator` + settlement store). Import in `lib/x402.js`
corrected and re-tested live.

## E2E update (9 Des 2026 ~21:05 WIB — integrator run, all 5 items above resolved)

- Agent wallet `4QBqacePC9G3vFgF7CboJQQvVd3RgAumLjJXrY7H55uF8CG8dm`, token id `2131`,
  token address `JyP9VTH9Qve8H8cdVgn2a` — set in `app/.env` (gitignored).
- `app/agent-card.json` replaced with a byte-exact copy of the root card
  (SHA-256 `7b713265…58bafeb` verified). Root file untouched.
- Buyer account `3oNZy49VSPEhbudRN5N5MNw12ccdC5wmmvtMV843g6rXm1Uj7t` (faucet 20,000 CCD).
- **End-to-end LIVE on testnet**: `pay.js` → verdict `valid`, receipt
  `rcpt_db8c395a3c64`, pay tx `14e1793a…5827c` (finalized, exactly 1 CCD, gas
  sponsored) → `anchor.js` → registerData tx `c0da818c…7259` (finalized, 190 B) →
  verify **5/6 pass**; only `card_hash_matches_onchain` fails because the GitHub
  repo is not published yet (badge-check fetch 404). Full transcript:
  `docs/E2E-PROOF.md`. Bugs fixed during the run are listed there (§6):
  `PAYMENT-SIGNATURE` header, `extra.sellerToken="2131"`,
  `payment-identifier` extension, `TransactionHash.fromHexString`,
  `microCcdAmount` in `findAmounts`, `accountSigningKey` key spelling.
- Server left running on http://localhost:3000 (setsid, detached).

## Waiting on the chain builder (no CHAIN.md yet — app siap, menunggu chain)

1. **Agent wallet address** → set `CONCORDIUM_AGENT_WALLET` (payTo). Currently `TBD`: 402s are shape-correct but cannot settle.
2. **Agent token id** → set `CONCORDIUM_AGENT_TOKEN_ID` (or `CONCORDIUM_AGENT_TOKEN_ADDRESS`) so verify checks 4+5 stop skipping.
3. **Real `agent-card.json`** → chain builder replaces the placeholder with the MCP-built card. After that, NEVER edit the file (hash must stay byte-identical to on-chain).
4. **Agent key file** → `CONCORDIUM_TESTNET_KEY_FILE` for `scripts/anchor.js` (registerData sender). Also a **buyer key** (2nd testnet account, faucet CCD) for `scripts/pay.js` end-to-end test — buyer ≠ seller.
5. **End-to-end test still to run once 1–4 land**: `pay.js` paid call → verdict + receipt → `anchor.js` → `verify` all 6 checks pass → collect 3 CCDExplorer links (register tx, x402 settle tx, registerData tx) for the README "Live proof" section.

## Notes / risks

- No keys/seeds anywhere in the repo; testnet only; no real funds.
- gRPC-web calls through the sandbox proxy are slow (~10–60 s for some calls) but functional; verify responses may take a while on first call.
- Facilitator is OpenTab keyless; if it goes down, fallback is self-hosted facilitator or the Concordium-hosted one (needs API key — no public signup).
- `pay.js` uses `spendControls: false` (demo client, 1 CCD only) and accepts `PAYMENT-REQUIRED` from header or body.
