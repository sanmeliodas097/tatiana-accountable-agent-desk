# CHAIN.md — Tatiana / Concordium Trusted Agents (testnet proof)

> Status: **SELESAI (on-chain)** — akun testnet dibuat headless, didanai faucet,
> agent terdaftar di CIS-8004 Registry testnet `<12802,0>` sebagai **token 2131**,
> status **Active**, URI + hash sudah ter-pin saat registrasi.
> **End-to-end JUGA SELESAI 9 Des 2026 ~20:48 WIB** (lihat §7): buyer kedua dibuat +
> faucet, pembayaran x402 1 CCD berhasil, receipt di-anchor via `registerData`,
> verify publik **5/6 pass** — satu-satunya check yang fail adalah hash card,
> yang hanya menunggu repo GitHub live (fetch 404).
> Satu langkah tersisa di luar kendali chain ini: **repo GitHub publik
> `tatiana-accountable-agent-desk` belum dibuat** — sampai `agent-card.json`
> ter-host byte-persis di URL kanonis, `badge_valid` masih `false` (card fetch 404).
> Tidak ada aksi on-chain lagi yang dibutuhkan setelah repo live.

## 1. Akun testnet (headless — berhasil)

| Item | Nilai |
|---|---|
| Akun (owner + agent wallet) | `4QBqacePC9G3vFgF7CboJQQvVd3RgAumLjJXrY7H55uF8CG8dm` |
| Network | Concordium **testnet** (`ccd:4221332d34e1694168c2a0c0b3fd0f27`) |
| Identity provider | Test IDP / Concordium testnet IP, `ipIdentity 0` (tanpa dokumen asli; atribut dummy test) |
| Credential deployment tx | `8794bd9ece24548768782d953dbdfbd60bd8fd551729479fd52831eeea9a37cd` — finalized, `success` |
| Faucet | `PUT /v0/testnetGTUDrop/<address>` → **20.000 CCD** (submission `9a6431e4ee3a166e5b0a5d276d2b2477550bd704c8c1d8599ef09df396e92d73`) |
| Saldo setelah registrasi | **19.974,06 CCD** (register cost 25,939189 CCD) |
| Key file | `~/.config/concordium-testnet/tatiana-testnet.json` (mode **0600**; berisi mnemonic 24 kata, account signing key, identity object — **JANGAN print / commit / share**) |

### Cara pembuatan (terverifikasi terhadap docs + contoh resmi Concordium)

Flow mengikuti contoh wallet resmi `Concordium/concordium-node-sdk-js`
(`examples/wallet`: `CreateIdentity.tsx`, `util.ts`, `CreateAccount.tsx`) dan
`@concordium/web-sdk@12.1.0`:

1. `GET wallet-proxy.testnet.concordium.com/v1/ip_info` → pilih ipIdentity 0.
2. `createIdentityRequestWithKeys` (HD wallet dari mnemonic fresh, `arThreshold = 2`).
3. `GET <issuanceStart>?scope=identity&response_type=code&redirect_uri=…&state=…`
   → 302 ke `id-verifier.testnet.concordium.com/api/verify/v1/<id_cred_pub>/<sig>`.
4. Halaman verifier adalah form HTML biasa ("Test Identity Provider", ada tombol
   "Fill random test values") → submit `POST /api/submit` dengan atribut dummy test
   → 302 ke `id-service…/api/v1/identity/create/<hex>?expiry=…`
   → 302 ke `redirect_uri#code_uri=https://id-service…/api/v1/identity/<hex>`.
5. Poll `code_uri` sampai `status=done` → identity object.
6. `createCredentialPayloadNoSeed` → `signCredentialTransaction` →
   `sendCredentialDeploymentTransaction` → alamat dari `getAccountAddress(credId)`.

Catatan: repo pihak ketiga DSP-AID **tidak dipakai sama sekali** (tidak di-clone,
tidak dieksekusi, tidak disalin) sesuai peringatan tugas. Semua langkah di atas
berasal dari docs resmi + repo resmi Concordium.

Script (dapat diulang): `chain/01-create-account.mjs`, `chain/02-submit-contract.mjs`.

## 2. Agent Card ERC-8004 (byte-final — JANGAN diubah)

