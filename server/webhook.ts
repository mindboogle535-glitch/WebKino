import crypto from 'crypto';
import dns from 'dns/promises';
import net from 'net';

function isPrivateOrBlockedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
  if (a === 127) return true; // loopback 127.0.0.0/8
  if (a === 169 && b === 254) return true; // link-local / cloud metadata 169.254.0.0/16
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a >= 224) return true; // multicast & reserved
  return false;
}

function isPrivateOrBlockedIp(ip: string): boolean {
  const normalized = ip.trim().toLowerCase();
  const family = net.isIP(normalized);
  if (family === 4) {
    return isPrivateOrBlockedIpv4(normalized);
  }
  if (family === 6) {
    if (normalized === '::' || normalized === '::1') return true;
    if (normalized.startsWith('::ffff:')) {
      const mapped = normalized.slice('::ffff:'.length);
      if (net.isIP(mapped) === 4) {
        return isPrivateOrBlockedIpv4(mapped);
      }
    }
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // unique local
    if (normalized.startsWith('fe8') || normalized.startsWith('fe9') || normalized.startsWith('fea') || normalized.startsWith('feb')) {
      return true; // link-local
    }
    if (normalized.startsWith('ff')) return true; // multicast
    return false;
  }
  return true;
}

export function isValidCallbackUrlFormat(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (trimmed.length > 2048 || /[\u0000-\u001F\u007F]/.test(trimmed)) return false;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
  if (parsed.username || parsed.password) return false;
  const host = parsed.hostname.toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) {
    return false;
  }
  if (net.isIP(host) && isPrivateOrBlockedIp(host)) {
    return false;
  }
  return true;
}

async function assertSafeOutboundUrl(rawUrl: string): Promise<URL> {
  if (!isValidCallbackUrlFormat(rawUrl)) {
    throw new Error('Callback URL must be a public http(s) endpoint.');
  }
  const parsed = new URL(rawUrl.trim());
  const host = parsed.hostname;
  if (net.isIP(host)) {
    if (isPrivateOrBlockedIp(host)) {
      throw new Error('Callback URL resolves to a restricted address.');
    }
    return parsed;
  }
  const records = await dns.lookup(host, { all: true, verbatim: true });
  if (!records || records.length === 0) {
    throw new Error('Callback URL host could not be resolved.');
  }
  for (const record of records) {
    if (isPrivateOrBlockedIp(record.address)) {
      throw new Error('Callback URL resolves to a restricted address.');
    }
  }
  return parsed;
}

export async function deliverOrderStatusWebhook(params: {
  callbackUrl: string;
  callbackSecret: string;
  event: 'order.approved' | 'order.rejected';
  payload: Record<string, unknown>;
}): Promise<{ ok: boolean; status?: number; error?: string }> {
  const url = params.callbackUrl.trim();
  if (!url) {
    return { ok: false, error: 'No callback URL configured.' };
  }

  let parsed: URL;
  try {
    parsed = await assertSafeOutboundUrl(url);
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Invalid callback URL.',
    };
  }

  const timestamp = String(Math.floor(Date.now() / 1000));
  const bodyString = JSON.stringify({
    event: params.event,
    timestamp,
    ...params.payload,
  });
  const signature = params.callbackSecret
    ? crypto
        .createHmac('sha256', params.callbackSecret)
        .update(`${timestamp}.${bodyString}`)
        .digest('hex')
    : '';

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'User-Agent': 'WebKino-Webhook/1.0',
      'X-WebKino-Event': params.event,
      'X-WebKino-Timestamp': timestamp,
    };
    if (signature) {
      headers['X-WebKino-Signature'] = `sha256=${signature}`;
    }

    const res = await fetch(parsed.toString(), {
      method: 'POST',
      headers,
      body: bodyString,
      redirect: 'manual',
      signal: controller.signal,
    });

    if (res.status >= 200 && res.status < 300) {
      return { ok: true, status: res.status };
    }
    return {
      ok: false,
      status: res.status,
      error: `Remote endpoint returned HTTP ${res.status}.`,
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { ok: false, error: 'Webhook delivery timed out after 8s.' };
    }
    return {
      ok: false,
      error: err instanceof Error ? err.message.slice(0, 180) : 'Network error sending webhook.',
    };
  } finally {
    clearTimeout(timeout);
  }
}
