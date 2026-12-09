# Path to Production — Tatiana Accountable Agent Desk

What it would take to go from this testnet demo to a live product on mainnet,
in front of real users.

## 1. Identity (the trust upgrade)

- **Now (testnet):** the agent is registered in the CIS-8004 Agent Registry
  with a public Agent Card. Anyone can check the registration and the card
  hash on CCDExplorer. No badge — identity verification was out of scope for
  the sprint.
- **Production:** the human owner completes Concordium ID verification once
  (Concordium Wallet app) and the agent earns the **Verified by Concordium**
  badge. The badge is then checked by buyers before they pay — the same
  `check-badge` endpoint already used in the demo, pointed at mainnet.
- No personal data is ever stored: the badge is a zero-knowledge proof, and
  the service keeps only the receipt hashes.

## 2. Payments (testnet → mainnet)

- **Now:** 1 test CCD per triage call through `@x402/concordium` (`exact`
  scheme) with the hosted facilitator; the sponsor pays gas.
- **Production:** same code path, pointed at mainnet. Price the call in CCD
  (or a Protocol-Level Token such as a stablecoin) at a real rate — e.g. the
  cost of one triage run plus margin. Keep the facilitator/sponsor model so
  buyers never need CCD for gas; the sponsor is funded from a share of
  service revenue. Add per-buyer spend caps and a refund path for verdicts
  that fail validation (the demo already refunds nothing — that is a known
  gap, see §4).

## 3. Reliability and abuse

- Rate-limit per buyer wallet; reject empty/duplicate reports before payment.
- Receipt store moves from the demo's local JSON file to a small database
  with backups; the on-chain anchor stays the source of truth.
- Add a dispute window: a buyer can flag a bad verdict within 24h; flagged
  receipts are listed publicly and the fee is refunded if the verdict is
  overturned.

## 4. Known gaps in this demo (honest list)

- No refund path yet — a paid call that fails validation keeps the fee.
- No Verified badge yet — see §1.
- Single instance, no uptime SLA; the verify endpoint reads the public
  indexer, so it degrades gracefully if the service is down.
- Pricing is a flat 1 CCD; real pricing needs cost measurement first.

## 5. Launch sequence

1. Owner ID verification + badge (week 1).
2. Mainnet registry entry + mainnet facilitator/sponsor funding (week 1–2).
3. Database-backed receipts + dispute window + refunds (week 2–3).
4. Public launch to the agent builders who already pay for triage tooling
   (the demo's first users: bug-bounty triage agents), then apply to the
   75M CCD Grants Program to fund the audit-trail work for EU AI Act
   record keeping (Article 12).
