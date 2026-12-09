'use strict';
/**
 * Receipt store — local JSON file only (data/receipts.json).
 * A receipt is the public record of one paid triage call.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { config } = require('./config');

function ensureStore() {
  fs.mkdirSync(path.dirname(config.receiptsPath), { recursive: true });
  if (!fs.existsSync(config.receiptsPath)) {
    fs.writeFileSync(config.receiptsPath, JSON.stringify({}, null, 2));
  }
}

function loadAll() {
  ensureStore();
  try {
    return JSON.parse(fs.readFileSync(config.receiptsPath, 'utf8'));
  } catch {
    return {};
  }
}

function saveAll(all) {
  ensureStore();
  fs.writeFileSync(config.receiptsPath, JSON.stringify(all, null, 2));
}

/** Canonical JSON: sorted keys, no whitespace surprises — this is what gets hashed. */
function canonicalJson(obj) {
  if (obj === null || typeof obj !== 'object') return JSON.stringify(obj);
  if (Array.isArray(obj)) return `[${obj.map(canonicalJson).join(',')}]`;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(',')}}`;
}

function sha256Hex(str) {
  return crypto.createHash('sha256').update(str, 'utf8').digest('hex');
}

function newReceiptId() {
  return `rcpt_${crypto.randomBytes(6).toString('hex')}`;
}

function createReceipt({ report, verdict, reasons, paymentTxHash, payer }) {
  const receipt = {
    id: newReceiptId(),
    timestamp: new Date().toISOString(),
    service: 'triage-verdict',
    price: { amount: config.priceMicroCCD, asset: 'CCD', network: config.network },
    agentWallet: config.agentWallet,
    agentTokenId: config.agentTokenId,
    reportHash: sha256Hex(String(report || '')),
    verdict,
    reasons,
    paymentTxHash,
    payer: payer || null,
    anchorTxHash: null,
    anchorData: null,
  };
  // Hash covers everything except the anchor fields (anchor comes later).
  const { anchorTxHash, anchorData, ...hashable } = receipt;
  receipt.receiptHash = sha256Hex(canonicalJson(hashable));
  const all = loadAll();
  all[receipt.id] = receipt;
  saveAll(all);
  return receipt;
}

function getReceipt(id) {
  return loadAll()[id] || null;
}

function updateReceipt(id, patch) {
  const all = loadAll();
  if (!all[id]) return null;
  Object.assign(all[id], patch);
  saveAll(all);
  return all[id];
}

module.exports = { createReceipt, getReceipt, updateReceipt, canonicalJson, sha256Hex, loadAll };
