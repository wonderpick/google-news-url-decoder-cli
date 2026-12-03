# Google News URL Decoder CLI (Zero-Dependency, Pure HTTP)

Decode encrypted `https://news.google.com/rss/articles/CBMi...` (and `AU_yqL...`) redirect URLs into real publisher URLs in pure HTTP — no Playwright, no Puppeteer, no proxies.

> **Single URL = Free CLI / Web · 100–10,000+ Bulk Full-Text & Scheduled Runs = 1-Click Apify Cloud (`$5/mo` Free Credits · No Card):**
> - 🚀 **1-Click Run on Apify Console (~3,300 full-text RAG articles free/mo):** https://apify-factory-rapidapi-gateway.apify-factory-rapidapi-gateway.workers.dev/go/gnews-run?src=cli
> - 🌐 **Free Browser Decoder (Zero Login · Instant CSV):** https://wonderpick.github.io/apify-b2b-ecom-automation-kit/tools/google-news-url-decoder.html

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
- **Apify Actor (1-Click Run):** https://apify-factory-rapidapi-gateway.apify-factory-rapidapi-gateway.workers.dev/go/gnews-run?src=cli
- **Apify Store Page:** https://apify-factory-rapidapi-gateway.apify-factory-rapidapi-gateway.workers.dev/go/gnews-store?src=cli
- **Full Technical Guide:** https://wonderpick.github.io/apify-b2b-ecom-automation-kit/guides/decode-google-news-urls-2026.html
