import test from 'node:test';
import assert from 'node:assert/strict';
import { formatShopifyProductsCatalog } from './shopify';
import { buildEmbedSnippet, buildShopifyThemeSnippet } from './snippet';

test('formatShopifyProductsCatalog formats product titles, prices, stock, and descriptions', () => {
  const catalog = formatShopifyProductsCatalog('https://mystore.myshopify.com', [
    {
      title: 'Ceramic Pour-Over Kettle',
      handle: 'ceramic-pour-over-kettle',
      product_type: 'Brewing Gear',
      vendor: 'Veloce',
      body_html: '<p>Precision gooseneck kettle with <strong>matte</strong> finish.</p>',
      variants: [
        { title: 'Black', price: '64.00', available: true },
        { title: 'White', price: '68.00', available: false },
      ],
    },
  ]);

  assert.match(catalog, /Product: Ceramic Pour-Over Kettle/);
  assert.match(catalog, /Price: \$64\.00 - \$68\.00/);
  assert.match(catalog, /Availability: In stock/);
  assert.match(catalog, /https:\/\/mystore\.myshopify\.com\/products\/ceramic-pour-over-kettle/);
  assert.match(catalog, /Precision gooseneck kettle with matte finish\./);
});

test('buildShopifyThemeSnippet includes Liquid comment and widget script tag', () => {
  const snippet = buildShopifyThemeSnippet('https://pagebot.example.com', 'bot_123');
  assert.match(snippet, /layout\/theme\.liquid/);
  assert.match(snippet, /data-bot-id="bot_123"/);
  assert.match(snippet, /https:\/\/pagebot\.example\.com\/widget\.js/);
  assert.ok(buildEmbedSnippet('https://pagebot.example.com/', 'bot_123').includes('https://pagebot.example.com/widget.js'));
});
