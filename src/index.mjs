const BATCH_URL = 'https://news.google.com/_/DotsSplashUi/data/batchexecute';
const UA = 'Mozilla/5.0 (compatible; GoogleNewsUrlDecoderCLI/1.0)';

export function validateGoogleNewsUrl(raw) {
  const u = new URL(String(raw || '').trim());
  if (u.protocol !== 'https:' || u.hostname.toLowerCase() !== 'news.google.com' || u.username || u.password) {
    throw new Error('Only https://news.google.com/articles/... URLs are supported');
  }
  if (!/^\/(?:rss\/)?articles\//.test(u.pathname)) {
    throw new Error('URL must be a /articles/ or /rss/articles/ Google News link');
  }
  if (u.pathname.startsWith('/articles/')) u.pathname = '/rss' + u.pathname;
  return u.toString();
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
    const parsed = new URL(hit[0]);
    if (parsed.hostname.endsWith('google.com')) return null;
    return parsed.toString();
  } catch { return null; }
}

export async function decodeGoogleNewsUrl(rawUrl, { fetchImpl = globalThis.fetch } = {}) {
  const norm = validateGoogleNewsUrl(rawUrl);
  const offline = tryOfflineLegacyDecode(norm);
  if (offline) return { ok: true, method: 'offline_base64', publisherUrl: offline };

  const res = await fetchImpl(norm, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(10000) });
  if (!res.ok) return { ok: false, error: 'HTTP ' + res.status };
  const html = await res.text();
  const sg = html.match(/data-n-a-sg="([^"]+)"/)?.[1];
  const ts = Number(html.match(/data-n-a-ts="(\d+)"/)?.[1]);
  const id = html.match(/data-n-a-id="([^"]+)"/)?.[1];
  if (!sg || !ts || !id) return { ok: false, error: 'Decode tokens not found (~590KB offset)' };

  const inner = JSON.stringify(['garturlreq', [['X','X',['X','X'],null,null,1,1,'US:en',null,1,null,null,null,null,null,0,1],'X','X',1,[1,1,1],1,1,null,0,0,null,0], id, ts, sg]);
  const body = 'f.req=' + encodeURIComponent(JSON.stringify([[['Fbv4je', inner, null, '1']]]));
  const rpc = await fetchImpl(BATCH_URL, {
    method: 'POST',
    headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
    body,
    signal: AbortSignal.timeout(10000),
  });
  const text = await rpc.text();
  const unescaped = text.replace(/\\\//g, '/').replace(/\\u0026/gi, '&').replace(/\\u003d/gi, '=');
  const urls = unescaped.match(/https?:\/\/[^"\\\s<>]+/g) || [];
  const pub = urls.find((u) => { try { return !new URL(u).hostname.endsWith('google.com') && !new URL(u).hostname.endsWith('gstatic.com'); } catch { return false; } });
  return pub ? { ok: true, method: 'batchexecute', publisherUrl: pub } : { ok: false, error: 'No publisher URL in RPC response' };
}
