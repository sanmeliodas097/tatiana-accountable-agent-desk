// Step 1: Create a Concordium TESTNET account headlessly.
// Flow verified against the official Concordium example wallet
// (github.com/Concordium/concordium-node-sdk-js examples/wallet):
//   GET wallet-proxy /v1/ip_info -> createIdentityRequestWithKeys ->
//   GET issuanceStart?scope=identity&response_type=code&redirect_uri=...&state=...
//   -> follow redirect manually, extract #code_uri=, poll it until done
//   -> createCredentialPayloadNoSeed -> signCredentialTransaction ->
//   sendCredentialDeploymentTransaction -> getAccountAddress
// Secrets are NEVER printed. They are stored only in
// ~/.config/concordium-testnet/tatiana-testnet.json (0600).
import * as bip39 from 'bip39';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {
    ConcordiumHdWallet,
    ConcordiumGRPCWebClient,
    createIdentityRequestWithKeys,
    createCredentialPayloadNoSeed,
    signCredentialTransaction,
    serializeCredentialDeploymentPayload,
    getAccountAddress,
    AttributesKeys,
    TransactionExpiry,
} from '@concordium/web-sdk';

const WALLET_PROXY = 'https://wallet-proxy.testnet.concordium.com';
const NODE_ADDRESS = 'https://grpc.testnet.concordium.com';
const NODE_PORT = 20000;
const IP_IDENTITY = 0; // Concordium testnet IP (Test IDP, issues without documents)
const IDENTITY_INDEX = 0;
const CRED_NUMBER = 0;
const REDIRECT_URI = 'https://localhost/confirm-identity';
const CONFIG_DIR = path.join(os.homedir(), '.config', 'concordium-testnet');
const WALLET_FILE = path.join(CONFIG_DIR, 'buyer-testnet.json');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// The testnet IP redirects to an interactive "Test Identity Provider" page
// (id-verifier.testnet.concordium.com) with a plain HTML form. The page itself
// offers "Fill random test values" — all attributes here are dummy test data,
// no real personal data. Submitting the form issues the test identity and
// redirects to REDIRECT_URI with #code_uri=<poll URL>.
async function submitTestIdentity(verifierUrl) {
    const pageResp = await fetch(verifierUrl);
    const html = await pageResp.text();
    const pub = html.match(/name="id_cred_pub" value="([0-9a-f]+)"/)?.[1];
    const sig = html.match(/name="id_cred_pub_signature"\s+value="([0-9a-f]+)"/)?.[1];
    if (!pub || !sig) throw new Error('Could not extract id_cred_pub / signature from verifier page');
    const form = new URLSearchParams({
        id_cred_pub: pub,
        id_cred_pub_signature: sig,
        endpoint_version: 'v1',
        firstName: 'Test',
        lastName: 'User',
        sex: '1',
        dob: '19900101',
        nationality: 'ID',
        countryOfResidence: 'ID',
        idDocType: '1',
        idDocNo: 'TEST123456',
        idDocIssuer: 'ID',
        idDocIssuedAt: '20200101',
        idDocExpiresAt: '20300101',
        nationalIdNo: '',
        taxIdNo: '',
        expiry: '2036-12',
        fail_delay: '10',
    });
    const submitResp = await fetch('https://id-verifier.testnet.concordium.com/api/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString(),
        redirect: 'manual',
    });
    const location = submitResp.headers.get('location');
    console.log('Verifier submit status:', submitResp.status, '| location present:', !!location);
    if (!location) {
        throw new Error(
            `Verifier did not redirect. status=${submitResp.status} body=${(await submitResp.text()).slice(0, 500)}`,
        );
    }
    // The submit redirects to the id-service /create URL, which itself
    // redirects to REDIRECT_URI with #code_uri=<poll URL>.
    const createResp = await fetch(location, { redirect: 'manual' });
    const finalLocation = createResp.headers.get('location');
    console.log('Create status:', createResp.status, '| location present:', !!finalLocation);
    if (!finalLocation) {
        throw new Error(
            `Create step did not redirect. status=${createResp.status} body=${(await createResp.text()).slice(0, 500)}`,
        );
    }
    const codeUri = finalLocation.split('#code_uri=')[1];
    if (!codeUri) throw new Error(`No #code_uri= in redirect location: ${finalLocation.slice(0, 300)}`);
    return codeUri;
}

