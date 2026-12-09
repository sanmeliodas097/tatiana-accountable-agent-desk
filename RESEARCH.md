# Concordium Trusted Agents — Build Recipe (riset cepat)

- Riset: 9 Des 2026 ~20:30 WIB (time-box ~30 mnt). Deadline submit: **10 Des 2026 06:59 WIB** (~10 jam dari riset).
- Scope demo minimal: (1) registrasi agent di CIS-8004 testnet, (2) satu sponsored x402 payment **1 CCD**, (3) audit trail via `registerData`. Tanpa KYC/identitas asli, tanpa badge Verified manusia.
- Lingkungan terverifikasi: **Node v24.22.1, npm 10.9.4**, Linux VM, internet via proxy.
- Prinsip: JANGAN buat akun / kirim transaksi saat riset — semua di bawah ini resep untuk builder.

## 0. Konstanta (terverifikasi)

| Item | Nilai |
|---|---|
| Chain | Concordium **testnet**, CAIP-2 `ccd:4221332d34e1694168c2a0c0b3fd0f27` |
| Genesis hash | `4221332d34e1694168c2a0c0b3fd0f273809612cb13d000d5c2e00e85f50f796` |
| CIS-8004 Agent Registry (testnet) | **`<12802,0>`** — dikonfirmasi 3+ sumber independen + live badge-check |
| CIS-8 External Key Registry (testnet) | `<12801,0>` |
| CIS-8004 mainnet (referensi saja) | `<10082,0>` |
| gRPC testnet (v2 + gRPC-web) | `grpc.testnet.concordium.com:20000` (TLS) |
| Wallet proxy testnet | `https://wallet-proxy.testnet.concordium.com` |
| Faucet (direct) | `PUT https://wallet-proxy.testnet.concordium.com/v0/testnetGTUDrop/<ACCOUNT_ADDRESS>` |
| Agent Registry MCP | `https://agent-registry-mcp.concordium.com` (root 200; `initialize` OK, server `concordium-agent-registry-mcp v0.1.0`) |
| Badge check REST | `GET https://agent-registry-mcp.concordium.com/v1/badge-check/<TOKEN_ADDRESS>?network=testnet` — **live terverifikasi 9 Des 20:30 WIB**: token `JyP9Y4K7C7i2PmpLt1py3` (id 1757) → `badge_valid: true`, `hash_matches_on_chain: true` |
| x402 facilitator keyless (OpenTab) | `https://pay.useopentab.com/` — **live terverifikasi**: `GET /supported` → HTTP 200, `x402Version 2`, scheme `exact`, network `ccd:4221332d34e1694168c2a0c0b3fd0f27`, `extra.feePayer = 3DG5CPMm8SX6yFymJBs8C37ijkenDa3irdVF47pcUZ87KEkXrE` |
| x402 facilitator Concordium-hosted | `https://x402-facilitator.testnet.concordium.com/` — **401 `{"success":false,"error":"Unauthorized"}` tanpa API key**; key diterbitkan Concordium, tidak ada signup publik |
| CCDExplorer testnet | `https://ccdexplorer.io/testnet/transaction/<hash>`, `/account/<address>`, `/instance/12802/0` |
| `@x402/concordium` | **2.33.0** (latest, ~1 minggu lalu); deps `@x402/core ~2.33.0`, `@concordium/web-sdk ^12.0.0` |
| `@concordium/web-sdk` | **12.1.0** (latest) |

## 1. Akun testnet + CCD — headless dimungkinkan, browser adalah jalur dokumen resmi

**Fakta kunci:** testnet TIDAK butuh verifikasi identitas asli. Setiap akun Concordium tetap harus dibuat dari sebuah *identity object*, tapi di testnet identitas diterbitkan oleh **"Concordium testnet IP" (ipIdentity 0)** tanpa dokumen — atribut boleh dummy. Jadi "tanpa KYC" benar; "tanpa identity object" salah.

**Jalur browser (terdokumentasi resmi, pasti jalan):**
1. Install ekstensi **Concordium Wallet for Web** (Chromium) → buat wallet (24 kata).
2. Testnet → Request Identity → pilih `Concordium testnet IP` → Submit (tanpa edit atribut) → Create account.
3. Faucet di wallet: Activity → Request CCD → **2.000 CCD, sekali per ID** (butuh ID baru untuk drop berikutnya).
4. Export account keys (file `<address>.export`, berisi `signKey`/`verifyKey`) → kunci ini yang dipakai SDK/CLI. **Jangan print/upload key ke mana pun.**

