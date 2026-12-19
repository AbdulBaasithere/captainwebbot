import dns from 'node:dns/promises';
import net from 'node:net';
import crypto from 'node:crypto';
import * as cheerio from 'cheerio';
import {
  chunkText,
  countWords,
  normalizeWhitespace,
  validateCrawlUrl,
} from '../src/lib/knowledge';
import { formatShopifyProductsCatalog, type ShopifyProductInput } from '../src/lib/shopify';
import { extractSitemapUrls, prioritizeCrawlUrls } from '../src/lib/sitemap';
import type { KnowledgeSource } from '../src/lib/types';

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    const [a, b] = parts;
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower.startsWith('::ffff:')) {
      const tail = lower.slice('::ffff:'.length);
      if (net.isIPv4(tail)) {
        return isPrivateIp(tail);
      }
      return true;
    }
    return (
      lower === '::1' ||
      lower === '::' ||
      lower.startsWith('fe80:') ||
      lower.startsWith('fc') ||
      lower.startsWith('fd') ||
      lower.startsWith('ff')
    );
  }
  return true;
}

async function assertPublicHost(urlStr: string): Promise<void> {
  const parsed = new URL(urlStr);
  const host = parsed.hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(host)) {
    if (isPrivateIp(host)) {
      throw new Error('Private or loopback IP addresses are not permitted.');
    }
    return;
  }
  const records = await dns.lookup(host, { all: true });
  if (!records.length || records.some((r) => isPrivateIp(r.address))) {
    throw new Error('Target domain resolved to a non-public IP address.');
  }
}

async function fetchWithSafeRedirects(
  urlStr: string,
  init: { timeoutMs: number; accept: string },
  maxHops = 5
): Promise<{ response: Response; finalUrl: string }> {
  let current = urlStr;
  for (let hop = 0; hop <= maxHops; hop++) {
    const check = validateCrawlUrl(current);
    if (!check.valid || !check.normalizedUrl) {
      throw new Error(check.error || `Blocked disallowed redirect URL: ${current}`);
    }
    await assertPublicHost(check.normalizedUrl);

    const response = await fetch(check.normalizedUrl, {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(init.timeoutMs),
      headers: {
        'User-Agent': 'CaptainAICrawler/1.0 (+https://captainai.local)',
        Accept: init.accept,
      },
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) {
        return { response, finalUrl: check.normalizedUrl };
      }
      if (hop === maxHops) {
        throw new Error('Too many redirects.');
      }
      current = new URL(location, check.normalizedUrl).toString();
      continue;
    }

    return { response, finalUrl: check.normalizedUrl };
  }
  throw new Error('Too many redirects.');
}

function extractJsonLdSnippets($: cheerio.CheerioAPI): string[] {
  const snippets: string[] = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    const raw = $(el).html();
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as unknown;
      const items = Array.isArray(parsed) ? parsed : [parsed];
      for (const item of items) {
        if (!item || typeof item !== 'object') continue;
        const rec = item as Record<string, unknown>;
        const type = String(rec['@type'] || '');
        if (type === 'Product' && typeof rec.name === 'string') {
          const offers = rec.offers as Record<string, unknown> | undefined;
          const price = offers?.price ? `${offers.priceCurrency || ''} ${offers.price}`.trim() : '';
          const desc = typeof rec.description === 'string' ? normalizeWhitespace(rec.description).slice(0, 300) : '';
          snippets.push(
            [`Product: ${rec.name}`, price ? `Price: ${price}` : '', desc]
              .filter(Boolean)
              .join(' — ')
          );
        } else if (type === 'FAQPage' && Array.isArray(rec.mainEntity)) {
          for (const q of rec.mainEntity.slice(0, 10)) {
            if (!q || typeof q !== 'object') continue;
            const qRec = q as Record<string, unknown>;
            const accepted = qRec.acceptedAnswer as Record<string, unknown> | undefined;
            if (typeof qRec.name === 'string' && typeof accepted?.text === 'string') {
              snippets.push(`FAQ: ${qRec.name} — ${normalizeWhitespace(accepted.text)}`);
            }
          }
        }
      }
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  });
  return snippets;
}

function isShopifyResponse(html: string, headers: Headers, urlStr: string): boolean {
  if (urlStr.includes('.myshopify.com')) return true;
  if (headers.get('x-shopid') || headers.get('x-shopify-stage')) return true;
  return html.includes('cdn.shopify.com') || html.includes('Shopify.theme');
}