async function main() {
    fs.mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 });

    // 1. Fresh 24-word mnemonic (testnet only, generated locally).
    const mnemonic = bip39.generateMnemonic(256);
    const wallet = ConcordiumHdWallet.fromSeedPhrase(mnemonic, 'Testnet');

    // 2. Identity providers + crypto params.
    const idps = await (await fetch(`${WALLET_PROXY}/v1/ip_info`)).json();
    const idp = idps.find((p) => p.ipInfo.ipIdentity === IP_IDENTITY);
    if (!idp) throw new Error('testnet IP (ipIdentity 0) not found in ip_info');
    console.log('IP:', idp.ipInfo.ipDescription.name, '| issuanceStart:', idp.metadata.issuanceStart);

    const client = new ConcordiumGRPCWebClient(NODE_ADDRESS, NODE_PORT);
    const globalContext = await client.getCryptographicParameters();
    console.log('Got cryptographic parameters from node.');

    // 3. Identity request.
    const idCredSec = wallet.getIdCredSec(IP_IDENTITY, IDENTITY_INDEX).toString('hex');
    const prfKey = wallet.getPrfKey(IP_IDENTITY, IDENTITY_INDEX).toString('hex');
    const blindingRandomness = wallet
        .getSignatureBlindingRandomness(IP_IDENTITY, IDENTITY_INDEX)
        .toString('hex');
    const arThreshold = Math.min(Object.keys(idp.arsInfos).length - 1, 255);
    const idObjectRequest = createIdentityRequestWithKeys({
        arsInfos: idp.arsInfos,
        arThreshold,
        ipInfo: idp.ipInfo,
        globalContext,
        idCredSec,
        prfKey,
        blindingRandomness,
    });
    console.log('Identity request created.');

    // 4. Submit to the testnet IP (manual redirect handling).
    const params = new URLSearchParams({
        scope: 'identity',
        response_type: 'code',
        redirect_uri: REDIRECT_URI,
        state: JSON.stringify({ idObjectRequest }),
    });
    const resp = await fetch(`${idp.metadata.issuanceStart}?${params.toString()}`, {
        redirect: 'manual',
    });
    const location = resp.headers.get('location');
    console.log('IP response status:', resp.status, '| location present:', !!location);
    if (!location) {
        const body = await resp.text();
        throw new Error(`IP did not redirect. status=${resp.status} body=${body.slice(0, 500)}`);
    }
    const codeUri = await submitTestIdentity(location);
    console.log('code_uri obtained:', codeUri.slice(0, 80) + '...');

    // 5. Poll for the identity object.
    let identityObject = null;
    for (let i = 0; i < 60; i++) {
        const r = await fetch(codeUri);
        const data = await r.json();
        const status = String(data.status || '').toLowerCase();
        console.log(`poll ${i + 1}: status=${data.status}`);
        if (status === 'done') {
            identityObject = data.token.identityObject.value;
            break;
        }
        if (status === 'error') throw new Error(`IP rejected identity: ${JSON.stringify(data).slice(0, 500)}`);
        await sleep(5000);
    }
    if (!identityObject) throw new Error('Identity object not ready after 5 minutes of polling');
    console.log('Identity object received.');

    // 6. Credential deployment (account creation).
    const publicKey = wallet.getAccountPublicKey(IP_IDENTITY, IDENTITY_INDEX, CRED_NUMBER).toString('hex');
    const credentialPublicKeys = {
        keys: { 0: { schemeId: 'Ed25519', verifyKey: publicKey } },
        threshold: 1,
    };
    const attributeRandomness = {};
    for (const k of Object.keys(AttributesKeys)) {
        if (isNaN(Number(k))) {
            attributeRandomness[k] = wallet
                .getAttributeCommitmentRandomness(IP_IDENTITY, IDENTITY_INDEX, CRED_NUMBER, k)
                .toString('hex');
        }
    }
    const credentialInput = {
        revealedAttributes: [],
        idObject: identityObject,
        globalContext,
        credNumber: CRED_NUMBER,
        ipInfo: idp.ipInfo,
        arsInfos: idp.arsInfos,
        attributeRandomness,
        credentialPublicKeys,
        idCredSec,
        prfKey,
        sigRetrievelRandomness: blindingRandomness,
    };
    const expiry = TransactionExpiry.fromDate(new Date(Date.now() + 3600_000));
    const credDeployment = createCredentialPayloadNoSeed(credentialInput, expiry);
    const signingKey = wallet.getAccountSigningKey(IP_IDENTITY, IDENTITY_INDEX, CRED_NUMBER).toString('hex');
    const signature = await signCredentialTransaction(credDeployment, signingKey);
    const payload = serializeCredentialDeploymentPayload([signature], credDeployment);
    const txHash = await client.sendCredentialDeploymentTransaction(payload, credDeployment.expiry);
    console.log('Credential deployment submitted. txHash:', txHash);

    const accountAddress = getAccountAddress(credDeployment.unsignedCdi.credId);
    console.log('Account address:', accountAddress.address);
    console.log('Explorer:', `https://ccdexplorer.io/testnet/transaction/${txHash}`);

    // 7. Save wallet file (0600). Secrets live ONLY here.
    const walletData = {
        network: 'Testnet',
        label: 'Buyer — Concordium Trusted Agents hackathon (testnet only)',
        mnemonic,
        ipIdentity: IP_IDENTITY,
        identityIndex: IDENTITY_INDEX,
        credNumber: CRED_NUMBER,
        accountAddress: accountAddress.address,
        address: accountAddress.address,
        privateKey: signingKey,
        credId: credDeployment.unsignedCdi.credId,
        accountSigningKey: signingKey,
        accountVerifyKey: publicKey,
        identityObject,
        credentialDeploymentTxHash: txHash,
        createdAt: new Date().toISOString(),
    };
    fs.writeFileSync(WALLET_FILE, JSON.stringify(walletData, null, 2), { mode: 0o600 });
    fs.chmodSync(WALLET_FILE, 0o600);
    console.log('Wallet saved to', WALLET_FILE, '(0600)');
    console.log('DONE. Address:', accountAddress.address);
}

main().catch((e) => {
    console.error('FAILED:', e?.message || e);
    process.exit(1);
});
