#!/usr/bin/env node
'use strict';
/**
 * Anchor a paid receipt on Concordium testnet via registerData.
 *
 *   node scripts/anchor.js --receipt rcpt_<id> [--key-file <path>]
 *
 * Takes the receipt from data/receipts.json, hashes its canonical JSON
 * (SHA-256 — the same hash /verify recomputes), and anchors a small JSON
 * payload {v, receipt, sha256, x402_tx} in a registerData transaction.
 * DataBlob limit is 256 bytes — the payload is ~180 bytes by design.
 * Cost: <0.1 CCD, paid by the anchor (agent) account from faucet CCD.
 *
 * Agent key: env CONCORDIUM_TESTNET_KEY_FILE (built by the chain builder),
 * or --key-file <path>. Key file JSON: {"address","privateKey"} (also
 * accepts "accountAddress"/"signKey" wallet-export spellings).
 * If the key is not available yet, the script exits with a clear
 * "menunggu key" message — it is complete, just waiting on the key.
 */
const fs = require('node:fs');
const path = require('node:path');
const {
  Transaction, DataBlob, AccountAddress, SequenceNumber,
  buildBasicAccountSigner, ConcordiumGRPCWebClient,
} = require('@concordium/web-sdk');
const { config } = require('../lib/config');
const { getReceipt, updateReceipt, canonicalJson, sha256Hex } = require('../lib/receipts');

function parseArgs(argv) {
  const out = { receipt: null, keyFile: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--receipt') out.receipt = argv[++i];
    else if (a === '--key-file') out.keyFile = argv[++i];
    else if (a === '--help' || a === '-h') { usage(); process.exit(0); }
    else { console.error(`unknown arg: ${a}`); usage(); process.exit(2); }
  }
  return out;
}

function usage() {
  console.log([
    'Usage: node scripts/anchor.js --receipt <id> [--key-file <path>]',
    '',
    'Env: CONCORDIUM_TESTNET_KEY_FILE (JSON key file {"address","privateKey"}).',
    'If the key file is missing the script reports "menunggu key" and exits 2.',
  ].join('\n'));
}

function loadKey(keyFile) {
  const file = keyFile || process.env.CONCORDIUM_TESTNET_KEY_FILE;
  if (!file) return null;
  if (!fs.existsSync(file)) throw new Error(`key file not found: ${file}`);
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  const address = data.address || data.accountAddress;
  const privateKey = String(data.privateKey || data.signKey || data.private_key || data.accountSigningKey || '').replace(/^0x/, '');
  if (!address || !privateKey) throw new Error(`key file ${file} has no address/privateKey`);
  return { address, privateKey };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.receipt) { console.error('error: --receipt <id> is required'); usage(); process.exit(2); }

  const receipt = getReceipt(args.receipt);
  if (!receipt) { console.error(`error: no receipt ${args.receipt} in ${config.receiptsPath}`); process.exit(1); }
  if (receipt.anchorTxHash) {
    console.log(`receipt ${receipt.id} already anchored: ${receipt.anchorTxHash}`);
    console.log(`explorer: ${config.explorerBase}/transaction/${receipt.anchorTxHash}`);
    return;
  }

  const key = loadKey(args.keyFile);
  if (!key) {
    console.log('MENUNGGU KEY: CONCORDIUM_TESTNET_KEY_FILE belum tersedia (dibuat builder chain).');
    console.log('Script anchor.js sudah lengkap dan lolos syntax check — jalankan lagi setelah key ada:');
    console.log(`  CONCORDIUM_TESTNET_KEY_FILE=<path-ke-key.json> node scripts/anchor.js --receipt ${receipt.id}`);
    process.exit(2);
  }

  const { anchorTxHash: _a, anchorData: _d, ...hashable } = receipt;
  const receiptHash = receipt.receiptHash || sha256Hex(canonicalJson(hashable));
  const anchorData = { v: 1, receipt: receipt.id, sha256: receiptHash, x402_tx: receipt.paymentTxHash };
  const blob = Buffer.from(JSON.stringify(anchorData), 'utf8');
  if (blob.length > 256) throw new Error(`anchor payload ${blob.length} bytes exceeds DataBlob limit 256`);
  console.log(`anchoring receipt ${receipt.id} (${blob.length} bytes): ${JSON.stringify(anchorData)}`);

  const client = new ConcordiumGRPCWebClient(config.grpcHost, config.grpcPort);
  const sender = AccountAddress.fromBase58(key.address);
  const signer = buildBasicAccountSigner(key.privateKey);
  const { nonce } = await client.getNextAccountNonce(sender);
  const tx = Transaction.registerData({ data: new DataBlob(blob) })
    .addMetadata({ sender, nonce: SequenceNumber.create(nonce) })
    .build();
  const signed = await Transaction.signAndFinalize(tx, signer);
  const hash = await client.sendTransaction(signed);
  console.log(`sent registerData tx: ${hash}`);
  await client.waitForTransactionFinalization(hash);
  console.log(`finalized: ${config.explorerBase}/transaction/${hash}`);

  updateReceipt(receipt.id, { anchorTxHash: hash, anchorData });
  console.log(`receipt ${receipt.id} updated with anchorTxHash.`);
  console.log(`Verify: curl "http://localhost:${config.port}/api/agent/triage/verify?receipt=${receipt.id}"`);
}

main().catch((e) => { console.error(`anchor.js failed: ${e.message}`); process.exit(1); });
