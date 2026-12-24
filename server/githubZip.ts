export interface GitHubZipResult {
  buffer: Buffer;
  size: number;
}

const REPO_PATTERN =
  /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?\/[A-Za-z0-9._-]{1,100}$/;
const REF_PATTERN = /^[A-Za-z0-9._/-]{1,80}$/;
const ALLOWED_REDIRECT_HOSTS = new Set(['codeload.github.com', 'api.github.com']);
const MAX_ZIP_BYTES = 100 * 1024 * 1024; // 100 MB safety ceiling
const FETCH_TIMEOUT_MS = 30_000;

export function normalizeGitHubRepo(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  // Allow admins to paste full https://github.com/owner/repo URLs and normalize cleanly
  const urlMatch = /^https?:\/\/(?:www\.)?github\.com\/([^/]+\/[^/]+?)(?:\.git)?\/?$/i.exec(trimmed);
  const candidate = urlMatch ? urlMatch[1] : trimmed.replace(/\.git$/i, '');
  return candidate;
}

export function isValidGitHubRepo(raw: string): boolean {
  if (!raw) return true;
  if (raw.includes('..')) return false;
  return REPO_PATTERN.test(raw);
}

export function isValidGitHubRef(raw: string): boolean {
  if (!raw) return true;
  if (raw.includes('..') || raw.startsWith('/') || raw.endsWith('.lock') || raw.includes('//')) {
    return false;
  }
  return REF_PATTERN.test(raw);
}

export function isGitHubTokenConfigured(): boolean {
  return Boolean((process.env.GITHUB_TOKEN || '').trim());
}

/**
 * Fetches a repository ZIP archive from GitHub API without exposing the
 * repository URL or server token to the client.
 * Handles GitHub's 302 redirect to codeload.github.com while stripping the
 * Authorization header on redirect.
 */
export async function fetchGitHubRepoZip(
  repoInput: string,
  refInput = 'main'
): Promise<GitHubZipResult> {
  const repo = normalizeGitHubRepo(repoInput);
  const ref = (refInput || 'main').trim() || 'main';

  if (!repo || !isValidGitHubRepo(repo)) {
    throw new Error('INVALID_GITHUB_REPO');
  }
  if (!isValidGitHubRef(ref)) {
    throw new Error('INVALID_GITHUB_REF');
  }

  const [owner, name] = repo.split('/');
  const token = (process.env.GITHUB_TOKEN || '').trim();
  const encodedRef = ref
    .split('/')
    .map((part) => encodeURIComponent(part))
    .join('/');
  const apiUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/zipball/${encodedRef}`;

  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'WebKino-Server',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const initialRes = await fetch(apiUrl, {
      method: 'GET',
      headers,
      redirect: 'manual',
      signal: controller.signal,
    });

    let archiveRes = initialRes;

    // GitHub responds with 302 -> https://codeload.github.com/... (signed URL)
    if (initialRes.status >= 300 && initialRes.status < 400) {
      const location = initialRes.headers.get('location');
      if (!location) {
        throw new Error('GITHUB_REDIRECT_INVALID');
      }
      const redirectUrl = new URL(location);
      if (
        redirectUrl.protocol !== 'https:' ||
        !ALLOWED_REDIRECT_HOSTS.has(redirectUrl.hostname.toLowerCase())
      ) {
        throw new Error('GITHUB_REDIRECT_BLOCKED');
      }
      // Do NOT forward the Authorization header to the signed redirect URL
      archiveRes = await fetch(redirectUrl.toString(), {
        method: 'GET',
        headers: { 'User-Agent': 'WebKino-Server' },
        redirect: 'error',
        signal: controller.signal,
      });
    }

    if (!archiveRes.ok) {
      if (archiveRes.status === 401 || archiveRes.status === 403) {
        throw new Error('GITHUB_AUTH_FAILED');
      }
      if (archiveRes.status === 404) {
        throw new Error('GITHUB_NOT_FOUND');
      }
      throw new Error(`GITHUB_HTTP_${archiveRes.status}`);
    }

    const declaredLength = Number(archiveRes.headers.get('content-length') || '0');
    if (declaredLength > MAX_ZIP_BYTES) {
      throw new Error('GITHUB_ZIP_TOO_LARGE');
    }

    const arrayBuf = await archiveRes.arrayBuffer();
    if (arrayBuf.byteLength === 0) {
      throw new Error('GITHUB_EMPTY_ARCHIVE');
    }
    if (arrayBuf.byteLength > MAX_ZIP_BYTES) {
      throw new Error('GITHUB_ZIP_TOO_LARGE');
    }

    const buffer = Buffer.from(arrayBuf);
    return { buffer, size: buffer.byteLength };
  } finally {
    clearTimeout(timeout);
  }
}