**Jalur headless (tanpa browser) — ada, tapi fiddly:**
- Faucet bisa langsung via curl setelah alamat ada (tidak butuh browser):
  `curl -X PUT https://wallet-proxy.testnet.concordium.com/v0/testnetGTUDrop/<ACCOUNT_ADDRESS>`
  Menurut docs resmi, satu drop per akun (docs menyebut "one CCD drop per account" untuk endpoint ini; angka 2.000 CCD adalah jalur wallet UI). Coba PUT, cek saldo; ulangi hanya bila perlu.
- Pembuatan identity + akun headless: wallet-proxy menyediakan `GET /v1/ip_info` (daftar identity provider), lalu flow `createIdentityRequest` → verifikasi testnet IP → `createCredentialTransaction` (V1 credential) → deploy credential on-chain → alamat akun diturunkan dari `credId`. Semua ini adalah API publik di `@concordium/web-sdk` + `@concordium/rust-bindings` dan endpoint wallet-proxy publik. **Bukti pihak ketiga independen** (write-up Lumen, 30 Nov 2026): paket `DSP-AID/concordium-agent-registry-pack` (github.com/DSP-AID/concordium-agent-registry-pack, `run_all.mjs`, deps `@concordium/web-sdk 9.2.0` + `@concordium/rust-bindings 3.3.0`) membuktikan pipeline headless ini menghasilkan badge testnet dalam ~5–15 menit; token 1007 mereka lolos MCP `badge_valid: true`. Builder: pakai repo itu sebagai referensi/starting point, verifikasi ulang tiap langkah terhadap docs SDK resmi — JANGAN jalankan blind.
- `concordium-client` (CLI) **tidak bisa** membuat akun sendiri: ia hanya bisa *import* key hasil export wallet. Jadi CLI bukan jalan pintas pembuatan akun; SDK + wallet-proxy adalah jalannya.
- **Blokir browser di langkah ini:** hanya bila flow headless gagal (mis. form verifier berubah) → fallback ke Wallet for Web (butuh manusia ±10 menit).

## 2. CIS-8004 registrasi agent — kontrak `<12802,0>` terkonfirmasi

**Cara kerja (docs resmi `docs.concordium.com/en/mainnet/how-to/integrations/agent-registry.html`):**
1. **Buat Agent Card JSON** via MCP tool `build_agent_card` (nama, deskripsi, skills, owner account, URL hosting). Tool mengembalikan JSON + SHA-256 hash-nya.
2. **Host card di URL publik** — harus serve byte-persis JSON yang sama (tanpa reformat). Praktis: `raw.githubusercontent.com/<owner>/<repo>/main/agent-card.json` (butuh GitHub PAT hanya untuk push via Contents API; hosting lain — gist raw, Vercel static, dsb — juga bisa).
3. **Register on-chain** via MCP tool `build_register` dengan `agent_uri`, `metadata_hash_hex`, sender account. Tool mengembalikan **sign-ready transaction payload** — MCP TIDAK men-submit; builder sign + submit sendiri (wallet atau web-sdk).
4. **Konfirmasi** via `verify_agent_card` dengan `token_id` baru → `match: true` bila hash on-chain = hash card.
5. **Pinning (langkah penentu badge):** `setAgentURI` — set `agent_uri` + `metadata_hash` on-chain ke card yang sudah ter-host. Tanpa ini, badge-check tidak `badge_valid`.

