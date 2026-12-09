'use strict';
/**
 * Config — all values from env, with testnet-safe defaults.
 * No secrets here. Never commit a real .env file.
 */
const fs = require('node:fs');
const path = require('node:path');

// Tiny .env loader (no extra dependency). Only fills vars not already set.
(function loadDotEnv() {
  const envPath = path.join(__dirname, '..', '.env');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) {
      process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
    }
  }
})();

const TESTNET_CAIP2 = 'ccd:4221332d34e1694168c2a0c0b3fd0f27';
const TESTNET_GENESIS = '4221332d34e1694168c2a0c0b3fd0f273809612cb13d000d5c2e00e85f50f796';
const PRICE_MICROCCD = '1000000'; // 1 CCD = 1,000,000 microCCD
const REGISTRY = { index: 12802, subindex: 0 }; // CIS-8004 Agent Registry, testnet

const config = {
  port: Number(process.env.PORT || 3000),
  host: process.env.HOST || '0.0.0.0',
  // Agent (seller) wallet — payTo for x402. Placeholder until the chain
  // builder registers the agent and hands over the real address.
  agentWallet: process.env.CONCORDIUM_AGENT_WALLET || 'TBD',
  agentTokenId: process.env.CONCORDIUM_AGENT_TOKEN_ID || null, // e.g. "1757"
  agentTokenAddress: process.env.CONCORDIUM_AGENT_TOKEN_ADDRESS || null,
  facilitatorUrl: (process.env.X402_FACILITATOR_URL || 'https://pay.useopentab.com/').replace(/\/$/, ''),
  grpcHost: process.env.CONCORDIUM_GRPC_HOST || 'https://grpc.testnet.concordium.com',
  grpcPort: Number(process.env.CONCORDIUM_GRPC_PORT || 20000),
  registryMcpUrl: (process.env.REGISTRY_MCP_URL || 'https://agent-registry-mcp.concordium.com').replace(/\/$/, ''),
  explorerBase: 'https://ccdexplorer.io/testnet',
  cardPath: path.join(__dirname, '..', 'agent-card.json'),
  receiptsPath: path.join(__dirname, '..', 'data', 'receipts.json'),
  priceMicroCCD: PRICE_MICROCCD,
  network: TESTNET_CAIP2,
  genesis: TESTNET_GENESIS,
  registry: REGISTRY,
};

module.exports = { config, TESTNET_CAIP2, PRICE_MICROCCD };
