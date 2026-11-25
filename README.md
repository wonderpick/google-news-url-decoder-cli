# Google News URL Decoder CLI (Zero-Dependency, Pure HTTP)

Decode encrypted `https://news.google.com/rss/articles/CBMi...` (and `AU_yqL...`) redirect URLs into real publisher URLs in pure HTTP — no Playwright, no Puppeteer, no proxies.

> **Prefer a zero-install browser tool?** Try our free live web decoder (zero login, instant CSV):
> 👉 **https://wonderpick.github.io/apify-b2b-ecom-automation-kit/tools/google-news-url-decoder.html**

## Quick Start (1-Line `npx`)

```bash
npx -y github:wonderpick/google-news-url-decoder-cli "https://news.google.com/rss/articles/CBMi..."
```

## Programmatic Usage (Node.js 20+)

```js
import { decodeGoogleNewsUrl } from './src/index.mjs';
const result = await decodeGoogleNewsUrl('https://news.google.com/rss/articles/CBMi...');
console.log(result.publisherUrl);
```

## Need 100–5,000+ Full-Text Articles + 512-Token RAG Chunks + Crisis Triggers?
Run our hosted 128 MB pure-HTTP Actor on Apify (includes **$5/month free starter credits**, no credit card required — covers ~3,300 full-text articles):
- **Apify Actor:** https://apify.com/maitreya_buddha/google-news-intel-rag-trigger-monitor
- **Full Technical Guide:** https://wonderpick.github.io/apify-b2b-ecom-automation-kit/guides/decode-google-news-urls-2026.html