function extractCleanTextAndLinks(html: string, pageUrl: string): {
  title: string;
  content: string;
  links: string[];
} {
  const $ = cheerio.load(html);
  const rawTitle =
    $('title').first().text().trim() ||
    $('h1').first().text().trim() ||
    new URL(pageUrl).hostname;
  const title = normalizeWhitespace(rawTitle).slice(0, 140);

  const jsonLdBlocks = extractJsonLdSnippets($);

  const origin = new URL(pageUrl).origin;
  const linksSet = new Set<string>();
  $('a[href]').each((_, el) => {
    const href = $(el).attr('href');
    if (!href) return;
    if (
      href.startsWith('#') ||
      href.startsWith('mailto:') ||
      href.startsWith('tel:') ||
      href.startsWith('javascript:')
    ) {
      return;
    }
    try {
      const resolved = new URL(href, pageUrl);
      if (resolved.origin !== origin) return;
      if (
        /\.(png|jpe?g|gif|svg|webp|pdf|zip|css|js|ico|woff2?)$/i.test(resolved.pathname) ||
        resolved.pathname.startsWith('/cart') ||
        resolved.pathname.startsWith('/account')
      ) {
        return;
      }
      resolved.hash = '';
      linksSet.add(resolved.toString());
    } catch {
      // ignore invalid href
    }
  });

  // Remove non-content elements
  $('script, style, noscript, iframe, svg, canvas, nav, footer, header, form').remove();

  const metaDescription = $('meta[name="description"]').attr('content')?.trim();

  const blocks: string[] = [];
  if (metaDescription) {
    blocks.push(metaDescription);
  }
  blocks.push(...jsonLdBlocks);

  const root = $('main, article').first().length ? $('main, article').first() : $('body');
  root.find('h1, h2, h3, h4, p, li, td, th, blockquote, pre, .rte').each((_, el) => {
    const text = normalizeWhitespace($(el).text());
    if (text.length >= 12) {
      blocks.push(text);
    }
  });

  // Fallback to full body text if structured tags were sparse
  const combined =
    blocks.length > 0
      ? Array.from(new Set(blocks)).join('\n\n')
      : normalizeWhitespace($('body').text());

  // Prioritize helpful store/doc pages first
  const sortedLinks = Array.from(linksSet).sort((a, b) => {
    const score = (u: string) =>
      u.includes('/policies/') || u.includes('/pages/') || u.includes('/faq') || u.includes('/docs')
        ? 0
        : u.includes('/collections/') || u.includes('/products/')
          ? 1
          : 2;
    return score(a) - score(b);
  });

  return {
    title,
    content: combined.slice(0, 20000),
    links: sortedLinks,
  };
}