| Item | Nilai |
|---|---|
| File lokal | `agent-card.json` (root proyek, 2380 byte) |
| URL kanonis | https://raw.githubusercontent.com/sanmeliodas097/tatiana-accountable-agent-desk/main/agent-card.json |
| SHA-256 | `7b713265001749037da7007f79fc64c3117ba5e071c449ef77e00a78158bafeb` |
| Nama | Tatiana |
| Skills | `triage-verdict` — paid triage verdicts (duplicate / valid / needs-more-evidence) + signed receipt anchored on-chain |
| Dibangun via | MCP `build_agent_card` (testnet, `token_id: null` pre-mint) — hash lokal terverifikasi sama dengan hash MCP |

**PENTING:** file ini byte-final. Hash di atas = hash yang ter-pin on-chain.
Jangan reformat / edit isinya. Kalau nama repo berubah, JANGAN edit file ini —
update URL-nya on-chain via `setAgentURI` (dan host ulang byte yang sama di URL baru).

## 3. Registrasi agent (CIS-8004 Registry testnet `<12802,0>`)

| Item | Nilai |
|---|---|
| Token ID | **2131** |
| Token address (CIS-2) | `JyP9VTH9Qve8H8cdVgn2a` |
| Owner account | `4QBqacePC9G3vFgF7CboJQQvVd3RgAumLjJXrY7H55uF8CG8dm` |
| Agent wallet | `4QBqacePC9G3vFgF7CboJQQvVd3RgAumLjJXrY7H55uF8CG8dm` (= owner; `payTo` x402 = akun ini) |
| Status | **Active** |
| `agent_uri` on-chain | https://raw.githubusercontent.com/sanmeliodas097/tatiana-accountable-agent-desk/main/agent-card.json |
| `metadata_hash` on-chain | `7b713265001749037da7007f79fc64c3117ba5e071c449ef77e00a78158bafeb` (= SHA-256 card) |
| Registered at | 2026-12-09T13:42:04Z (block 51882128) |
| Register tx | `94ab3580dbd7ade13ef9b9f817b05644bd8b0a46668c3e9d268b97ad2e1db3f8` — finalized, `success`, cost 25,939189 CCD |

Dibangun via MCP `build_register` (parameter hex + `suggested_energy` 30000),
ditandatangani + disubmit dengan `@concordium/web-sdk@12.1.0`
(`Transaction.updateContract`, `CIS-8004.register`).

**`setAgentURI` TIDAK diperlukan** — `register` sudah membawa `agent_uri` +
`metadata_hash` sekaligus, keduanya sudah ter-pin. Dipakai hanya bila URL/hash
berubah di kemudian hari.

## 4. Link verifikasi

- Agent di registry: https://ccdexplorer.io/testnet/token/12802/0/5308000000000000 (raw token id; URL desimal `/token/12802/0/2131` me-return "Can't find the token")
- Register tx: https://ccdexplorer.io/testnet/transaction/94ab3580dbd7ade13ef9b9f817b05644bd8b0a46668c3e9d268b97ad2e1db3f8
- Credential deployment tx: https://ccdexplorer.io/testnet/transaction/8794bd9ece24548768782d953dbdfbd60bd8fd551729479fd52831eeea9a37cd
- Akun: https://ccdexplorer.io/testnet/account/4QBqacePC9G3vFgF7CboJQQvVd3RgAumLjJXrY7H55uF8CG8dm
- Badge check: https://agent-registry-mcp.concordium.com/v1/badge-check/JyP9VTH9Qve8H8cdVgn2a?network=testnet
- Agent card (belum live — repo belum ada): https://raw.githubusercontent.com/sanmeliodas097/tatiana-accountable-agent-desk/main/agent-card.json

## 5. Status badge-check (9 Des 2026 ~20:45 WIB)

`badge_valid: false` — **BUKAN karena on-chain salah**, melainkan semata-mata
karena card belum ter-host:

- `on_chain_agent_found: true`, `status_active: true`, `has_agent_uri: true`
- `card_fetched: false` — card URL return **HTTP 404** (repo belum dibuat)
- `hash_matches_on_chain: false` — yang ter-hash adalah body "404: Not Found"
  (`d5558cd4…`), bukan card
- `verify_agent_card` (token 2131): `match: false`, alasan sama (fetch 404)

**Yang harus dilakukan parent agent:** buat repo publik
`sanmeliodas097/tatiana-accountable-agent-desk`, push `agent-card.json` byte-persis
ke `main` (root path), lalu cek ulang badge-check — diharapkan `badge_valid: true`
tanpa tx tambahan. (Catatan MCP: card pre-mint ini punya `tokenAddress: null` di
blok badge extension; bila nanti ingin card berisi token address, bangun ulang via
`build_agent_card` dengan `token_id: 2131`, host ulang, lalu pin hash baru via
`build_set_agent_uri` — itu PERUBAHAN card, hanya bila parent memutuskan.)

