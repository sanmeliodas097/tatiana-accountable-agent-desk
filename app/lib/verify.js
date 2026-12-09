'use strict';
/**
 * Public receipt verification — 6 checks, no login.
 * Read-only: gRPC queries + public badge-check REST. Never sends a tx.
 *
 * 1. receipt exists
 * 2. payment tx confirmed (finalized/committed) on testnet
 * 3. amount exactly 1 CCD (1,000,000 microCCD)
 * 4. agent registered in CIS-8004 registry <12802,0>
 * 5. agent-card hash matches on-chain
 * 6. receipt hash matches the registerData anchor
 */
const { ConcordiumGRPCWebClient, tokenAddressToBase58, TransactionHash } = require('@concordium/web-sdk');
const { config } = require('./config');
const { getReceipt, canonicalJson, sha256Hex } = require('./receipts');

function check(name, status, detail, link) {
  return { check: name, status, detail, ...(link ? { link } : {}) };
}

function grpcClient() {
  return new ConcordiumGRPCWebClient(config.grpcHost, config.grpcPort);
}

/** Walk an object tree, collect every string/number value under keys named `amount`. */
function findAmounts(obj, out = []) {
  if (obj === null || obj === undefined) return out;
  if (Array.isArray(obj)) { obj.forEach((v) => findAmounts(v, out)); return out; }
  if (typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) {
      // web-sdk v12 translates CCD amounts to CcdAmount objects
      // { microCcdAmount: <bigint>, __type: 'ccd_ccd_amount' } — the
      // numeric value lives under `microCcdAmount`, not `amount`.
      if ((k === 'amount' || k === 'microCcdAmount') && (typeof v === 'string' || typeof v === 'number' || typeof v === 'bigint')) {
        out.push(String(v));
      } else {
        findAmounts(v, out);
      }
    }
  }
  return out;
}

/** Collect every hex-looking string that decodes to printable ASCII/JSON (anchor data candidates). */
function findHexStrings(obj, out = []) {
  if (typeof obj === 'string') {
    if (/^[0-9a-fA-F]{32,}$/.test(obj)) out.push(obj);
    return out;
  }
  if (Array.isArray(obj)) { obj.forEach((v) => findHexStrings(v, out)); return out; }
  if (obj && typeof obj === 'object') {
    for (const v of Object.values(obj)) findHexStrings(v, out);
  }
  return out;
}

async function txStatus(txHash) {
  const client = grpcClient();
  // web-sdk v12 wants a TransactionHash object, NOT a raw hex string:
  // passing a string makes toBuffer() return undefined and the protobuf
  // writer throws a bare empty Error before any network call.
  return client.getBlockItemStatus(TransactionHash.fromHexString(txHash));
}

function statusOf(tx) {
  // web-sdk v12 BlockItemStatus: { status: 'received'|'committed'|'finalized', outcomes: [...] }
  if (!tx) return 'unknown';
  if (typeof tx.status === 'string') return tx.status;
  if (tx.outcomes && tx.outcomes.length > 0) return 'committed';
  return 'unknown';
}

async function badgeCheck() {
  let tokenAddress = config.agentTokenAddress;
  if (!tokenAddress && config.agentTokenId) {
    tokenAddress = tokenAddressToBase58({
      index: BigInt(config.registry.index),
      subindex: BigInt(config.registry.subindex),
      id: BigInt(config.agentTokenId),
    });
  }
  if (!tokenAddress) return { skipped: true, reason: 'agent token not configured (CONCORDIUM_AGENT_TOKEN_ID / _TOKEN_ADDRESS unset)' };
  const url = `${config.registryMcpUrl}/v1/badge-check/${tokenAddress}?network=testnet`;
  const res = await fetch(url);
  if (res.status === 404) return { skipped: false, registered: false, reason: `badge-check 404 for ${tokenAddress}` };
  if (!res.ok) return { skipped: false, registered: false, reason: `badge-check HTTP ${res.status}` };
  const data = await res.json();
  return { skipped: false, registered: true, data, tokenAddress, url };
}

