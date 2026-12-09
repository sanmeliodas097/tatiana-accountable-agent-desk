# E2E Proof — Tatiana Accountable Agent Desk (Concordium testnet)

End-to-end run: **9 Dec 2026 ~20:44–21:05 WIB** (all on Concordium testnet, no real funds).
Terminal outputs below are verbatim. No keys/seeds appear anywhere in this file.

## The three CCDExplorer links

| # | What | Link |
|---|---|---|
| (a) | Agent token **2131** in CIS-8004 registry `<12802,0>` | https://ccdexplorer.io/testnet/token/12802/0/5308000000000000 |
| (b) | Sponsored **1 CCD** payment tx | https://ccdexplorer.io/testnet/transaction/14e1793a519e25262b12d456eb2af2ea574bc9cc3da584209deb80028985827c |
| (c) | `registerData` anchor tx | https://ccdexplorer.io/testnet/transaction/c0da818c343f74cbea0b14d26abd9acfbea3158488f5edb8986d7af2fa757259 |

Plus: registration tx https://ccdexplorer.io/testnet/transaction/94ab3580dbd7ade13ef9b9f817b05644bd8b0a46668c3e9d268b97ad2e1db3f8,
buyer account https://ccdexplorer.io/testnet/account/3oNZy49VSPEhbudRN5N5MNw12ccdC5wmmvtMV843g6rXm1Uj7t,
agent account https://ccdexplorer.io/testnet/account/4QBqacePC9G3vFgF7CboJQQvVd3RgAumLjJXrY7H55uF8CG8dm.

## 1. Buyer account (second testnet account, ≠ seller)

`node chain/01-create-buyer-account.mjs` → account
`3oNZy49VSPEhbudRN5N5MNw12ccdC5wmmvtMV843g6rXm1Uj7t`,
credential deployment tx
`6dccc5be0e71e49454e5cf118cd81c7b6e3c44392229470aa75333b1f0113ae1`.
Faucet `PUT /v0/testnetGTUDrop/<address>` → 20,000 CCD
(submission `351d5d5210a76ef0109e51ecda9e0b7fc3e225c9762e095c0dc7f8f848a4adb0`;
the first PUT was rejected with "Account creation is not finalized" — retry ~45 s
after the credential deployment). Key in
`~/.config/concordium-testnet/buyer-testnet.json` (0600, never printed/committed).

## 2. Paid triage — `scripts/pay.js` (verbatim output)

```text
buyer: 3oNZy49VSPEhbudRN5N5MNw12ccdC5wmmvtMV843g6rXm1Uj7t
server: http://localhost:3000/api/agent/triage
402: pay 1000000 CCD (1 CCD) to 4QBqacePC9G3vFgF7CboJQQvVd3RgAumLjJXrY7H55uF8CG8dm on ccd:4221332d34e1694168c2a0c0b3fd0f27
facilitator sponsors gas (feePayer 3DG5CPMm8SX6yFymJBs8C37ijkenDa3irdVF47pcUZ87KEkXrE) — buyer only pays the 1 CCD price.
payment payload built and signed as sender (sponsor slot left for facilitator).

=== VERDICT ===
verdict : valid
reason  : matches vulnerability signals: reentrancy, reproduce, steps to reproduce, impact
reason  : includes reproduction steps
reason  : states impact
reason  : points at a location (contract/function)
receipt : rcpt_db8c395a3c64
pay tx  : 14e1793a519e25262b12d456eb2af2ea574bc9cc3da584209deb80028985827c
explorer: https://ccdexplorer.io/testnet/transaction/14e1793a519e25262b12d456eb2af2ea574bc9cc3da584209deb80028985827c
saved full response to /tmp/pay-result.json

Verify it (public, no login): curl "http://localhost:3000/api/agent/triage/verify?receipt=rcpt_db8c395a3c64"
```

On-chain confirmation (raw gRPC-web `GetBlockItemStatus`, decoded): payment tx
**finalized**, sender buyer `3oNZy49…`, transfer **1,000,000 microCCD** to agent
wallet `4QBqace…`, sponsor (feePayer `3DG5CPMm…`) paid 6.251 CCD gas. Buyer balance
20,000 → 19,999 CCD (exactly −1 CCD).

## 3. Anchor — `scripts/anchor.js` (verbatim output)

```text
anchoring receipt rcpt_db8c395a3c64 (190 bytes): {"v":1,"receipt":"rcpt_db8c395a3c64","sha256":"3c397c8dba2e771802babe4ac1da0a34b9f3c66168609639aa79471159bb6775","x402_tx":"14e1793a519e25262b12d456eb2af2ea574bc9cc3da584209deb80028985827c"}
sent registerData tx: c0da818c343f74cbea0b14d26abd9acfbea3158488f5edb8986d7af2fa757259
anchor.js failed: Bad Gateway
```