**Entrypoint kontrak (spesifikasi CIS-8004, proposals.concordium.com/CIS/cis-8004.html):**
- `register`: parameter `agent_uri` (optional string), `metadata_hash` (optional 32-byte hash), `external_reference` (optional), `initial_metadata` (list key-value). Mendaftarkan = mint NFT CIS-2 (token id = nomor urut; contoh live: token 1007, 1482/1483, 1492–1498, 1757).
- `setAgentURI`: parameter `token_id`, `agent_uri`, `metadata_hash` — pin/re-pin URI + hash.
- `agentOf(token_id)` (view): mengembalikan `owner_account`, `agent_uri`, `metadata_hash`, `external_reference`, `agent_wallet`, `status` (Active/Revoked), `registered_at`.
- `setAgentWallet`: butuh bukti tanda tangan dari wallet baru (pesan kanonis 162 byte, domain `CIS-8004/v1/setAgentWallet`) — **tidak wajib untuk demo minimal** (agentWallet default = owner account; cukup bila `payTo` x402 = owner account).
- Token address/badge (CIS-4 v2): base58check dari `[0x02][index ULEB][subindex ULEB][token id 8-byte LE]` — contoh `JyP9Y4K7C7i2PmpLt1py3`.

**MCP server — tools terkonfirmasi live via `tools/list`:** `agent_of`, `agent_by_token_address`, `agent_by_external_reference`, `agent_history`, `agent_registry_capabilities`, (+ tools builder dari docs resmi: `build_agent_card`, `build_register`, `verify_agent_card`, `build_cis8_canonical_bytes`, `build_cis8_register`). **Tidak ada endpoint `register` langsung** — MCP hanya membangun payload; signing/submission tetap di builder. REST publik: `/v1/badge-check/<token>`, `/v1/get-badge-JSON/<token>`, `/v1/verify-agent-card/<token>` (parameter `?network=testnet`).
**Catatan scope:** `badge_valid: true` dari check-badge = kartu + hash cocok on-chain (ini yang dikejar demo). "Verified by Concordium" berbasis bukti identitas manusia (ZK) adalah lapisan terpisah dan **di luar scope** sesuai perintah.

## 3. x402 1 CCD — paket + facilitator keyless

- **Paket:** `npm install @x402/concordium@2.33.0` (+ `@x402/core` ikut sebagai dep). Skema `exact`, **V1 sponsored transactions**: pembeli menandatangani transfer CCD ke `payTo` dengan facilitator sebagai sponsor (slot sponsor kosong); facilitator verifikasi (9 aturan: format V1, sender, sponsor, recipient == payTo, jumlah persis, aset, expiry ≤600 dtk, tanda tangan Ed25519, payload aman), menambahkan tanda tangan sponsor, broadcast, tunggu finalisasi ConcordiumBFT ~10 dtk. **Pembeli tidak bayar gas — sponsor (facilitator) yang bayar.** Harga 1 CCD = 1.000.000 microCCD; tidak ada fee facilitator yang terdokumentasi (OpenTab menerapkan policy check: `payTo` harus = agentWallet seller — jadi set seller `payTo` = akun agent terdaftar).
- **Facilitator (pilih satu):**
  - **Utama (keyless): OpenTab `https://pay.useopentab.com/`** — tanpa API key. Ambil `feePayer` dari `GET /supported` saat runtime (jangan hardcode; sponsor bisa berubah). Endpoint x402 v2: `/supported`, `/verify`, `/settle`.
  - Fallback: Concordium-hosted `https://x402-facilitator.testnet.concordium.com/` — butuh `X-API-KEY` (diterbitkan Concordium; tidak ada signup publik → **blokir bila OpenTab mati dan key tidak ada**).
  - Fallback terakhir: self-host facilitator dari `@x402/concordium/exact/facilitator` + akun sponsor sendiri yang didanai faucet (butuh CCD untuk gas; akun sponsor = akun testnet biasa).
  - `x402.org/facilitator` (publik) **TIDAK mendukung Concordium**.
- **Contoh minimal (dari README paket, dipersingkat):**
  ```js
  // server — bangun PaymentRequirements (harga 1 CCD)
  import { ExactConcordiumScheme } from "@x402/concordium/exact/server";
  const scheme = new ExactConcordiumScheme();
  // + enhancePaymentRequirements() menyalin feePayer dari facilitator /supported ke requirements.extra.feePayer
  // client — bangun + sender-sign sponsored tx
  import { ExactConcordiumScheme } from "@x402/concordium/exact/client";
  import { buildBasicAccountSigner, AccountAddress } from "@concordium/web-sdk";
  const signer = { accountAddress: AccountAddress.fromBase58(process.env.CCD_ADDRESS),
                   signer: buildBasicAccountSigner(process.env.CCD_PRIVATE_KEY) };
  const clientScheme = new ExactConcordiumScheme(signer);
  // facilitator (bila self-host)
  import { ExactConcordiumScheme } from "@x402/concordium/exact/facilitator";
  import { toConcordiumFacilitatorSigner, getConcordiumGrpcUrl, parseGrpcUrl } from "@x402/concordium";
  // network testnet: CAIP-2 ccd:4221332d34e1694168c2a0c0b3fd0f27, gRPC grpc.testnet.concordium.com:20000
  ```
  Alur HTTP: `GET resource` → `402` + header `PAYMENT-REQUIRED` (berisi `extra.feePayer`) → client sign → kirim ulang dengan `PAYMENT-RESPONSE` → server `POST {facilitator}/verify` → `POST {facilitator}/settle` → `200` + resource. Simpan `transactionHash` dari hasil settle sebagai bukti.
