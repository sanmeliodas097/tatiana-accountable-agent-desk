'use strict';
/**
 * x402 plumbing for the Concordium `exact` scheme (v2), via the OpenTab
 * keyless facilitator (sponsor pays gas — buyer only pays the 1 CCD price).
 *
 * Flow: POST without payment -> 402 + PAYMENT-REQUIRED header.
 * POST with PAYMENT-RESPONSE -> facilitator /verify -> /settle -> serve.
 */
const { ExactConcordiumScheme } = require('@x402/concordium/exact/server');
const { HTTPFacilitatorClient } = require('@x402/core/server');
const { config } = require('./config');

const scheme = new ExactConcordiumScheme();

let supportedCache = null; // { at, kinds }
const SUPPORTED_TTL_MS = 5 * 60 * 1000;

async function getSupportedKind() {
  const now = Date.now();
  if (supportedCache && now - supportedCache.at < SUPPORTED_TTL_MS) {
    return supportedCache.kind;
  }
  const res = await fetch(`${config.facilitatorUrl}/supported`);
  if (!res.ok) throw new Error(`facilitator /supported -> HTTP ${res.status}`);
  const supported = await res.json();
  const kind = (supported.kinds || []).find(
    (k) => k.scheme === 'exact' && k.network === config.network,
  );
  if (!kind) throw new Error(`facilitator does not support exact/${config.network}`);
  supportedCache = { at: now, kind };
  return kind;
}

async function buildPaymentRequirements(resourceUrl) {
  const kind = await getSupportedKind();
  const amount = await scheme.parsePrice(
    { amount: config.priceMicroCCD, asset: 'CCD' },
    config.network,
  );
  const base = {
    scheme: 'exact',
    network: config.network,
    asset: amount.asset,
    amount: amount.amount,
    payTo: config.agentWallet,
    maxTimeoutSeconds: 300,
    // OpenTab policy check: extra.sellerToken must name the paid agent
    // as a u64 DECIMAL STRING of the registry token id ("2131" — NOT the
    // base58 token address) or /verify rejects with missing/invalid_seller_token.
    // enhancePaymentRequirements merges the facilitator's feePayer into
    // extra alongside this.
    extra: config.agentTokenId ? { sellerToken: String(config.agentTokenId) } : {},
  };
  return scheme.enhancePaymentRequirements(base, kind, []);
}

function buildPaymentRequired(requirements, resourceUrl) {
  return {
    x402Version: 2,
    error: 'Payment Required',
    resource: {
      url: resourceUrl,
      description: 'Triage verdict for one bug-report summary (duplicate / valid / needs-more-evidence, with reasons).',
      mimeType: 'application/json',
      serviceName: 'Tatiana — Accountable Agent Desk',
    },
    // OpenTab /verify requires extensions["payment-identifier"].info.id
    // (missing_payment_identifier otherwise). The client echoes the
    // server-declared extensions into the payment payload; one fresh id
    // per 402 so each payment is uniquely identifiable.
    extensions: {
      'payment-identifier': { info: { id: require('node:crypto').randomUUID() } },
    },
    accepts: [requirements],
  };
}

function encodePaymentRequired(body) {
  return Buffer.from(JSON.stringify(body), 'utf8').toString('base64');
}

function decodePaymentResponse(headerValue) {
  const json = Buffer.from(headerValue, 'base64').toString('utf8');
  return JSON.parse(json);
}

function facilitatorClient() {
  return new HTTPFacilitatorClient({ url: config.facilitatorUrl, timeoutMs: 120000 });
}

/** Verify + settle a payment payload against our requirements. Returns settle response. */
async function verifyAndSettle(paymentPayload, requirements) {
  const client = facilitatorClient();
  const verifyRes = await client.verify(paymentPayload, requirements);
  if (!verifyRes || verifyRes.isValid !== true) {
    const reason = verifyRes?.invalidReason || verifyRes?.invalidMessage || 'payment verification failed';
    const err = new Error(`x402 verify failed: ${reason}`);
    err.code = 'VERIFY_FAILED';
    err.verifyResponse = verifyRes;
    throw err;
  }
  const settleRes = await client.settle(paymentPayload, requirements);
  if (!settleRes || settleRes.success !== true) {
    const reason = settleRes?.errorReason || settleRes?.errorMessage || 'settlement failed';
    const err = new Error(`x402 settle failed: ${reason}`);
    err.code = 'SETTLE_FAILED';
    err.settleResponse = settleRes;
    throw err;
  }
  return settleRes; // { success, transaction, network, payer, amount, ... }
}

module.exports = {
  buildPaymentRequirements,
  buildPaymentRequired,
  encodePaymentRequired,
  decodePaymentResponse,
  verifyAndSettle,
  facilitatorClient,
  getSupportedKind,
};