The "Bad Gateway" is a transient proxy error in `waitForTransactionFinalization`
**after** the tx was sent — the tx itself finalized on-chain. Verified via raw
gRPC-web `GetBlockItemStatus`: status **finalized**, and the `DataRegistered`
outcome contains the exact 190-byte payload above (receipt id + SHA-256 +
payment tx). The receipt store was then updated with `anchorTxHash` +
`anchorData` (no second tx sent). Anchor cost 6.428194 CCD from the agent
account (19,974.060811 → 19,968.632617 after the +1 CCD payment).

## 4. Public verify — `GET /api/agent/triage/verify?receipt=rcpt_db8c395a3c64` (verbatim)

```json
{
  "receipt": "rcpt_db8c395a3c64",
  "allPass": false,
  "checks": [
    {"check": "receipt_exists", "status": "pass", "detail": "receipt rcpt_db8c395a3c64 found, verdict=valid"},
    {"check": "payment_confirmed", "status": "pass", "detail": "payment tx status=finalized", "link": "https://ccdexplorer.io/testnet/transaction/14e1793a519e25262b12d456eb2af2ea574bc9cc3da584209deb80028985827c"},
    {"check": "amount_exact_1_ccd", "status": "pass", "detail": "transfer amount 1000000 microCCD found in tx"},
    {"check": "agent_registered", "status": "pass", "detail": "agent token JyP9VTH9Qve8H8cdVgn2a found in registry", "link": "https://agent-registry-mcp.concordium.com/v1/badge-check/JyP9VTH9Qve8H8cdVgn2a?network=testnet"},
    {"check": "card_hash_matches_onchain", "status": "fail", "detail": "agent card not hosted yet — badge-check fetch of agent_uri returned HTTP 404 (repo not published); on-chain metadata_hash is correct, re-check after the repo is live", "link": "https://agent-registry-mcp.concordium.com/v1/badge-check/JyP9VTH9Qve8H8cdVgn2a?network=testnet"},
    {"check": "receipt_matches_anchor", "status": "pass", "detail": "anchor tx contains receipt hash 3c397c8dba2e7718…", "link": "https://ccdexplorer.io/testnet/transaction/c0da818c343f74cbea0b14d26abd9acfbea3158488f5edb8986d7af2fa757259"}
  ],
  "links": {
    "registry": "https://ccdexplorer.io/testnet/instance/12802/0",
    "paymentTx": "https://ccdexplorer.io/testnet/transaction/14e1793a519e25262b12d456eb2af2ea574bc9cc3da584209deb80028985827c",
    "anchorTx": "https://ccdexplorer.io/testnet/transaction/c0da818c343f74cbea0b14d26abd9acfbea3158488f5edb8986d7af2fa757259"
  },
  "receiptSummary": {
    "verdict": "valid",
    "paymentTxHash": "14e1793a519e25262b12d456eb2af2ea574bc9cc3da584209deb80028985827c",
    "anchorTxHash": "c0da818c343f74cbea0b14d26abd9acfbea3158488f5edb8986d7af2fa757259",
    "timestamp": "2026-12-09T13:48:36.277Z"
  }
}
```

**Result: 5/6 checks pass.** The single failing check (`card_hash_matches_onchain`)
fails only because the GitHub repo is not published yet — the badge-check fetch of
`https://raw.githubusercontent.com/sanmeliodas097/tatiana-accountable-agent-desk/main/agent-card.json`
returns HTTP 404, so the fetched "card" is the 404 body, not the card. The on-chain
`metadata_hash` (`7b713265001749037da7007f79fc64c3117ba5e071c449ef77e00a78158bafeb`)
already equals the SHA-256 of the byte-final `agent-card.json` in this repo, so
that check flips to pass as soon as the repo is live — no further on-chain action.

## 5. Receipt (from `app/data/receipts.json`, local store — gitignored)

