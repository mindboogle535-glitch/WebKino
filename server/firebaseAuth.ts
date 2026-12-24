import crypto from 'crypto';
import dotenv from 'dotenv';
import { DEFAULT_FIREBASE_CONFIG } from '../src/lib/firebasePublic.js';
import { verifyFirebaseIdToken } from './verifyFirebaseToken.js';

dotenv.config();

export const SUB_ADMIN_EMAIL_DOMAIN = 'subadmin.webkino.shop';
const IDENTITY_TOOLKIT_BASE = 'https://identitytoolkit.googleapis.com/v1';
const OAUTH_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const IDENTITY_TOOLKIT_SCOPE = 'https://www.googleapis.com/auth/identitytoolkit';

export class FirebaseSubAdminError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 400, code = 'FIREBASE_AUTH_ERROR') {
    super(message);
    this.name = 'FirebaseSubAdminError';
    this.status = status;
    this.code = code;
  }
}

interface ServiceAccountConfig {
  project_id: string;
  client_email: string;
  private_key: string;
}

let cachedServiceAccount: ServiceAccountConfig | null | undefined;
let cachedAccessToken: { token: string; expiresAt: number } | null = null;

function getFirebaseProjectId(): string {
  return (process.env.VITE_FIREBASE_PROJECT_ID || DEFAULT_FIREBASE_CONFIG.projectId).trim();
}

function getFirebaseWebApiKey(): string {
  return (process.env.VITE_FIREBASE_API_KEY || DEFAULT_FIREBASE_CONFIG.apiKey).trim();
}

function getServiceAccount(): ServiceAccountConfig | null {
  if (cachedServiceAccount !== undefined) return cachedServiceAccount;
  const raw = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
  if (!raw) {
    cachedServiceAccount = null;
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<ServiceAccountConfig>;
    if (
      typeof parsed.client_email === 'string' &&
      typeof parsed.private_key === 'string' &&
      parsed.client_email.includes('@') &&
      parsed.private_key.includes('BEGIN PRIVATE KEY')
    ) {
      cachedServiceAccount = {
        project_id:
          typeof parsed.project_id === 'string' && parsed.project_id.trim()
            ? parsed.project_id.trim()
            : getFirebaseProjectId(),
        client_email: parsed.client_email.trim(),
        private_key: parsed.private_key.replace(/\\n/g, '\n'),
      };
      return cachedServiceAccount;
    }
  } catch {
    console.warn('[WebKino Firebase] FIREBASE_SERVICE_ACCOUNT_JSON could not be parsed; using Identity Toolkit flow.');
  }
  cachedServiceAccount = null;
  return null;
}

function toBase64Url(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

async function getAdminAccessToken(sa: ServiceAccountConfig): Promise<string> {
  if (cachedAccessToken && Date.now() < cachedAccessToken.expiresAt - 60_000) {
    return cachedAccessToken.token;
  }
  const nowSec = Math.floor(Date.now() / 1000);
  const header = toBase64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claimSet = toBase64Url(
    JSON.stringify({
      iss: sa.client_email,
      scope: IDENTITY_TOOLKIT_SCOPE,
      aud: OAUTH_TOKEN_URL,
      iat: nowSec,
      exp: nowSec + 3600,
    })
  );
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${header}.${claimSet}`);
  signer.end();
  const signature = toBase64Url(signer.sign(sa.private_key));
  const assertion = `${header}.${claimSet}.${signature}`;

  const body = new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
    assertion,
  });

  const res = await fetch(OAUTH_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  if (!res.ok) {
    throw new FirebaseSubAdminError(
      'Could not authenticate Firebase Admin service account.',
      502,
      'ADMIN_TOKEN_ERROR'
    );
  }
  const data = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) {
    throw new FirebaseSubAdminError('Missing Firebase Admin access token.', 502, 'ADMIN_TOKEN_ERROR');
  }
  cachedAccessToken = {
    token: data.access_token,
    expiresAt: Date.now() + Math.max(120, Number(data.expires_in || 3600)) * 1000,
  };
  return data.access_token;
}

function mapFirebaseError(rawMessage: string): FirebaseSubAdminError {
  const code = rawMessage.split(':')[0].trim();
  switch (code) {
    case 'WEAK_PASSWORD':
      return new FirebaseSubAdminError('Password must be at least 6 characters long.', 400, code);
    case 'EMAIL_EXISTS':
      return new FirebaseSubAdminError('Could not allocate a unique authentication mapping.', 409, code);
    case 'OPERATION_NOT_ALLOWED':
      return new FirebaseSubAdminError(
        'Email/Password sign-in must be enabled in Firebase Authentication.',
        503,
        code
      );
    case 'TOO_MANY_ATTEMPTS_TRY_LATER':
      return new FirebaseSubAdminError(
        'Too many attempts. Please wait a few minutes and try again.',
        429,
        code
      );
    case 'USER_DISABLED':
      return new FirebaseSubAdminError(
        'This sub-admin account has been deactivated. Please contact the Main Admin.',
        403,
        code
      );
    case 'ADMIN_ONLY_OPERATION':
      return new FirebaseSubAdminError(
        'Email/Password sign-up is restricted in Firebase Authentication settings.',
        503,
        code
      );
    default:
      return new FirebaseSubAdminError(
        'Firebase Authentication request failed. Please try again.',
        502,
        code || 'FIREBASE_AUTH_ERROR'
      );
  }
}

export function isReservedSubAdminEmail(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  return normalized.endsWith(`@${SUB_ADMIN_EMAIL_DOMAIN}`);
}

export function buildMappedSubAdminEmail(): string {
  const token = crypto.randomUUID().replace(/-/g, '');
  return `sa-${token}@${SUB_ADMIN_EMAIL_DOMAIN}`;
}

export async function createFirebaseSubAdminUser(
  mappedEmail: string,
  password: string,
  displayName: string
): Promise<{ uid: string; email: string }> {
  const normalizedEmail = mappedEmail.trim().toLowerCase();
  const sa = getServiceAccount();

  if (sa) {
    const accessToken = await getAdminAccessToken(sa);
    const res = await fetch(
      `${IDENTITY_TOOLKIT_BASE}/projects/${encodeURIComponent(sa.project_id)}/accounts`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          email: normalizedEmail,
          password,
          displayName,
          emailVerified: true,
        }),
      }
    );
    const data = (await res.json().catch(() => ({}))) as {
      localId?: string;
      email?: string;
      error?: { message?: string };
    };
    if (!res.ok || !data.localId) {
      throw mapFirebaseError(data.error?.message || '');
    }
    return { uid: data.localId, email: (data.email || normalizedEmail).toLowerCase() };
  }

  const apiKey = getFirebaseWebApiKey();
  const res = await fetch(
    `${IDENTITY_TOOLKIT_BASE}/accounts:signUp?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: normalizedEmail,
        password,
        displayName,
        returnSecureToken: true,
      }),
    }
  );
  const data = (await res.json().catch(() => ({}))) as {
    localId?: string;
    email?: string;
    error?: { message?: string };
  };
  if (!res.ok || !data.localId) {
    throw mapFirebaseError(data.error?.message || '');
  }
  return { uid: data.localId, email: (data.email || normalizedEmail).toLowerCase() };
}

