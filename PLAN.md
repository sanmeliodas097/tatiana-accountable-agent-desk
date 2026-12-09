# Build plan — Concordium Trusted Agents (deadline 10 Des 2026 06:59 WIB)

Now: 9 Des 2026 ~20:35 WIB. Remaining: ~10.5 hours.

## Concept
**Tatiana — Accountable Agent Desk.** x402-payable triage-verdict service
(1 test CCD/call, sponsor pays gas), agent registered in CIS-8004 registry
testnet <12802,0>, every paid receipt SHA-256 anchored via registerData,
public /verify endpoint. No Verified badge (needs real human ID check —
out of scope, stated honestly in README).

## Timeline (WIB)
- ~20:30 Spek terverifikasi (Encode Club page + email drakenkun81). DONE.
- ~20:30–21:15 Riset teknis (subagent): testnet account headless? registry
  mechanics? @x402/concordium facilitator keyless? registerData? → RESEARCH.md
- ~21:15–02:00 Build (subagent builder): app + scripts + README + tests
  end-to-end lokal (402 → pay → verdict → anchor → verify).
- ~02:00–03:30 Testnet proof: faucet CCD, register agent, live paid call,
  anchor tx, kumpulkan semua CCDExplorer link.
- ~03:30–05:00 Video demo ≤3 menit (narasi TTS + rekaman demo nyata).
- ~05:00–06:00 Repo publik GitHub sanmeliodas097 + submit di Encode Club
  (butuh parent agent: GitHub connector + browser Encode Club).
- 06:59 Deadline. Buffer ~1 jam.

## Gating blockers (need parent agent / user — NOT solvable by subagents)
1. **Encode Club: can a new project still be created/submitted after
   Checkpoint 1 (22 Nov)?** Needs browser login to Encode Club. CHECK FIRST —
   if no, stop the build.
2. **GitHub repo publik** under sanmeliodas097 — parent via GitHub connector.
3. **Concordium testnet account** — if headless creation is impossible,
   needs browser wallet extension (user/parent action).

## Rules
- Gratis/testnet only. No main wallet, no real funds, no KYC.
- No keys/seeds printed anywhere. Testnet keys stay in local files, never in repo.
- Video shows the REAL demo, not mockups.
