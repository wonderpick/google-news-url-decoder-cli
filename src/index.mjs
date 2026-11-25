const BATCH_URL = 'https://news.google.com/_/DotsSplashUi/data/batchexecute';
const UA = 'Mozilla/5.0 (compatible; GoogleNewsUrlDecoderCLI/1.1)';
const MAX_REDIRECTS = 5;
const MAX_ARTICLE_BYTES = 1_000_000;
const MAX_RPC_BYTES = 200_000;

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata.google.internal',
  'metadata.goog',
  'metadata',
  'instance-data',
]);
const BLOCKED_TLDS = ['.local', '.localhost', '.internal', '.lan', '.home', '.arpa', '.corp', '.metadata.goog'];

export function isBlockedHostnameOrIp(hostname) {
  if (!hostname || typeof hostname !== 'string') return true;
  const raw = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/\.+$/, '');
  if (!raw) return true;
  if (/^\d+$/.test(raw) || /^0x[0-9a-f]+$/i.test(raw)) return true;
  if (/^(?:\d+|0x[0-9a-f]+)(?:\.(?:\d+|0x[0-9a-f]+)){1,3}$/i.test(raw)) return true;
  if (raw.includes(':')) return true;
  if (BLOCKED_HOSTNAMES.has(raw) || BLOCKED_TLDS.some((tld) => raw.endsWith(tld))) return true;
  return false;
}

export function isGoogleOwnedHost(urlStr) {
  try {
    const host = new URL(urlStr).hostname.toLowerCase();
    return (
      host === 'news.google.com' ||
      host === 'google.com' ||
      host.endsWith('.google.com') ||
      host === 'gstatic.com' ||
      host.endsWith('.gstatic.com') ||
      host === 'googleusercontent.com' ||
      host.endsWith('.googleusercontent.com')
    );
  } catch {
    return true;
  }
}

function isSafePublicHttpUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return null;
  try {
    const u = new URL(rawUrl.trim());
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    if (u.username || u.password) return null;
    if (u.port && u.port !== '80' && u.port !== '443') return null;
    if (isBlockedHostnameOrIp(u.hostname)) return null;
    return u.toString();
  } catch {
    return null;
  }
}