```json
{
  "id": "rcpt_db8c395a3c64",
  "timestamp": "2026-12-09T13:48:36.277Z",
  "service": "triage-verdict",
  "price": {"amount": "1000000", "asset": "CCD", "network": "ccd:4221332d34e1694168c2a0c0b3fd0f27"},
  "agentWallet": "4QBqacePC9G3vFgF7CboJQQvVd3RgAumLjJXrY7H55uF8CG8dm",
  "agentTokenId": "2131",
  "reportHash": "2d25a9210f04111e6fe89a647bc131dc83004c61fcbe214bb70e081d7c1a3954",
  "verdict": "valid",
  "reasons": [
    "matches vulnerability signals: reentrancy, reproduce, steps to reproduce, impact",
    "includes reproduction steps",
    "states impact",
    "points at a location (contract/function)"
  ],
  "paymentTxHash": "14e1793a519e25262b12d456eb2af2ea574bc9cc3da584209deb80028985827c",
  "payer": "3oNZy49VSPEhbudRN5N5MNw12ccdC5wmmvtMV843g6rXm1Uj7t",
  "anchorTxHash": "c0da818c343f74cbea0b14d26abd9acfbea3158488f5edb8986d7af2fa757259",
  "anchorData": {"v": 1, "receipt": "rcpt_db8c395a3c64", "sha256": "3c397c8dba2e771802babe4ac1da0a34b9f3c66168609639aa79471159bb6775", "x402_tx": "14e1793a519e25262b12d456eb2af2ea574bc9cc3da584209deb80028985827c"},
  "receiptHash": "3c397c8dba2e771802babe4ac1da0a34b9f3c66168609639aa79471159bb6775"
}
```

## 6. Bugs found + fixed during this E2E run (all in `app/`, chain untouched)

1. `server.js`: x402 v2 client sends the payment in header `PAYMENT-SIGNATURE`,
   server only read `PAYMENT-RESPONSE`/`X-PAYMENT` → endless 402. Now reads
   `PAYMENT-SIGNATURE` first.
2. `lib/x402.js`: OpenTab `/verify` requires `extra.sellerToken` as a u64 decimal
   string of the registry token id (`"2131"`, not the base58 token address), and
   requires the `payment-identifier` extension (`extensions["payment-identifier"].info.id`,
   fresh UUID per 402). Both now set server-side.
3. `lib/verify.js`: `getBlockItemStatus` needs a `TransactionHash` object
   (`TransactionHash.fromHexString(...)`), not a raw hex string (bare empty Error
   otherwise); `findAmounts` now also reads `microCcdAmount` (web-sdk v12
   `CcdAmount` objects); hash flag read from `checks.hash_matches_on_chain`.
4. `scripts/pay.js` / `scripts/anchor.js`: key loaders now also accept the
   `accountSigningKey` spelling of the native chain-builder key files.
5. `app/agent-card.json`: replaced the placeholder with a byte-exact copy of the
   root `agent-card.json` (SHA-256 verified `7b713265…58bafeb`). Root file untouched.

## 7. Files ready to push (repo `sanmeliodas097/tatiana-accountable-agent-desk`)

Root `.gitignore` + `app/.gitignore` exclude: `node_modules/`, `app/.env`,
key/export files, `app/data/receipts.json`. Push these:

```text
.gitignore
agent-card.json                  # byte-final, SHA-256 7b713265001749037da7007f79fc64c3117ba5e071c449ef77e00a78158bafeb — DO NOT EDIT
CHAIN.md
PLAN.md
README.md
RESEARCH.md
app/.env.example
app/.gitignore
app/BUILD-NOTES.md
app/agent-card.json              # byte-exact copy of root agent-card.json (served at /.well-known/agent-card.json)
app/lib/config.js
app/lib/receipts.js
app/lib/triage.js
app/lib/verify.js
app/lib/x402.js
app/package.json
app/package-lock.json
app/scripts/anchor.js
app/scripts/pay.js
app/server.js
chain/01-create-account.mjs
chain/01-create-buyer-account.mjs
chain/02-submit-contract.mjs
chain/package.json
chain/package-lock.json
docs/E2E-PROOF.md                # this file
docs/PRODUCTION-PATH.md
```

NOT pushed (gitignored / local-only / not yet produced):
`app/.env` (real values), `app/data/receipts.json` (local receipt store),
`app/node_modules/`, `chain/node_modules/`, key files under
`~/.config/concordium-testnet/` (outside the repo), `video/demo.mp4`
(produced, 2:45, 7.3 MB — linked in the submission, not pushed to the repo).

## 8. Second end-to-end run (shown live in the demo video)

Identical flow, re-run during video production (9 Dec 2026 evening). Same
result: verdict `valid`, verify 5/6 with the same single failing check
(`card_hash_matches_onchain` — repo not published yet).

- Receipt: `rcpt_1f01e674b367`, verdict `valid`
- Payment tx: `be384497d56cb2da0d34ee7d96bbdd8467c5f29fbeb22f23626b622cfa1d402a`
  (sponsored 1 CCD payment, gas 6.258719 CCD sponsored by facilitator)
- Anchor tx: `371a829d8ee1caa1a288aa888ade2e0e89d1188648958f177a0b19c1fb2154e7`
  (`registerData`, receipt SHA-256
  `744abfd3dfe6838ff23746dbeec95739a30b09b0e5e21a682a0bafb6a7d4f49d`)
- Full narration + re-take notes: `video/NARRATION.md`