async function tryFetchShopifyCatalog(
  botId: string,
  origin: string
): Promise<KnowledgeSource | null> {
  try {
    const catalogUrl = `${origin}/products.json?limit=30`;
    const { response: res } = await fetchWithSafeRedirects(catalogUrl, {
      timeoutMs: 6000,
      accept: 'application/json',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { products?: ShopifyProductInput[] };
    if (!data || !Array.isArray(data.products) || data.products.length === 0) {
      return null;
    }

    const formatted = formatShopifyProductsCatalog(origin, data.products);
    if (!formatted) return null;

    const chunks = chunkText(formatted);
    return {
      id: `src_${crypto.randomBytes(6).toString('hex')}`,
      botId,
      type: 'website',
      title: `Shopify Product Catalog (${data.products.length} products)`,
      url: `${origin}/products.json`,
      content: formatted.slice(0, 30000),
      wordCount: countWords(formatted),
      chunkCount: Math.max(1, chunks.length),
      status: 'trained',
      updatedAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

async function discoverSitemapUrls(origin: string, maxUrls: number): Promise<string[]> {
  const collected: string[] = [];
  const seen = new Set<string>();
  const toCheck: string[] = [`${origin}/sitemap.xml`];
  const checked = new Set<string>();
  let childCount = 0;

  while (toCheck.length > 0 && collected.length < maxUrls && checked.size < 4) {
    const smUrl = toCheck.shift()!;
    if (checked.has(smUrl)) continue;
    checked.add(smUrl);

    try {
      const { response } = await fetchWithSafeRedirects(smUrl, {
        timeoutMs: 5000,
        accept: 'application/xml,text/xml,text/plain;q=0.8',
      });
      if (!response.ok) continue;
      const xml = (await response.text()).slice(0, 1_000_000);
      const parsed = extractSitemapUrls(xml, origin);
      for (const u of parsed.urls) {
        if (!seen.has(u)) {
          seen.add(u);
          collected.push(u);
        }
      }
      for (const child of parsed.childSitemaps) {
        if (childCount < 3 && !checked.has(child)) {
          childCount += 1;
          toCheck.push(child);
        }
      }
    } catch {
      // Sitemap optional; ignore fetch errors
    }
  }

  return prioritizeCrawlUrls(collected).slice(0, maxUrls);
}

export async function crawlWebsite(args: {
  botId: string;
  startUrl: string;
  maxPages?: number;
}): Promise<{ sources: KnowledgeSource[]; warnings: string[] }> {
  const validation = validateCrawlUrl(args.startUrl);
  if (!validation.valid || !validation.normalizedUrl) {
    throw new Error(validation.error || 'Invalid URL.');
  }

  const maxPages = Math.max(1, Math.min(args.maxPages ?? 5, 50));
  const startedAt = Date.now();
  const maxDurationMs = 45_000;
  const origin = new URL(validation.normalizedUrl).origin;
  const queue: string[] = [validation.normalizedUrl];
  const visited = new Set<string>();
  const sources: KnowledgeSource[] = [];
  const warnings: string[] = [];
  let shopifyCatalogChecked = false;

  await assertPublicHost(validation.normalizedUrl);

  // Discover pages from sitemap.xml first when crawling multiple pages
  if (maxPages > 1) {
    const sitemapUrls = await discoverSitemapUrls(origin, maxPages * 2);
    for (const u of sitemapUrls) {
      if (u !== validation.normalizedUrl && !queue.includes(u)) {
        queue.push(u);
      }
    }
  }

  while (queue.length > 0 && sources.length < maxPages) {
    if (Date.now() - startedAt > maxDurationMs) {
      warnings.push(`Crawl stopped at ${sources.length} page(s) to stay within the 45-second timeout.`);
      break;
    }
    const currentUrl = queue.shift()!;
    if (visited.has(currentUrl)) continue;
    visited.add(currentUrl);

    try {
      const { response, finalUrl } = await fetchWithSafeRedirects(currentUrl, {
        timeoutMs: 8000,
        accept: 'text/html,application/xhtml+xml',
      });

      if (!response.ok) {
        warnings.push(`${finalUrl} returned HTTP ${response.status}.`);
        continue;
      }

      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('text/html') && !contentType.includes('text/plain')) {
        continue;
      }

      const html = (await response.text()).slice(0, 1_500_000);
      const isShopify = isShopifyResponse(html, response.headers, finalUrl);

      if (isShopify && !shopifyCatalogChecked) {
        shopifyCatalogChecked = true;
        const origin = new URL(finalUrl).origin;
        const catalogSource = await tryFetchShopifyCatalog(args.botId, origin);
        if (catalogSource) {
          sources.push(catalogSource);
        }
        // Also queue standard Shopify policy URLs if not yet queued
        for (const policyPath of ['/policies/shipping-policy', '/policies/refund-policy']) {
          const policyUrl = `${origin}${policyPath}`;
          if (!visited.has(policyUrl) && !queue.includes(policyUrl)) {
            queue.unshift(policyUrl);
          }
        }
      }

      const extracted = extractCleanTextAndLinks(html, finalUrl);
      const wordCount = countWords(extracted.content);

      if (wordCount >= 10 && sources.length < maxPages) {
        const chunks = chunkText(extracted.content);
        sources.push({
          id: `src_${crypto.randomBytes(6).toString('hex')}`,
          botId: args.botId,
          type: 'website',
          title: extracted.title || finalUrl,
          url: finalUrl,
          content: extracted.content,
          wordCount,
          chunkCount: Math.max(1, chunks.length),
          status: 'trained',
          updatedAt: new Date().toISOString(),
        });
      }

      for (const link of extracted.links) {
        if (!visited.has(link) && queue.length < maxPages * 3) {
          queue.push(link);
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Request failed';
      warnings.push(`${currentUrl}: ${msg}`);
    }
  }

  return { sources, warnings };
}
