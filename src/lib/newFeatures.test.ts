import test from 'node:test';
import assert from 'node:assert/strict';
import { extractSitemapUrls } from './sitemap';
import {
  buildLeadsCsv,
  escapeCsvCell,
  extractProductSuggestions,
  isWidgetOriginAllowed,
} from './widgetSecurity';
import { SlidingWindowRateLimiter } from './rateLimit';

test('extractSitemapUrls parses urlset, child sitemaps, filters assets, and prioritizes policies', () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
    <urlset>
      <url><loc>https://shop.example.com/blog/news</loc></url>
      <url><loc>https://shop.example.com/logo.png</loc></url>
      <url><loc>https://other.example.com/policies/refund-policy</loc></url>
      <url><loc><![CDATA[https://shop.example.com/policies/shipping-policy]]></loc></url>
      <url><loc>https://shop.example.com/products/canvas-tote</loc></url>
    </urlset>`;
  const res = extractSitemapUrls(xml, 'https://shop.example.com');
  assert.deepEqual(res.urls, [
    'https://shop.example.com/policies/shipping-policy',
    'https://shop.example.com/products/canvas-tote',
    'https://shop.example.com/blog/news',
  ]);

  const idxXml = `<sitemapindex><sitemap><loc>https://shop.example.com/sitemap_products_1.xml</loc></sitemap></sitemapindex>`;
  assert.deepEqual(extractSitemapUrls(idxXml, 'https://shop.example.com').childSitemaps, [
    'https://shop.example.com/sitemap_products_1.xml',
  ]);
});

test('isWidgetOriginAllowed enforces allowlist while permitting subdomains and app host', () => {
  assert.equal(
    isWidgetOriginAllowed({
      allowedDomains: [],
      originHeader: 'https://anywhere.example',
    }),
    true
  );
  assert.equal(
    isWidgetOriginAllowed({
      allowedDomains: ['mystore.com'],
      originHeader: 'https://www.mystore.com',
    }),
    true
  );
  assert.equal(
    isWidgetOriginAllowed({
      allowedDomains: ['mystore.com'],
      originHeader: 'https://evil-mystore.com',
    }),
    false
  );
  assert.equal(
    isWidgetOriginAllowed({
      allowedDomains: ['mystore.com'],
      originHeader: 'https://preview.run.app',
      appHostHeader: 'preview.run.app',
    }),
    true
  );
});

test('extractProductSuggestions finds Shopify catalog items and product URLs safely', () => {
  const suggestions = extractProductSuggestions([
    {
      id: 'c1',
      sourceId: 's1',
      sourceTitle: 'Shopify Product Catalog (2 products)',
      sourceUrl: 'https://store.example.com/products.json',
      wordCount: 20,
      content:
        'Canvas Tote ($29.00) [In stock] — URL: https://store.example.com/products/canvas-tote\nWool Beanie ($18.00) [In stock] — URL: https://store.example.com/products/wool-beanie',
    },
  ]);
  assert.equal(suggestions.length, 2);
  assert.equal(suggestions[0].title, 'Canvas Tote');
  assert.equal(suggestions[0].price, '$29.00');
  assert.equal(suggestions[0].url, 'https://store.example.com/products/canvas-tote');

  const shopifyFormatted = extractProductSuggestions([
    {
      id: 'c2',
      sourceId: 's2',
      sourceTitle: 'Shopify Product Catalog',
      sourceUrl: 'https://store.example.com/products.json',
      wordCount: 25,
      content:
        'Product: Captain Tee\nCategory: Apparel | Price: $24.00 | Availability: In stock | URL: https://store.example.com/products/captain-tee\nDescription: Soft cotton tee.',
    },
  ]);
  assert.equal(shopifyFormatted.length, 1);
  assert.equal(shopifyFormatted[0].title, 'Captain Tee');
  assert.equal(shopifyFormatted[0].price, '$24.00');
  assert.equal(shopifyFormatted[0].url, 'https://store.example.com/products/captain-tee');
});

test('buildLeadsCsv neutralizes spreadsheet formula injection', () => {
  assert.equal(escapeCsvCell('=CMD("calc")'), '\'=CMD("calc")'.replace(/"/g, '""').replace(/^(.+)$/, '"$1"'));
  const csv = buildLeadsCsv([
    {
      name: 'Alice, Jr.',
      email: 'alice@example.com',
      phone: '+1-555-0100',
      note: 'Need bulk quote',
      status: 'new',
      pageUrl: 'https://store.example.com/pricing',
      createdAt: '2026-12-18T12:00:00Z',
    },
  ]);
  assert.match(csv, /"Alice, Jr."/);
  assert.match(csv, /alice@example\.com/);
});

test('SlidingWindowRateLimiter enforces cap and resets after window', () => {
  const limiter = new SlidingWindowRateLimiter(2, 10_000);
  assert.equal(limiter.check('ip:bot', 1000).allowed, true);
  assert.equal(limiter.check('ip:bot', 2000).allowed, true);
  const blocked = limiter.check('ip:bot', 3000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds > 0);
  assert.equal(limiter.check('ip:bot', 12_000).allowed, true);
});
