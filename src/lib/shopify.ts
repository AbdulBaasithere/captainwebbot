import { normalizeWhitespace } from './knowledge';

export interface ShopifyProductInput {
  title?: string;
  handle?: string;
  product_type?: string;
  vendor?: string;
  body_html?: string;
  tags?: string[] | string;
  variants?: Array<{
    title?: string;
    price?: string;
    available?: boolean;
  }>;
}

function stripHtmlTags(html: string): string {
  return normalizeWhitespace(html.replace(/<[^>]+>/g, ' '));
}

export function formatShopifyProductsCatalog(
  origin: string,
  products: ShopifyProductInput[]
): string {
  if (!Array.isArray(products) || products.length === 0) return '';

  const lines: string[] = [];
  for (const product of products.slice(0, 40)) {
    const title = (product.title || '').trim();
    if (!title) continue;

    const variants = Array.isArray(product.variants) ? product.variants : [];
    const prices = variants
      .map((v) => Number(v.price))
      .filter((n) => Number.isFinite(n) && n >= 0);

    let priceSummary = '';
    if (prices.length > 0) {
      const min = Math.min(...prices);
      const max = Math.max(...prices);
      priceSummary = min === max ? `$${min.toFixed(2)}` : `$${min.toFixed(2)} - $${max.toFixed(2)}`;
    }

    const inStock =
      variants.length === 0 ? true : variants.some((v) => v.available !== false);

    const metaParts = [
      product.product_type ? `Category: ${product.product_type}` : '',
      product.vendor ? `Brand: ${product.vendor}` : '',
      priceSummary ? `Price: ${priceSummary}` : '',
      `Availability: ${inStock ? 'In stock' : 'Out of stock'}`,
      product.handle ? `URL: ${origin}/products/${product.handle}` : '',
    ].filter(Boolean);

    const desc = product.body_html
      ? stripHtmlTags(product.body_html).slice(0, 260)
      : '';

    lines.push(
      `Product: ${title}\n${metaParts.join(' | ')}${desc ? `\nDescription: ${desc}` : ''}`
    );
  }

  return lines.join('\n\n');
}