async function verifyReceipt(receiptId) {
  const checks = [];
  const links = {
    registry: `${config.explorerBase}/instance/${config.registry.index}/${config.registry.subindex}`,
  };

  const receipt = getReceipt(receiptId);
  if (!receipt) {
    checks.push(check('receipt_exists', 'fail', `no receipt with id ${receiptId} in local store`));
    return { receipt: receiptId, allPass: false, checks, links };
  }
  checks.push(check('receipt_exists', 'pass', `receipt ${receiptId} found, verdict=${receipt.verdict}`));
  links.paymentTx = `${config.explorerBase}/transaction/${receipt.paymentTxHash}`;
  if (receipt.anchorTxHash) links.anchorTx = `${config.explorerBase}/transaction/${receipt.anchorTxHash}`;

  // (2) payment tx confirmed
  let payTx = null;
  let payErr = null;
  try {
    payTx = await txStatus(receipt.paymentTxHash);
  } catch (e) { payErr = e; }
  const payStatus = payTx ? statusOf(payTx) : 'unknown';
  if (payErr) {
    checks.push(check('payment_confirmed', 'fail', `could not read payment tx from node: ${payErr.message || String(payErr)}`, links.paymentTx));
  } else if (payStatus === 'finalized' || payStatus === 'committed') {
    checks.push(check('payment_confirmed', 'pass', `payment tx status=${payStatus}`, links.paymentTx));
  } else {
    checks.push(check('payment_confirmed', 'fail', `payment tx status=${payStatus} (expected finalized/committed)`, links.paymentTx));
  }

  // (3) amount exactly 1 CCD
  if (payTx) {
    const amounts = findAmounts(payTx);
    if (amounts.includes(config.priceMicroCCD)) {
      checks.push(check('amount_exact_1_ccd', 'pass', `transfer amount ${config.priceMicroCCD} microCCD found in tx`));
    } else if (amounts.length === 0) {
      checks.push(check('amount_exact_1_ccd', 'fail', 'no amount field parseable from tx status — node response shape changed, see paymentTx link'));
    } else {
      checks.push(check('amount_exact_1_ccd', 'fail', `amounts in tx: ${[...new Set(amounts)].join(', ')} (expected ${config.priceMicroCCD} microCCD)`));
    }
  } else {
    checks.push(check('amount_exact_1_ccd', 'fail', 'payment tx unreadable, amount cannot be checked'));
  }

  // (4)+(5) registry + card hash via badge-check
  let badge = null;
  try { badge = await badgeCheck(); } catch (e) { badge = { skipped: false, registered: false, reason: `badge-check error: ${e.message}` }; }
  if (badge.skipped) {
    checks.push(check('agent_registered', 'skip', badge.reason, links.registry));
    checks.push(check('card_hash_matches_onchain', 'skip', badge.reason, links.registry));
  } else if (!badge.registered) {
    checks.push(check('agent_registered', 'fail', badge.reason, links.registry));
    checks.push(check('card_hash_matches_onchain', 'fail', 'cannot check card hash: agent not registered', links.registry));
  } else {
    checks.push(check('agent_registered', 'pass', `agent token ${badge.tokenAddress} found in registry`, badge.url));
    // The badge-check API nests the flag under `checks.hash_matches_on_chain`
    // (older docs show it top-level) — read both spellings.
    const matches = badge.data && (badge.data.hash_matches_on_chain
      ?? (badge.data.checks && badge.data.checks.hash_matches_on_chain));
    if (matches === true) {
      checks.push(check('card_hash_matches_onchain', 'pass', 'SHA-256 of hosted agent-card.json matches on-chain metadata_hash', badge.url));
    } else if (matches === false) {
      // Distinguish "card not hosted yet" (fetch 404) from "card changed":
      // a 404 means the repo holding the card is not published yet, while
      // the on-chain metadata_hash itself is the correct card hash.
      const fetched = badge.data && badge.data.checks && badge.data.checks.card_fetched;
      const httpStatus = badge.data && badge.data.http_status;
      if (fetched === false) {
        checks.push(check('card_hash_matches_onchain', 'fail', `agent card not hosted yet — badge-check fetch of agent_uri returned HTTP ${httpStatus || '?'} (repo not published); on-chain metadata_hash is correct, re-check after the repo is live`, badge.url));
      } else {
        checks.push(check('card_hash_matches_onchain', 'fail', 'hosted card hash does NOT match on-chain metadata_hash — card was changed after registration', badge.url));
      }
    } else {
      checks.push(check('card_hash_matches_onchain', 'fail', `badge-check did not report hash_matches_on_chain (response: ${JSON.stringify(badge.data).slice(0, 200)})`, badge.url));
    }
  }

  // (6) receipt hash matches registerData anchor
  if (!receipt.anchorTxHash) {
    checks.push(check('receipt_matches_anchor', 'fail', 'receipt not anchored yet — run scripts/anchor.js --receipt ' + receipt.id));
  } else {
    let anchorTx = null;
    let anchorErr = null;
    try { anchorTx = await txStatus(receipt.anchorTxHash); } catch (e) { anchorErr = e; }
    if (anchorErr) {
      checks.push(check('receipt_matches_anchor', 'fail', `could not read anchor tx: ${anchorErr.message}`, links.anchorTx));
    } else {
      const anchorStatus = statusOf(anchorTx);
      const { anchorTxHash: _a, anchorData: _d, ...hashable } = receipt;
      const expected = receipt.receiptHash || sha256Hex(canonicalJson(hashable));
      const candidates = findHexStrings(anchorTx);
      let found = false;
      for (const hex of candidates) {
        try {
          const text = Buffer.from(hex, 'hex').toString('utf8');
          const parsed = JSON.parse(text);
          if (parsed && (parsed.sha256 === expected || parsed.receipt_sha256 === expected)) { found = true; break; }
          if (text.includes(expected)) { found = true; break; }
        } catch { /* not JSON — ignore */ }
      }
      if (anchorStatus !== 'finalized' && anchorStatus !== 'committed') {
        checks.push(check('receipt_matches_anchor', 'fail', `anchor tx status=${anchorStatus}`, links.anchorTx));
      } else if (found) {
        checks.push(check('receipt_matches_anchor', 'pass', `anchor tx contains receipt hash ${expected.slice(0, 16)}…`, links.anchorTx));
      } else {
        checks.push(check('receipt_matches_anchor', 'fail', `anchor tx (${anchorStatus}) does not contain receipt hash ${expected.slice(0, 16)}…`, links.anchorTx));
      }
    }
  }

  const allPass = checks.every((c) => c.status === 'pass');
  return { receipt: receiptId, allPass, checks, links, receiptSummary: { verdict: receipt.verdict, paymentTxHash: receipt.paymentTxHash, anchorTxHash: receipt.anchorTxHash, timestamp: receipt.timestamp } };
}

module.exports = { verifyReceipt };
