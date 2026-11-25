import assert from 'node:assert/strict';
import test from 'node:test';
import { tryOfflineLegacyDecode, validateGoogleNewsUrl } from '../src/index.mjs';

test('validates news.google.com URLs and decodes legacy Base64 protobufs offline', () => {
  assert.throws(() => validateGoogleNewsUrl('https://evil.com/articles/abc'));
  const b64 = Buffer.from('\x08\x13\x22\x24https://techcrunch.com/2026/11/test\xd2\x01\x00', 'binary').toString('base64url');
  assert.equal(tryOfflineLegacyDecode('https://news.google.com/articles/' + b64), 'https://techcrunch.com/2026/11/test');
});
