#!/usr/bin/env node
'use strict';
/**
 * x402 paying client for Tatiana's triage service.
 *
 *   node scripts/pay.js --report "Reentrancy in withdraw(), no checks-effects-interactions. Steps to reproduce: ... Impact: funds can be drained." [--server http://localhost:3000]
 *
 * Flow: POST report -> 402 -> build + sender-sign a V1 sponsored tx
 * (facilitator sponsors gas, buyer only pays 1 CCD) -> resend with
 * PAYMENT-RESPONSE -> print verdict + receipt.
 *
 * Buyer key: env CCD_ADDRESS + CCD_PRIVATE_KEY (64-hex Ed25519), or a key
 * file JSON: {"address": "...", "privateKey": "..."} (also accepts
 * "accountAddress"/"signKey" wallet-export spellings).
 *   --key-file <path>  (default: env CONCORDIUM_BUYER_KEY_FILE)
 * Key file path may also be set via CONCORDIUM_TESTNET_KEY_FILE.
 */
const fs = require('node:fs');
const path = require('node:path');
const { ExactConcordiumScheme } = require('@x402/concordium/exact/client');
const { x402Client, x402HTTPClient } = require('@x402/core/client');
const { buildBasicAccountSigner, AccountAddress } = require('@concordium/web-sdk');

const TESTNET_CAIP2 = 'ccd:4221332d34e1694168c2a0c0b3fd0f27';

function parseArgs(argv) {
  const out = { server: process.env.TRIAGE_SERVER || 'http://localhost:3000', report: null, keyFile: null, out: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--report') out.report = argv[++i];
    else if (a === '--server') out.server = argv[++i];
    else if (a === '--key-file') out.keyFile = argv[++i];
    else if (a === '--out') out.out = argv[++i];
    else if (a === '--help' || a === '-h') { usage(); process.exit(0); }
    else { console.error(`unknown arg: ${a}`); usage(); process.exit(2); }
  }
  return out;
}

function usage() {
  console.log([
    'Usage: node scripts/pay.js --report "..." [--server <url>] [--key-file <path>] [--out <file>]',
    '',
    'Env: CCD_ADDRESS + CCD_PRIVATE_KEY, or CONCORDIUM_BUYER_KEY_FILE pointing at a',
    'JSON key file {"address","privateKey"}. Only testnet CCD — never a main wallet.',
  ].join('\n'));
}

function loadBuyerKey(keyFile) {
  let address = process.env.CCD_ADDRESS;
  let privateKey = process.env.CCD_PRIVATE_KEY;
  const file = keyFile || process.env.CONCORDIUM_BUYER_KEY_FILE || process.env.CONCORDIUM_TESTNET_KEY_FILE;
  if (file) {
    if (!fs.existsSync(file)) throw new Error(`key file not found: ${file}`);
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    address = address || data.address || data.accountAddress;
    privateKey = privateKey || data.privateKey || data.signKey || data.private_key || data.accountSigningKey;
  }
  if (!address || !privateKey) {
    throw new Error('buyer key missing: set CCD_ADDRESS + CCD_PRIVATE_KEY, or pass --key-file <path>');
  }
  return { address, privateKey: String(privateKey).replace(/^0x/, '') };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.report) { console.error('error: --report "..." is required'); usage(); process.exit(2); }
  const server = args.server.replace(/\/$/, '');
  const url = `${server}/api/agent/triage`;

  const { address, privateKey } = loadBuyerKey(args.keyFile);
  console.log(`buyer: ${address}`);
  console.log(`server: ${url}`);

  // 1. Ask — expect 402.
  let res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ report: args.report }),
  });
  if (res.status !== 402) {
    const body = await res.text();
    throw new Error(`expected 402, got ${res.status}: ${body.slice(0, 500)}`);
  }
  const header = res.headers.get('PAYMENT-REQUIRED');
  let paymentRequired;
  if (header) {
    const httpClientProbe = new x402HTTPClient(new x402Client());
    paymentRequired = httpClientProbe.getPaymentRequiredResponse((n) => (n.toLowerCase() === 'payment-required' ? header : null), await res.json().catch(() => undefined));
  } else {
    paymentRequired = await res.json();
  }
  const req0 = paymentRequired.accepts && paymentRequired.accepts[0];
  console.log(`402: pay ${req0.amount} ${req0.asset} (${Number(req0.amount) / 1e6} CCD) to ${req0.payTo} on ${req0.network}`);
  console.log(`facilitator sponsors gas (feePayer ${req0.extra && req0.extra.feePayer}) — buyer only pays the 1 CCD price.`);

  // 2. Build + sender-sign the sponsored payment.
  const signer = {
    accountAddress: AccountAddress.fromBase58(address),
    signer: buildBasicAccountSigner(privateKey),
  };
  const client = x402Client.fromConfig({
    schemes: [{ network: TESTNET_CAIP2, client: new ExactConcordiumScheme(signer) }],
    spendControls: false, // demo client: no spend cap beyond the 1 CCD requirement
  });
  const httpClient = new x402HTTPClient(client);
  const payload = await httpClient.createPaymentPayload(paymentRequired);
  const payHeaders = httpClient.encodePaymentSignatureHeader(payload);
  console.log('payment payload built and signed as sender (sponsor slot left for facilitator).');

  // 3. Resend with proof of payment.
  res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...payHeaders },
    body: JSON.stringify({ report: args.report }),
  });
  const body = await res.json().catch(async () => ({ raw: await res.text() }));
  if (res.status !== 200) {
    console.error(`paid request failed: HTTP ${res.status}`);
    console.error(JSON.stringify(body, null, 2));
    process.exit(1);
  }
  console.log('\n=== VERDICT ===');
  console.log(`verdict : ${body.verdict}`);
  for (const r of body.reasons || []) console.log(`reason  : ${r}`);
  console.log(`receipt : ${body.receipt && body.receipt.id}`);
  console.log(`pay tx  : ${body.settlement && body.settlement.transaction}`);
  console.log(`explorer: ${body.settlement && body.settlement.explorer}`);
  if (args.out) {
    fs.writeFileSync(args.out, JSON.stringify(body, null, 2));
    console.log(`saved full response to ${args.out}`);
  }
  console.log(`\nVerify it (public, no login): curl "${server}/api/agent/triage/verify?receipt=${body.receipt && body.receipt.id}"`);
}

main().catch((e) => { console.error(`pay.js failed: ${e.message}`); process.exit(1); });