- **Biaya sponsor:** gas dibayar facilitator; pembeli hanya keluar 1 CCD persis. Tidak ada deposit/fee lain yang terdokumentasi untuk OpenTab keyless.

## 4. registerData — audit trail

- SDK: `@concordium/web-sdk@12.1.0` (paket `@concordium/node-sdk` lama sudah dilebur ke web-sdk; pakai `Transaction` builder baru). Node: `ConcordiumGRPCWebClient` dari `@concordium/web-sdk/nodejs` ke `https://grpc.testnet.concordium.com:20000`.
- **Contoh minimal (docs resmi JS SDK v12, `pages/transactions.html`):**
  ```js
  import { Transaction, DataBlob, AccountAddress, SequenceNumber } from '@concordium/web-sdk';
  import { ConcordiumGRPCWebClient } from '@concordium/web-sdk/nodejs';
  const client = new ConcordiumGRPCWebClient('https://grpc.testnet.concordium.com', 20000);
  const sender = AccountAddress.fromBase58(process.env.CCD_ADDRESS);
  const { nonce } = await client.getNextAccountNonce(sender); // ambil nonce segar tiap tx
  const tx = Transaction.registerData({
      data: new DataBlob(Buffer.from(JSON.stringify({ v: 1, x402_tx: '<hash>', receipt_sha256: '<hex>' }), 'utf8')),
    })
    .addMetadata({ sender, nonce: SequenceNumber.create(nonce) })
    .build();
  const signed = await Transaction.signAndFinalize(tx, signer); // signer = buildBasicAccountSigner(key)
  const hash = await client.sendTransaction(signed);
  await client.waitForTransactionFinalization(hash);
  ```
- **Batas keras: `DataBlob` maks 256 byte.** Anchor **hash SHA-256** dari receipt JSON (format `CF1`-style: `{v, x402_tx, receipt_sha256, agent_token}`), bukan record lengkap. Satu `registerData` per event audit (payment → 1 tx; cukup 1 tx untuk demo).
- Biaya: dibayar pengirim dari saldo faucet (kecil, <0,1 CCD). Verifikasi: `https://ccdexplorer.io/testnet/transaction/<hash>` harus menampilkan `DataRegisteredSummary` / tipe RegisterData.

## 5. Urutan build yang disarankan (±2–3 jam kerja fokus)

1. **Akun (30–60 mnt, risiko utama):** coba headless via wallet-proxy + web-sdk (referensi: repo DSP-AID di §1); bila mentok >45 mnt → fallback browser Wallet for Web. Target: 2 akun (buyer + seller boleh sama akun? **Tidak** — x402 butuh pembeli ≠ penerima; buat 2 akun atau 1 akun + 1 alamat penerima kedua dari akun yang sama? Praktis: 2 akun terpisah, masing-masing faucet).
2. **Agent card + registrasi (30–45 mnt):** host card → `build_register` → submit → `setAgentURI` → cek `badge-check` → `badge_valid: true`. Daftarkan **seller** (payTo) dan idealnya buyer juga.
3. **x402 (30–45 mnt):** server 1 endpoint `GET /resource` harga 1 CCD via OpenTab facilitator → client bayar → simpan tx hash. Uji `GET /supported` dulu (sudah terverifikasi 200).
4. **registerData (15 mnt):** anchor `{x402_tx, receipt_sha256}` → simpan tx hash.
5. **Bukti submit:** 3 link CCDExplorer (register tx, x402 settle tx, registerData tx) + link badge-check + link card mentah. Simpan semua hash di satu file JSON.

