import crypto from 'node:crypto';
import { env } from '../config/env.js';

// Ephemeral 4096-bit RSA-OAEP-SHA256 keypair generated per server boot for encrypted credential login
const rsaPair = crypto.generateKeyPairSync('rsa', {
  modulusLength: 4096,
  publicKeyEncoding: { type: 'spki', format: 'der' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

const KEY_ID = crypto.randomBytes(8).toString('hex');
const NONCE_TTL_MS = 5 * 60 * 1000;
const usedNonces = new Map<string, number>();

function pruneNonces() {
  const now = Date.now();
  for (const [k, exp] of usedNonces.entries()) {
    if (exp < now) usedNonces.delete(k);
  }
}

export function issueAuthPublicChallenge(): { keyId: string; spkiBase64: string; nonce: string; algorithm: 'RSA-OAEP-256' } {
  pruneNonces();
  const ts = Date.now();
  const rnd = crypto.randomBytes(12).toString('hex');
  const raw = `${ts}.${rnd}`;
  const sig = crypto.createHmac('sha256', env.JWT_SECRET).update(raw).digest('hex');
  return {
    keyId: KEY_ID,
    spkiBase64: (rsaPair.publicKey as unknown as Buffer).toString('base64'),
    nonce: `${raw}.${sig}`,
    algorithm: 'RSA-OAEP-256',
  };
}

export function verifyAndConsumeNonce(nonce: string): boolean {
  pruneNonces();
  const parts = nonce.split('.');
  if (parts.length !== 3) return false;
  const [tsStr, rnd, sig] = parts;
  if (!tsStr || !rnd || !sig) return false;
  const ts = Number(tsStr);
  if (!Number.isFinite(ts) || Math.abs(Date.now() - ts) > NONCE_TTL_MS) return false;

  const expectedSig = crypto.createHmac('sha256', env.JWT_SECRET).update(`${tsStr}.${rnd}`).digest('hex');
  const bufA = Buffer.from(sig, 'utf8');
  const bufB = Buffer.from(expectedSig, 'utf8');
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
    return false;
  }
  if (usedNonces.has(nonce)) {
    return false;
  }
  usedNonces.set(nonce, ts + NONCE_TTL_MS);
  return true;
}

export function decryptLoginEnvelope(encryptedBase64: string): {
  email: string;
  password: string;
  nonce: string;
  licenseKey?: string;
} {
  const buffer = Buffer.from(encryptedBase64, 'base64');
  const decrypted = crypto.privateDecrypt(
    {
      key: rsaPair.privateKey,
      padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
      oaepHash: 'sha256',
    },
    buffer
  );
  return JSON.parse(decrypted.toString('utf8')) as {
    email: string;
    password: string;
    nonce: string;
    licenseKey?: string;
  };
}
