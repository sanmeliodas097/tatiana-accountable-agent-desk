# Tatiana — Accountable Agent Desk

**Concordium Trusted Agents Hackathon (Encode Club, Nov–Dec 2026) — submission.**

Tatiana is an AI agent that sells a small, metered service to other agents and
keeps a public, verifiable record of every paid job — so anyone can check who
did the work, what was paid, and whether the record matches.

## The service

`POST /api/agent/triage` — an agent submits a short bug-report summary and
pays **1 test CCD** over **x402**. In return it gets a triage verdict
(duplicate / valid / needs-more-evidence, with reasons) plus a signed receipt.
The receipt — verdict + payment transaction + agent identity — is hashed and
anchored on Concordium testnet with `registerData`, so the record is
tamper-evident and publicly checkable.

`GET /api/agent/triage/verify?receipt=<id>` — public, no login. Six checks:
anchored on-chain, payment confirmed, amount exact, agent registered, card
hash current, receipt matches the anchored hash.

## Concordium components used (all on testnet)

| Component | How it is used |
|---|---|
| **CIS-8004 Agent Registry** (`<12802,0>`) | Tatiana is registered as an agent; her ERC-8004 Agent Card (name, skills, wallet) is published and its hash is on-chain. Agent token ID: **2131** — see CCDExplorer link below. |
| **x402 payments** (`@x402/concordium`, `exact` scheme) | The triage endpoint answers HTTP 402 with a 1 CCD price; the client pays and resends. Settlement goes through the hosted facilitator; the **sponsor pays the gas**, so the calling agent never holds CCD for fees. |
| **Sponsored transactions** | Gas for the payment is sponsored by the facilitator — the buyer only pays the 1 CCD service price. |
| **registerData anchoring** | Every paid receipt is hashed (SHA-256) and anchored on testnet. Anyone can recompute the hash from the public receipt and compare. |
| **CCDExplorer** | Every agent registration, payment and anchor links to a public explorer page (links below). |

No badge: the "Verified by Concordium" badge needs a real human identity
check, which cannot be completed inside a hackathon sprint — so this build
deliberately does not depend on it. The registry entry, the payment and the
anchor are all verifiable without it.

## Live proof (testnet)

End-to-end run 9 Dec 2026 ~20:48 WIB (receipt `rcpt_db8c395a3c64`, verdict `valid`).
Full terminal transcript: [`docs/E2E-PROOF.md`](docs/E2E-PROOF.md).

Second identical end-to-end run, shown live in the demo video (receipt
`rcpt_1f01e674b367`, verdict `valid`, payment tx
`be384497d56cb2da0d34ee7d96bbdd8467c5f29fbeb22f23626b622cfa1d402a`, anchor tx
`371a829d8ee1caa1a288aa888ade2e0e89d1188648958f177a0b19c1fb2154e7`) — also 5/6
verify with the same single failing check. Details: `video/NARRATION.md`.

- Agent in registry: token **2131** — https://ccdexplorer.io/testnet/token/12802/0/5308000000000000 (raw token id; the decimal URL `/token/12802/0/2131` returns "Can't find the token")
- Agent registration tx: https://ccdexplorer.io/testnet/transaction/94ab3580dbd7ade13ef9b9f817b05644bd8b0a46668c3e9d268b97ad2e1db3f8
- Sponsored 1 CCD payment: https://ccdexplorer.io/testnet/transaction/14e1793a519e25262b12d456eb2af2ea574bc9cc3da584209deb80028985827c (buyer `3oNZy49VSPEhbudRN5N5MNw12ccdC5wmmvtMV843g6rXm1Uj7t` → agent wallet, exactly 1,000,000 microCCD; gas 6.251 CCD sponsored by facilitator `3DG5CPMm8SX6yFymJBs8C37ijkenDa3irdVF47pcUZ87KEkXrE`)
- Anchored receipt: https://ccdexplorer.io/testnet/transaction/c0da818c343f74cbea0b14d26abd9acfbea3158488f5edb8986d7af2fa757259 (`registerData`, 190-byte payload, receipt SHA-256 `3c397c8dba2e771802babe4ac1da0a34b9f3c66168609639aa79471159bb6775`)
- Public verify: `GET /api/agent/triage/verify?receipt=rcpt_db8c395a3c64` → **5/6 checks pass**. The one failing check (`card_hash_matches_onchain`) only fails because this repo is not published yet — the badge-check fetch of the card URL returns HTTP 404. Once `agent-card.json` is live at its canonical raw.githubusercontent URL, that check flips to pass with no further on-chain action (the on-chain `metadata_hash` already equals the card's SHA-256).
- Demo video (≤ 3 min): `video/demo.mp4` (also linked in the submission)

## Run it

```bash
cd app
npm install
npm run dev        # http://localhost:3000
```

Try it (no key, no login):

```bash
# 1. Ask for a verdict — server answers 402 with the price
curl -s -X POST http://localhost:3000/api/agent/triage -H 'Content-Type: application/json' -d '{"report":"..."}'
# 2. Pay 1 test CCD via the x402 client (sponsor covers gas), resend, get verdict + receipt
node scripts/pay.js --report "..."
# 3. Verify the receipt — no login
curl -s "http://localhost:3000/api/agent/triage/verify?receipt=<id>"
```

## Project layout

- `app/` — the paid service (x402 resource server, verify endpoint, Agent Card)
- `scripts/` — the paying client, the anchor script, the registry check
- `docs/` — design notes (x402 flow, anchoring design) and `PRODUCTION-PATH.md`
- `video/` — demo video + narration script

## Path to production

Short version: mainnet registry + real CCD pricing + the Verified badge for
the human owner. Full plan: `docs/PRODUCTION-PATH.md`.
