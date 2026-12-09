'use strict';
/**
 * Tatiana — Accountable Agent Desk.
 * x402-payable triage service (1 test CCD) on Concordium testnet.
 */
const express = require('express');
const fs = require('node:fs');
const path = require('node:path');
const { config } = require('./lib/config');
const { triage } = require('./lib/triage');
const { createReceipt } = require('./lib/receipts');
const {
  buildPaymentRequirements,
  buildPaymentRequired,
  encodePaymentRequired,
  decodePaymentResponse,
  verifyAndSettle,
} = require('./lib/x402');
const { verifyReceipt } = require('./lib/verify');

const app = express();
app.use(express.json({ limit: '64kb' }));

const TRIAGE_PATH = '/api/agent/triage';

app.get('/', (req, res) => {
  res.json({
    service: 'Tatiana — Accountable Agent Desk',
    description: 'x402-payable triage-verdict service. One bug-report summary in, one verdict out — 1 test CCD, sponsor pays gas.',
    network: config.network,
    registry: `CIS-8004 <${config.registry.index},${config.registry.subindex}> (testnet)`,
    price: { amount: config.priceMicroCCD, asset: 'CCD' },
    agentWallet: config.agentWallet,
    agentTokenId: config.agentTokenId,
    endpoints: {
      agentCard: '/.well-known/agent-card.json',
      triage: `POST ${TRIAGE_PATH}  (answers 402, pay 1 CCD via x402, resend)`,
      verify: `GET ${TRIAGE_PATH}/verify?receipt=<id>  (public, no login)`,
    },
    explorer: config.explorerBase,
  });
});

// Agent Card — served byte-exact, never re-serialized (the on-chain hash
// must match these exact bytes). Do NOT edit after registration.
app.get('/.well-known/agent-card.json', (req, res) => {
  if (!fs.existsSync(config.cardPath)) {
    return res.status(404).json({ error: 'agent-card.json not found — chain builder has not delivered it yet' });
  }
  res.setHeader('Content-Type', 'application/json');
  res.sendFile(config.cardPath);
});

app.post(TRIAGE_PATH, async (req, res) => {
  const report = req.body && typeof req.body.report === 'string' ? req.body.report : '';
  if (!report.trim()) {
    return res.status(400).json({ error: 'body must be JSON with a non-empty string field "report"' });
  }
  const resourceUrl = `${req.protocol}://${req.get('host')}${TRIAGE_PATH}`;

  // x402 v2 (per @x402/core 2.33): the client sends the signed payload in
  // the PAYMENT-SIGNATURE header (encodePaymentSignatureHeader). Keep the
  // older PAYMENT-RESPONSE / X-PAYMENT spellings as fallbacks.
  const paymentHeader = req.get('PAYMENT-SIGNATURE') || req.get('PAYMENT-RESPONSE') || req.get('X-PAYMENT');
  if (!paymentHeader) {
    // No payment yet — answer 402 with the price.
    try {
      const requirements = await buildPaymentRequirements(resourceUrl);
      const body = buildPaymentRequired(requirements, resourceUrl);
      res.setHeader('PAYMENT-REQUIRED', encodePaymentRequired(body));
      res.setHeader('Cache-Control', 'no-store');
      return res.status(402).json(body);
    } catch (e) {
      return res.status(502).json({ error: `could not build payment requirements: ${e.message}` });
    }
  }

  // Payment supplied — verify + settle via the facilitator, then serve.
  let payload;
  try {
    payload = decodePaymentResponse(paymentHeader);
  } catch (e) {
    return res.status(400).json({ error: `PAYMENT-RESPONSE header is not valid base64 JSON: ${e.message}` });
  }
  if (!payload || !payload.accepted || !payload.payload) {
    return res.status(400).json({ error: 'PAYMENT-RESPONSE must contain {x402Version, accepted, payload}' });
  }

  try {
    const requirements = await buildPaymentRequirements(resourceUrl);
    // The client must have paid against the exact requirements we issued.
    const a = payload.accepted;
    if (a.scheme !== requirements.scheme || a.network !== requirements.network
      || a.amount !== requirements.amount || a.asset !== requirements.asset
      || a.payTo !== requirements.payTo) {
      return res.status(402).json({ error: 'payment does not match current requirements — fetch a fresh 402 and pay again', accepts: [requirements] });
    }
    const settle = await verifyAndSettle(payload, requirements);
    const { verdict, reasons } = triage(report);
    const receipt = createReceipt({
      report,
      verdict,
      reasons,
      paymentTxHash: settle.transaction,
      payer: settle.payer || payload.payload.sender || null,
    });
    return res.status(200).json({
      verdict,
      reasons,
      receipt,
      settlement: {
        transaction: settle.transaction,
        network: settle.network,
        amount: settle.amount || requirements.amount,
        explorer: `${config.explorerBase}/transaction/${settle.transaction}`,
      },
    });
  } catch (e) {
    if (e.code === 'VERIFY_FAILED') {
      return res.status(402).json({ error: e.message, verify: e.verifyResponse || null });
    }
    if (e.code === 'SETTLE_FAILED') {
      return res.status(402).json({ error: e.message, settle: e.settleResponse || null });
    }
    return res.status(502).json({ error: `payment processing failed: ${e.message}` });
  }
});

app.get(`${TRIAGE_PATH}/verify`, async (req, res) => {
  const receiptId = req.query.receipt;
  if (!receiptId || typeof receiptId !== 'string') {
    return res.status(400).json({ error: 'query param ?receipt=<id> is required' });
  }
  try {
    const result = await verifyReceipt(receiptId);
    return res.status(200).json(result);
  } catch (e) {
    return res.status(502).json({ error: `verification failed: ${e.message}` });
  }
});

app.use((req, res) => res.status(404).json({ error: 'not found', hint: 'GET / lists the endpoints' }));

const server = app.listen(config.port, config.host, () => {
  console.log(`Tatiana Agent Desk listening on http://${config.host}:${config.port}`);
  console.log(`  network: ${config.network}`);
  console.log(`  payTo (agent wallet): ${config.agentWallet}`);
  console.log(`  agent token id: ${config.agentTokenId || 'not set yet (chain builder)'}`);
  console.log(`  facilitator: ${config.facilitatorUrl}`);
  if (config.agentWallet === 'TBD') {
    console.log('  WARNING: CONCORDIUM_AGENT_WALLET unset — 402s will carry payTo=TBD and cannot settle until the chain builder delivers the wallet.');
  }
});

module.exports = { app, server };