## 6. Blokir yang butuh browser / manusia

| # | Blokir | Keterangan |
|---|---|---|
| B1 | Pembuatan akun bila headless gagal | Wallet for Web (Chromium) — install ekstensi, klik Request Identity → Create account → export key. ±10 mnt manusia. |
| B2 | GitHub PAT (opsional) | Hanya bila card di-host via GitHub Contents API. Alternatif tanpa PAT: gist raw / static host mana pun yang serve byte-persis. |
| B3 | API key facilitator Concordium | Hanya bila OpenTab down. Tidak ada signup publik; minta ke Concordium / self-host facilitator sendiri. |
| B4 | Submit hackathon itu sendiri | Portal/form Encode — belum diverifikasi dalam riset ini; parent perlu cek (kemungkinan butuh login GitHub + link repo + video demo ≤3 mnt). |
| B5 | "Verified" manusia / ZK proof | Sengaja di luar scope (butuh identitas asli + Web3 ID flow). Demo cukup registry + x402 + anchoring. |

## 7. Risiko & catatan

- Faucet wallet-UI (2.000 CCD/ID) vs endpoint GTU drop (docs: 1 drop/akun) — angka berbeda karena jalur berbeda; builder coba endpoint dulu, fallback UI bila kurang. Biaya per tx kecil; 2 akun × beberapa tx tetap muat.
- `register` tanpa `metadata_hash` (None) bisa dilakukan dulu, lalu `setAgentURI` untuk pin — urutan ini yang dipakai referensi pihak ketiga; tapi usahakan langsung pin hash yang benar agar badge-check langsung hijau.
- Agent card harus byte-persis: jangan reformat JSON setelah hash dihitung; hash = SHA-256 dari byte yang di-serve.
- Expiry tx x402 ≤600 dtk; nonce harus segar (`getNextAccountNonce`) tiap transaksi; tunggu finalisasi (~10 dtk) sebelum klaim sukses.
- Jangan pernah commit/print seed, `signKey`, atau PAT. Semua secret hanya via env lokal.
- Deadline 06:59 WIB 10 Des — sisakan ≥1 jam untuk penulisan submission + video demo (bila diminta portal).

## Sumber (primer, diverifikasi 9 Des 2026 ~20:30 WIB)

- docs.concordium.com — exchange onboarding (faucet PUT + testnet tanpa verifikasi identitas), setup-env (Wallet for Web + testnet IP), quick-start, agent-registry guide (`build_agent_card`/`build_register`/`verify_agent_card`), JS SDK v12 transactions (`Transaction.registerData`), CIS-8004 tech ref.
- proposals.concordium.com/CIS/cis-8004.html — spesifikasi `register`/`setAgentURI`/`agentOf`.
- registry.npmjs.org — `@x402/concordium@2.33.0`, `@concordium/web-sdk@12.1.0` (live query).
- github.com/x402-foundation/x402 — `specs/schemes/exact/scheme_exact_concordium.md` (flow + 9 aturan facilitator).
- github.com/vickman787/citeflowAI — `docs/CONCORDIUM-X402-DESIGN.md` (facilitator OpenTab keyless + fallback Concordium-hosted 401; live 1 CCD proof `ccdexplorer.io/testnet/transaction/cfdae6db…`), `docs/CONCORDIUM-ANCHORING-DESIGN.md` (registerData web-sdk 12.1.0, DataBlob ≤256).
- github.com/OoJae/opentab — OpenTab facilitator + `tab_bureau <13064,0>`.
- Live probe: `GET pay.useopentab.com/supported` → 200 (feePayer `3DG5CPMm8SX6yFymJBs8C37ijkenDa3irdVF47pcUZ87KEkXrE`); `GET x402-facilitator.testnet.concordium.com/supported` → 401; `POST agent-registry-mcp.concordium.com/mcp` initialize + tools/list → OK; `GET /v1/badge-check/JyP9Y4K7C7i2PmpLt1py3` → `badge_valid: true`.
- github.com/DSP-AID/concordium-agent-registry-pack + write-up independen (Lumen, 30 Nov 2026) — bukti headless identity + registrasi `<12802,0>` token 1007, `badge_valid: true`.
