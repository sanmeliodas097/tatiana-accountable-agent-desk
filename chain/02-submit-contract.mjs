// Generic CIS-8004 contract update submitter (testnet only).
// Usage: node 02-submit-contract.mjs <parameter_hex> <receive_name> <index> <subindex> <max_energy> <label>
// Signs with the testnet account key from ~/.config/concordium-testnet/tatiana-testnet.json
// Prints ONLY the tx hash + explorer link (never the key).
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {
    AccountAddress,
    CcdAmount,
    ConcordiumGRPCWebClient,
    Energy,
    Parameter,
    SequenceNumber,
    Transaction,
    TransactionExpiry,
    buildBasicAccountSigner,
} from '@concordium/web-sdk';

const WALLET_FILE = path.join(os.homedir(), '.config', 'concordium-testnet', 'tatiana-testnet.json');
const NODE_ADDRESS = 'https://grpc.testnet.concordium.com';
const NODE_PORT = 20000;

async function main() {
    const [parameterHex, receiveName, index, subindex, maxEnergy, label] = process.argv.slice(2);
    if (!parameterHex || !receiveName) throw new Error('usage: node 02-submit-contract.mjs <parameter_hex> <receive_name> <index> <subindex> <max_energy> <label>');
    const wallet = JSON.parse(fs.readFileSync(WALLET_FILE, 'utf8'));
    const sender = AccountAddress.fromBase58(wallet.accountAddress);
    const client = new ConcordiumGRPCWebClient(NODE_ADDRESS, NODE_PORT);
    const { nonce } = await client.getNextAccountNonce(sender);
    const tx = Transaction.updateContract(
        {
            amount: CcdAmount.fromMicroCcd(0),
            address: { index: BigInt(index ?? 12802), subindex: BigInt(subindex ?? 0) },
            receiveName,
            message: Parameter.fromHexString(parameterHex),
        },
        Energy.create(Number(maxEnergy ?? 30000)),
    )
        .addMetadata({
            sender,
            nonce: SequenceNumber.create(nonce),
            expiry: TransactionExpiry.fromDate(new Date(Date.now() + 600_000)),
        })
        .build();
    const signer = buildBasicAccountSigner(wallet.accountSigningKey);
    const signed = await Transaction.signAndFinalize(tx, signer);
    const hash = await client.sendTransaction(signed);
    const hashHex = Buffer.from(hash.buffer).toString('hex');
    console.log(`[${label}] submitted. txHash: ${hashHex}`);
    console.log(`[${label}] explorer: https://ccdexplorer.io/testnet/transaction/${hashHex}`);
    const fin = await client.waitForTransactionFinalization(hash, 120_000);
    console.log(`[${label}] finalized in block: ${fin.blockHash ? Buffer.from(fin.blockHash.buffer).toString('hex') : '?'}`);
    console.log(`[${label}] outcome: ${String(fin.summary?.outcome ?? 'unknown')}`);
    console.log(`TX_HASH=${hashHex}`);
}

main().catch((e) => {
    console.error('FAILED:', e?.message || e);
    process.exit(1);
});