## 6. Yang TIDAK dilakukan

- Tidak ada tx mainnet. Tidak ada dana nyata. Tidak ada KYC / dokumen asli.
- Wallet utama user tidak disentuh.
- "Verified by Concordium" (badge identitas manusia / ZK) sengaja di luar scope,
  sesuai README.

## 7. Akun buyer + end-to-end proof (9 Des 2026 ~20:44–21:05 WIB)

### 7.1 Akun buyer (testnet kedua, ≠ seller)

| Item | Nilai |
|---|---|
| Akun buyer | `3oNZy49VSPEhbudRN5N5MNw12ccdC5wmmvtMV843g6rXm1Uj7t` |
| Credential deployment tx | `6dccc5be0e71e49454e5cf118cd81c7b6e3c44392229470aa75333b1f0113ae1` — finalized |
| Faucet | `PUT /v0/testnetGTUDrop/<address>` → **20.000 CCD** (submission `351d5d5210a76ef0109e51ecda9e0b7fc3e225c9762e095c0dc7f8f848a4adb0`). Catatan: PUT pertama ditolak "Account creation is not finalized" — tunggu ~45 detik setelah credential deployment, lalu ulang. |
| Saldo setelah pembayaran | **19.999 CCD** (20.000 − 1 CCD harga triage; gas disponsori facilitator) |
| Key file | `~/.config/concordium-testnet/buyer-testnet.json` (mode **0600**; **JANGAN print / commit / share**) |
| Script | `chain/01-create-buyer-account.mjs` (salinan `01-create-account.mjs` dengan `WALLET_FILE` + label buyer; output juga menyimpan spelling `{"address","privateKey"}` yang dipakai `scripts/pay.js`) |

### 7.2 Pembayaran x402 1 CCD — BERHASIL

`node scripts/pay.js --report "Reentrancy in withdraw()..." --key-file <buyer key>` →
verdict **`valid`**, receipt **`rcpt_db8c395a3c64`** (2026-12-09T13:48:36Z).

| Item | Nilai |
|---|---|
| Payment tx | `14e1793a519e25262b12d456eb2af2ea574bc9cc3da584209deb80028985827c` — **finalized** |
| Pengirim → penerima | buyer `3oNZy49…j7t` → agent `4QBqacePC9G3vFgF7CboJQQvVd3RgAumLjJXrY7H55uF8CG8dm` |
| Jumlah | tepat **1.000.000 microCCD (1 CCD)** |
| Gas | **disponsori facilitator** OpenTab `3DG5CPMm8SX6yFymJBs8C37ijkenDa3irdVF47pcUZ87KEkXrE` (biaya sponsor 6,251 CCD; buyer hanya keluar 1 CCD) |
| Link | https://ccdexplorer.io/testnet/transaction/14e1793a519e25262b12d456eb2af2ea574bc9cc3da584209deb80028985827c |

**Tiga bug integrasi yang ditemukan + diperbaiki saat E2E (semua di `app/`, bukan di chain):**

1. **`server.js` — header pembayaran salah.** `@x402/core@2.33.0` mengirim payload di header
   `PAYMENT-SIGNATURE` (via `encodePaymentSignatureHeader`); server hanya membaca
   `PAYMENT-RESPONSE`/`X-PAYMENT`, jadi selalu menjawab 402 lagi. Fix: baca
   `PAYMENT-SIGNATURE` dulu, dua spelling lama jadi fallback.
2. **`lib/x402.js` — `extra.sellerToken` wajib.** Facilitator OpenTab menolak verify dengan
   `missing_seller_token`, lalu `invalid_seller_token` ("must be a u64 decimal string").
   Fix: `extra.sellerToken = String(agentTokenId)` (`"2131"` — BUKAN token address
   base58) di `buildPaymentRequirements`.
3. **`lib/x402.js` — `payment-identifier` extension wajib.** Facilitator menolak verify
   dengan `missing_payment_identifier`. Fix: `buildPaymentRequired` kini menyertakan
   `extensions: { 'payment-identifier': { info: { id: <randomUUID per 402> } } }`;
   client meng-echo extension server ke payment payload.

### 7.3 Anchor receipt via `registerData` — BERHASIL