export async function verifyFirebaseSubAdminPassword(
  mappedEmail: string,
  password: string
): Promise<{ uid: string; email: string } | null> {
  const apiKey = getFirebaseWebApiKey();
  const res = await fetch(
    `${IDENTITY_TOOLKIT_BASE}/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: mappedEmail.trim().toLowerCase(),
        password,
        returnSecureToken: true,
      }),
    }
  );
  const data = (await res.json().catch(() => ({}))) as {
    idToken?: string;
    error?: { message?: string };
  };

  if (!res.ok) {
    const code = (data.error?.message || '').split(':')[0].trim();
    if (
      code === 'INVALID_LOGIN_CREDENTIALS' ||
      code === 'INVALID_PASSWORD' ||
      code === 'EMAIL_NOT_FOUND'
    ) {
      return null;
    }
    throw mapFirebaseError(code);
  }

  if (!data.idToken) {
    return null;
  }

  // Cryptographically verify the Firebase ID token signature, audience, issuer, and expiry
  const claims = await verifyFirebaseIdToken(data.idToken);
  if (claims.provider !== 'password') {
    return null;
  }
  return { uid: claims.uid, email: claims.email };
}

export async function updateFirebaseSubAdminPassword(
  currentUid: string,
  newPassword: string,
  displayName: string
): Promise<{ uid: string; email: string | null }> {
  const sa = getServiceAccount();

  if (sa) {
    const accessToken = await getAdminAccessToken(sa);
    const res = await fetch(
      `${IDENTITY_TOOLKIT_BASE}/projects/${encodeURIComponent(sa.project_id)}/accounts:update`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          localId: currentUid,
          password: newPassword,
          displayName,
        }),
      }
    );
    const data = (await res.json().catch(() => ({}))) as {
      localId?: string;
      error?: { message?: string };
    };
    if (!res.ok || !data.localId) {
      throw mapFirebaseError(data.error?.message || '');
    }
    return { uid: data.localId, email: null };
  }

  // Without a Firebase service account, provision a fresh mapped Firebase Auth identity
  // and atomically swap the UID/email in our database so the previous password is immediately rejected.
  const nextEmail = buildMappedSubAdminEmail();
  const created = await createFirebaseSubAdminUser(nextEmail, newPassword, displayName);
  return { uid: created.uid, email: created.email };
}

export async function setFirebaseSubAdminDisabled(uid: string, disabled: boolean): Promise<void> {
  const sa = getServiceAccount();
  if (!sa) return;
  try {
    const accessToken = await getAdminAccessToken(sa);
    const res = await fetch(
      `${IDENTITY_TOOLKIT_BASE}/projects/${encodeURIComponent(sa.project_id)}/accounts:update`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          localId: uid,
          disableUser: disabled,
        }),
      }
    );
    if (!res.ok) {
      console.warn('[WebKino Firebase] Could not sync sub-admin disabled state in Firebase Auth.');
    }
  } catch {
    console.warn('[WebKino Firebase] Could not reach Firebase Admin API to sync disabled state.');
  }
}

export async function deleteFirebaseSubAdminUser(uid: string): Promise<void> {
  const sa = getServiceAccount();
  if (!sa || !uid) return;
  try {
    const accessToken = await getAdminAccessToken(sa);
    const res = await fetch(
      `${IDENTITY_TOOLKIT_BASE}/projects/${encodeURIComponent(sa.project_id)}/accounts:delete`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          localId: uid,
        }),
      }
    );
    if (!res.ok) {
      console.warn('[WebKino Firebase] Could not delete sub-admin from Firebase Auth.');
    }
  } catch {
    console.warn('[WebKino Firebase] Could not reach Firebase Admin API to delete sub-admin.');
  }
}