export function validateGoogleNewsUrl(raw) {
  const s = String(raw || '').trim();
  if (!s || s.length > 1500 || /[\u0000-\u001F\s<>`{}"'\\]/.test(s)) {
    throw new Error('Only valid https://news.google.com/articles/... URLs are supported');
  }
  const u = new URL(s);
  if (u.protocol !== 'https:' || u.hostname.toLowerCase() !== 'news.google.com' || u.username || u.password) {
    throw new Error('Only https://news.google.com/articles/... URLs are supported');
  }
  if (u.port && u.port !== '443') {
    throw new Error('Non-standard URL ports are not allowed');
  }
  if (!/^\/(?:rss\/)?articles\/[A-Za-z0-9._~%-]+/.test(u.pathname)) {
    throw new Error('URL must be a /articles/ or /rss/articles/ Google News link');
  }
  if (u.pathname.startsWith('/articles/')) u.pathname = `/rss${u.pathname}`;
  u.hash = '';
  return u.toString();
}

async function readBoundedResponseText(res, maxBytes) {
  if (!res?.body) {
    const raw = typeof res?.text === 'function' ? await res.text() : '';
    const buf = Buffer.from(raw, 'utf8');
    if (buf.byteLength > maxBytes) {
      return { text: buf.subarray(0, maxBytes).toString('utf8'), truncated: true };
    }
    return { text: raw, truncated: false };
  }
  const reader = res.body.getReader();
  const chunks = [];
  let total = 0;
  let truncated = false;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;
      if (total + value.byteLength > maxBytes) {
        const remain = maxBytes - total;
        if (remain > 0) {
          chunks.push(Buffer.from(value.subarray(0, remain)));
          total += remain;
        }
        truncated = true;
        await reader.cancel().catch(() => {});
        break;
      }
      chunks.push(Buffer.from(value));
      total += value.byteLength;
    }
  } finally {
    reader.releaseLock?.();
  }
  return { text: Buffer.concat(chunks, total).toString('utf8'), truncated };
}

export async function safeFetchGoogle(
  rawUrl,
  { fetchImpl = globalThis.fetch, method = 'GET', headers = {}, body, timeoutMs = 10_000, maxRedirects = MAX_REDIRECTS, maxBytes = MAX_ARTICLE_BYTES } = {},
) {
  let currentUrl = rawUrl;
  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    let res;
    try {
      res = await fetchImpl(currentUrl, {
        method,
        redirect: 'manual',
        headers,
        body,
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      const timedOut = err?.name === 'TimeoutError' || err?.name === 'AbortError';
      return {
        ok: false,
        status: timedOut ? 504 : 502,
        error: timedOut ? 'Request timed out' : err?.message || 'Upstream fetch failed',
        text: '',
      };
    }

    if ([301, 302, 303, 307, 308].includes(res.status)) {
      const loc = res.headers?.get?.('location') || '';
      await res.body?.cancel?.().catch(() => {});
      if (!loc) return { ok: false, status: res.status, error: 'Redirect missing Location header', text: '' };
      let nextUrl;
      try {
        nextUrl = new URL(loc, currentUrl);
      } catch {
        return { ok: false, status: 502, error: 'Malformed redirect Location', text: '' };
      }
      const host = nextUrl.hostname.toLowerCase();
      if (host === 'consent.google.com' || host.endsWith('.consent.google.com')) {
        return { ok: false, status: 451, error: 'EU consent wall detected (consent.google.com)', text: '' };
      }
      if (nextUrl.protocol !== 'https:' || (nextUrl.port && nextUrl.port !== '443') || host !== 'news.google.com' || nextUrl.username || nextUrl.password) {
        return { ok: false, status: 400, error: `Blocked redirect to ${nextUrl.hostname}`, text: '' };
      }
      currentUrl = nextUrl.toString();
      continue;
    }

    if (!res.ok) {
      await res.body?.cancel?.().catch(() => {});
      return { ok: false, status: res.status, error: `HTTP ${res.status}`, text: '' };
    }

    const { text } = await readBoundedResponseText(res, maxBytes);
    return { ok: true, status: res.status, text };
  }
  return { ok: false, status: 502, error: `Too many redirects (>${maxRedirects})`, text: '' };
}

export function tryOfflineLegacyDecode(rawUrl) {
  try {
    const u = new URL(rawUrl);
    const m = u.pathname.match(/\/(?:rss\/)?articles\/([A-Za-z0-9_-]{20,})/);
    if (!m) return null;
    let b64 = m[1].replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4 !== 0) b64 += '=';
    const bin = Buffer.from(b64, 'base64').toString('latin1');
    const hit = bin.match(/https?:\/\/[A-Za-z0-9._~:/?#[\]@!$&'()*+,;=%-]{8,400}/);
    if (!hit) return null;
    const safe = isSafePublicHttpUrl(hit[0]);
    if (!safe || isGoogleOwnedHost(safe)) return null;
    return safe;
  } catch {
    return null;
  }
}

export function parseBatchexecuteResponse(rawText) {
  if (!rawText || typeof rawText !== 'string') return null;
  const slotRe = /\["wrb\.fr","Fbv4je","((?:[^"\\]|\\.)*)",null,null,null,"(\d+)"\]/g;
  let m;
  while ((m = slotRe.exec(rawText)) !== null) {
    try {
      const innerStr = JSON.parse(`"${m[1]}"`);
      const innerArr = JSON.parse(innerStr);
      const candidate = Array.isArray(innerArr) ? innerArr[1] : null;
      const safe = isSafePublicHttpUrl(candidate);
      if (safe && !isGoogleOwnedHost(safe)) return safe;
    } catch {}
  }

  const unescaped = rawText.replace(/\\\//g, '/').replace(/\\u0026/gi, '&').replace(/\\u003d/gi, '=');
  const urls = unescaped.match(/https?:\/\/[^"\\\s<>]+/g) || [];
  return urls.map((u) => isSafePublicHttpUrl(u)).find((safe) => safe && !isGoogleOwnedHost(safe)) || null;
}

export async function decodeGoogleNewsUrl(rawUrl, { fetchImpl = globalThis.fetch } = {}) {
  const norm = validateGoogleNewsUrl(rawUrl);
  const offline = tryOfflineLegacyDecode(norm);
  if (offline) return { ok: true, method: 'offline_base64', publisherUrl: offline };

  const pageRes = await safeFetchGoogle(norm, {
    fetchImpl,
    headers: { 'User-Agent': UA },
    maxBytes: MAX_ARTICLE_BYTES,
  });
  if (!pageRes.ok) return { ok: false, status: pageRes.status, error: pageRes.error };

  const html = pageRes.text;
  const sg = html.match(/data-n-a-sg="([^"]+)"/)?.[1];
  const ts = Number(html.match(/data-n-a-ts="(\d+)"/)?.[1]);
  const id = html.match(/data-n-a-id="([^"]+)"/)?.[1];
  if (!sg || !ts || !id) return { ok: false, error: 'Decode tokens not found (~590KB offset)' };

  const inner = JSON.stringify(['garturlreq', [['X', 'X', ['X', 'X'], null, null, 1, 1, 'US:en', null, 1, null, null, null, null, null, 0, 1], 'X', 'X', 1, [1, 1, 1], 1, 1, null, 0, 0, null, 0], id, ts, sg]);
  const body = `f.req=${encodeURIComponent(JSON.stringify([[['Fbv4je', inner, null, '1']]]))}`;
  const rpcRes = await safeFetchGoogle(BATCH_URL, {
    fetchImpl,
    method: 'POST',
    headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
    body,
    maxRedirects: 0,
    maxBytes: MAX_RPC_BYTES,
  });
  if (!rpcRes.ok) return { ok: false, status: rpcRes.status, error: rpcRes.error };

  const pub = parseBatchexecuteResponse(rpcRes.text);
  return pub ? { ok: true, method: 'batchexecute', publisherUrl: pub } : { ok: false, error: 'No publisher URL in RPC response' };
}