| Item | Nilai |
|---|---|
| Anchor tx | `c0da818c343f74cbea0b14d26abd9acfbea3158488f5edb8986d7af2fa757259` — **finalized** |
| Payload (190 byte, ≤ 256) | `{"v":1,"receipt":"rcpt_db8c395a3c64","sha256":"3c397c8dba2e771802babe4ac1da0a34b9f3c66168609639aa79471159bb6775","x402_tx":"14e1793a519e25262b12d456eb2af2ea574bc9cc3da584209deb80028985827c"}` |
| Receipt SHA-256 | `3c397c8dba2e771802babe4ac1da0a34b9f3c66168609639aa79471159bb6775` (= hash kanonis receipt; terverifikasi sama dengan isi event `DataRegistered` on-chain) |
| Biaya anchor | **6,428194 CCD** dari akun agent (saldo agent 19.974,060811 → 19.968,632617 setelah +1 CCD pembayaran − 6,428194 anchor; aritmetika menutup persis) |
| Link | https://ccdexplorer.io/testnet/transaction/c0da818c343f74cbea0b14d26abd9acfbea3158488f5edb8986d7af2fa757259 |

Catatan: `scripts/anchor.js` sempat crash di `waitForTransactionFinalization`
("Bad Gateway" sesaat dari proxy) **setelah** tx terkirim — tx-nya sendiri sudah
finalized on-chain. Receipt di `app/data/receipts.json` di-update langsung dengan
`anchorTxHash` + `anchorData` yang sama (tanpa kirim tx kedua).

### 7.4 Verify publik — 5/6 pass

`GET /api/agent/triage/verify?receipt=rcpt_db8c395a3c64` (9 Des 2026 ~21:05 WIB):

| # | Check | Status |
|---|---|---|
| 1 | `receipt_exists` | **pass** — receipt ditemukan, verdict=valid |
| 2 | `payment_confirmed` | **pass** — payment tx status=finalized |
| 3 | `amount_exact_1_ccd` | **pass** — transfer amount 1000000 microCCD found in tx |
| 4 | `agent_registered` | **pass** — agent token `JyP9VTH9Qve8H8cdVgn2a` found in registry |
| 5 | `card_hash_matches_onchain` | **fail** — card belum ter-host: badge-check fetch agent_uri → HTTP 404 (repo belum dibuat). On-chain `metadata_hash` sudah benar; check ini flip ke pass begitu repo live, tanpa tx tambahan. |
| 6 | `receipt_matches_anchor` | **pass** — anchor tx contains receipt hash `3c397c8dba2e7718…` |

**Dua bug `lib/verify.js` yang ditemukan + diperbaiki saat E2E:**

1. **`getBlockItemStatus` butuh objek `TransactionHash`, bukan string hex.**
   Meneruskan string membuat `toBuffer()` mengembalikan `undefined` dan protobuf
   writer melempar bare empty `Error` sebelum ada network call. Fix:
   `client.getBlockItemStatus(TransactionHash.fromHexString(txHash))`.
2. **`findAmounts` tidak mengenali `CcdAmount`.** web-sdk v12 menerjemahkan jumlah CCD
   jadi objek `{ microCcdAmount: <bigint> }`, bukan skalar `amount`. Fix: kumpulkan
   juga nilai di bawah key `microCcdAmount`. Plus: flag hash dibaca dari
   `checks.hash_matches_on_chain` (letak sebenarnya di respons badge-check), dan
   pesan fail check 5 kini membedakan "card belum ter-host (404)" vs "card diubah".

### 7.5 Konfigurasi app (siap jalan ulang)

`app/.env` terisi (tidak di-commit): `CONCORDIUM_AGENT_WALLET` = akun agent,
`CONCORDIUM_AGENT_TOKEN_ID=2131`, `CONCORDIUM_AGENT_TOKEN_ADDRESS=JyP9VTH9Qve8H8cdVgn2a`,
`CONCORDIUM_TESTNET_KEY_FILE` = key agent, `CONCORDIUM_BUYER_KEY_FILE` = key buyer.
`app/agent-card.json` diganti dari placeholder ke **salinan byte-persis**
`agent-card.json` root (SHA-256 `7b713265…58bafeb` terverifikasi sama) — file root
**tidak diubah**. `scripts/pay.js` + `scripts/anchor.js` juga menerima spelling
`accountSigningKey` dari key file native chain builder.
Transkrip lengkap: `docs/E2E-PROOF.md`.
