import crypto from 'crypto';
import dotenv from 'dotenv';

dotenv.config();

const CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts: Record<string, string> | null = null;
let certsExpireAt = 0;

interface FirebaseTokenPayload {
  uid: string;
  email: string;
  emailVerified: boolean;
  name: string;
  hasNameClaim: boolean;
  picture?: string;
  provider: string;
}

async function getGooglePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  if (!forceRefresh && cachedCerts && Date.now() < certsExpireAt) {
    return cachedCerts;
  }
  const res = await fetch(CERTS_URL);
  if (!res.ok) {
    throw new Error('Could not fetch Google public signing certificates.');
  }
  const data = (await res.json()) as Record<string, string>;
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = /max-age=(\d+)/i.exec(cacheControl);
  const ttlSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  cachedCerts = data;
  certsExpireAt = Date.now() + Math.max(60, ttlSec) * 1000;
  return data;
}

function decodeBase64Url(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
  return Buffer.from(padded, 'base64');
}

export async function verifyFirebaseIdToken(idToken: string): Promise<FirebaseTokenPayload> {
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed Firebase ID token.');
  }

  const firebaseProjectId = (process.env.VITE_FIREBASE_PROJECT_ID || 'web-kino').trim();
  const [headerB64, payloadB64, signatureB64] = parts;
  let header: { alg?: string; kid?: string };
  try {
    header = JSON.parse(decodeBase64Url(headerB64).toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
  } catch {
    throw new Error('Malformed Firebase token header.');
  }
  if (header.alg !== 'RS256' || typeof header.kid !== 'string') {
    throw new Error('Unsupported token algorithm or missing key ID.');
  }

  let certs = await getGooglePublicCerts();
  let certPem = certs[header.kid];
  if (!certPem) {
    certs = await getGooglePublicCerts(true);
    certPem = certs[header.kid];
  }
  if (!certPem) {
    throw new Error('Unknown token signing key.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const isValid = verifier.verify(certPem, decodeBase64Url(signatureB64));
  if (!isValid) {
    throw new Error('Invalid Firebase token signature.');
  }

  let payload: {
    iss?: string;
    aud?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    auth_time?: number;
    email?: string;
    email_verified?: boolean;
    name?: string;
    picture?: string;
    firebase?: { sign_in_provider?: string };
  };
  try {
    payload = JSON.parse(decodeBase64Url(payloadB64).toString('utf8')) as typeof payload;
  } catch {
    throw new Error('Malformed Firebase token payload.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.aud !== firebaseProjectId) {
    throw new Error('Token audience mismatch.');
  }
  if (payload.iss !== `https://securetoken.google.com/${firebaseProjectId}`) {
    throw new Error('Token issuer mismatch.');
  }
  if (!payload.sub || payload.sub.length > 128) {
    throw new Error('Invalid token subject.');
  }
  if (!payload.exp || payload.exp <= nowSec) {
    throw new Error('Firebase token has expired.');
  }
  if (!payload.iat || payload.iat > nowSec + 120) {
    throw new Error('Invalid token issue time.');
  }
  if (payload.auth_time !== undefined && payload.auth_time > nowSec + 120) {
    throw new Error('Invalid token auth time.');
  }
  if (!payload.email) {
    throw new Error('Email claim is required.');
  }

  const rawName = typeof payload.name === 'string' ? payload.name.trim() : '';
  return {
    uid: payload.sub,
    email: payload.email.trim().toLowerCase(),
    emailVerified: Boolean(payload.email_verified),
    name: (rawName || payload.email.split('@')[0] || 'Customer').slice(0, 80),
    hasNameClaim: rawName.length > 0,
    picture: typeof payload.picture === 'string' ? payload.picture : undefined,
    provider: payload.firebase?.sign_in_provider || 'password',
  };
}
