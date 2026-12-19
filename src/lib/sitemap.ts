export interface SitemapParseResult {
  urls: string[];
  childSitemaps: string[];
}

function stripCdata(value: string): string {
  return value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim();
}

export function extractSitemapUrls(xml: string, expectedOrigin: string): SitemapParseResult {
  const urls: string[] = [];
  const childSitemaps: string[] = [];
  const seenUrls = new Set<string>();
  const seenSitemaps = new Set<string>();

  const sitemapBlockRe = /<sitemap\b[^>]*>([\s\S]*?)<\/sitemap>/gi;
  let smMatch: RegExpExecArray | null;
  while ((smMatch = sitemapBlockRe.exec(xml)) !== null) {
    const locMatch = /<loc\b[^>]*>([\s\S]*?)<\/loc>/i.exec(smMatch[1]);
    if (!locMatch) continue;
    const raw = stripCdata(locMatch[1]);
    try {
      const parsed = new URL(raw, expectedOrigin);
      if (parsed.origin === expectedOrigin && !seenSitemaps.has(parsed.toString())) {
        seenSitemaps.add(parsed.toString());
        childSitemaps.push(parsed.toString());
      }
    } catch {
      // ignore invalid loc
    }
  }

  const urlBlockRe = /<url\b[^>]*>([\s\S]*?)<\/url>/gi;
  let urlMatch: RegExpExecArray | null;
  while ((urlMatch = urlBlockRe.exec(xml)) !== null) {
    const locMatch = /<loc\b[^>]*>([\s\S]*?)<\/loc>/i.exec(urlMatch[1]);
    if (!locMatch) continue;
    const raw = stripCdata(locMatch[1]);
    try {
      const parsed = new URL(raw, expectedOrigin);
      if (parsed.origin !== expectedOrigin) continue;
      if (
        /\.(png|jpe?g|gif|svg|webp|pdf|zip|css|js|ico|woff2?|xml|mp4|mp3)$/i.test(
          parsed.pathname
        )
      ) {
        continue;
      }
      if (parsed.pathname.startsWith('/cart') || parsed.pathname.startsWith('/account')) {
        continue;
      }
      parsed.hash = '';
      const normalized = parsed.toString();
      if (!seenUrls.has(normalized)) {
        seenUrls.add(normalized);
        urls.push(normalized);
      }
    } catch {
      // ignore invalid loc
    }
  }

  return {
    urls: prioritizeCrawlUrls(urls),
    childSitemaps: childSitemaps.slice(0, 5),
  };
}

export function prioritizeCrawlUrls(urls: string[]): string[] {
  const score = (u: string): number => {
    const lower = u.toLowerCase();
    if (
      lower.includes('/policies/') ||
      lower.includes('/faq') ||
      lower.includes('/docs') ||
      lower.includes('/help') ||
      lower.includes('/support') ||
      lower.includes('/pricing')
    ) {
      return 0;
    }
    if (lower.includes('/pages/') || lower.includes('/about') || lower.includes('/contact')) {
      return 1;
    }
    if (lower.includes('/collections/') || lower.includes('/products/')) {
      return 2;
    }
    return 3;
  };
  return urls.slice().sort((a, b) => score(a) - score(b));
}
