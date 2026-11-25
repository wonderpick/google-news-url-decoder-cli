import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import {
  decodeGoogleNewsUrl,
  isGoogleOwnedHost,
  parseBatchexecuteResponse,
  safeFetchGoogle,
  tryOfflineLegacyDecode,
  validateGoogleNewsUrl,
} from '../src/index.mjs';

test('validates news.google.com URLs and decodes legacy Base64 protobufs offline', () => {
  assert.throws(() => validateGoogleNewsUrl('https://evil.com/articles/abc'));
  assert.throws(() => validateGoogleNewsUrl('https://news.google.com:8443/articles/abc'));
  assert.throws(() => validateGoogleNewsUrl('https://user:pass@news.google.com/articles/abc'));
  const b64 = Buffer.from('\x08\x13\x22\x24https://techcrunch.com/2026/11/test\xd2\x01\x00', 'binary').toString('base64url');
  assert.equal(tryOfflineLegacyDecode(`https://news.google.com/articles/${b64}`), 'https://techcrunch.com/2026/11/test');
});

test('excludes googleusercontent.com, parses wrb.fr JSON slots, and enforces SSRF/redirect/cap/exit-code guards', async () => {
  assert.equal(isGoogleOwnedHost('https://lh3.googleusercontent.com/img.png'), true);
  const inner = JSON.stringify(['garturlres', 'https://www.reuters.com/technology/ai-chips']);
  const wrbPayload = `)]}'\n\n[["wrb.fr","Fbv4je",${JSON.stringify(inner)},null,null,null,"1"]]`;
  assert.equal(parseBatchexecuteResponse(wrbPayload), 'https://www.reuters.com/technology/ai-chips');

  const gucOnly = `["wrb.fr","Fbv4je",${JSON.stringify(JSON.stringify(['garturlres', 'https://lh3.googleusercontent.com/foo']))},null,null,null,"1"]`;
  assert.equal(parseBatchexecuteResponse(gucOnly), null);

  const mockFetch = async (url) => {
    if (String(url).includes('/rss/articles/')) {
      return new Response('<c-wiz data-n-a-sg="SG123" data-n-a-ts="1764000000" data-n-a-id="AU_yqL_TestToken123456"></c-wiz>', { status: 200 });
    }
    if (String(url).includes('batchexecute')) {
      return new Response(wrbPayload, { status: 200 });
    }
    return new Response('', { status: 404 });
  };
  const dec = await decodeGoogleNewsUrl('https://news.google.com/articles/AU_yqL_TestToken123456', { fetchImpl: mockFetch });
  assert.equal(dec.ok, true);
  assert.equal(dec.publisherUrl, 'https://www.reuters.com/technology/ai-chips');

  const blockedRedir = await safeFetchGoogle('https://news.google.com/rss/articles/AU_yqL_Test', {
    fetchImpl: async () => new Response(null, { status: 302, headers: { Location: 'https://evil.example/steal' } }),
  });
  assert.equal(blockedRedir.ok, false);
  assert.equal(blockedRedir.status, 400);

  let exitedNonZero = false;
  try {
    execFileSync(process.execPath, ['bin/cli.mjs', 'https://evil.com/articles/abc'], { encoding: 'utf8', stdio: 'pipe' });
  } catch (err) {
    exitedNonZero = err.status === 1;
  }
  assert.equal(exitedNonZero, true);
});
