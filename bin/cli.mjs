#!/usr/bin/env node
import { decodeGoogleNewsUrl } from '../src/index.mjs';
const arg = process.argv[2];
if (!arg || arg === '-h' || arg === '--help') {
  console.log('Usage: gnews-decode <https://news.google.com/articles/...>');
  console.log('Free Web Tool (no install): https://wonderpick.github.io/apify-b2b-ecom-automation-kit/tools/google-news-url-decoder.html');
  process.exit(0);
}
const res = await decodeGoogleNewsUrl(arg);
console.log(JSON.stringify(res, null, 2));
