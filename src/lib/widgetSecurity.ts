import type { KnowledgeChunk, ProductSuggestion } from './types';
import { toSafeHttpUrl } from './validation';

function normalizeHost(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
    .replace(/:\d+$/, '');
}

export function extractHostnameFromHeader(headerValue: string | undefined | null): string | null {
  if (!headerValue) return null;
  const trimmed = headerValue.trim();
  if (!trimmed || trimmed === 'null') return null;
  try {
    const parsed = new URL(trimmed);
    return parsed.hostname.toLowerCase();
  } catch {
    return null;
  }
}

export function isDomainMatch(candidateHost: string, allowedPattern: string): boolean {
  const candidate = normalizeHost(candidateHost);
  const pattern = normalizeHost(allowedPattern).replace(/^\*\./, '');
  if (!candidate || !pattern) return false;
  return candidate === pattern || candidate.endsWith(`.${pattern}`);
}

export function isWidgetOriginAllowed(args: {
  allowedDomains: string[];
  originHeader?: string | null;
  refererHeader?: string | null;
  appHostHeader?: string | null;
}): boolean {
  const cleanAllowed = (args.allowedDomains ?? [])
    .map((d) => normalizeHost(d))
    .filter(Boolean);

  // Empty allowlist permits all host websites
  if (cleanAllowed.length === 0) return true;

  const requestHost =
    extractHostnameFromHeader(args.originHeader) ??
    extractHostnameFromHeader(args.refererHeader);

  // Same-server / direct non-browser calls without Origin or Referer are allowed
  if (!requestHost) return true;

  // Always allow localhost previews and the app's own host for live demos & sandbox
  if (requestHost === 'localhost' || requestHost === '127.0.0.1') return true;
  if (args.appHostHeader) {
    const appHost = normalizeHost(args.appHostHeader.split(',')[0] || '');
    if (appHost && requestHost === appHost) return true;
  }

  return cleanAllowed.some((pattern) => isDomainMatch(requestHost, pattern));
}

export function extractProductSuggestions(chunks: KnowledgeChunk[], limit = 3): ProductSuggestion[] {
  const suggestions: ProductSuggestion[] = [];
  const seen = new Set<string>();

  const pushUnique = (title: string, rawUrl: string | undefined, price?: string) => {
    if (suggestions.length >= limit || !rawUrl) return;
    const safeUrl = toSafeHttpUrl(rawUrl);
    if (!safeUrl || seen.has(safeUrl) || /\.json(\?|$)/i.test(safeUrl)) return;
    const cleanTitle = title.replace(/^[-•*\d.\s]+/, '').replace(/^Product:\s*/i, '').trim();
    if (!cleanTitle || cleanTitle.length < 2 || cleanTitle.length > 90) return;
    seen.add(safeUrl);
    suggestions.push({
      title: cleanTitle,
      url: safeUrl,
      price: price?.trim().slice(0, 30) || undefined,
    });
  };

  for (const chunk of chunks) {
    if (suggestions.length >= limit) break;

    // 1) Real Shopify catalog format from formatShopifyProductsCatalog():
    //    "Product: <title>\n... | Price: $19.99 | ... | URL: https://..."
    const shopifyBlockRe = /^Product:\s*(.+?)\r?\n([^\n]*URL:\s*(https?:\/\/[^\s|]+).*)$/gm;
    let blockMatch: RegExpExecArray | null;
    while ((blockMatch = shopifyBlockRe.exec(chunk.content)) !== null && suggestions.length < limit) {
      const priceMatch = blockMatch[2].match(/Price:\s*([^|\n]+)/i);
      pushUnique(blockMatch[1], blockMatch[3], priceMatch?.[1]);
    }

    // 2) Single-line catalog format:
    //    "Title ($19.99) [In stock] — URL: https://..."
    const lineRe = /^(.+?)(?:\s+\(([^)]+)\))?(?:\s+\[[^\]]+\])?\s+[—-]\s+URL:\s*(https?:\/\/\S+)\s*$/gm;
    let lineMatch: RegExpExecArray | null;
    while ((lineMatch = lineRe.exec(chunk.content)) !== null && suggestions.length < limit) {
      pushUnique(lineMatch[1], lineMatch[3], lineMatch[2]);
    }
  }

  // Fallback: include distinct product/pricing HTML source links if no inline catalog entries matched
  if (suggestions.length === 0) {
    for (const chunk of chunks) {
      if (suggestions.length >= limit) break;
      const safeUrl = toSafeHttpUrl(chunk.sourceUrl);
      if (!safeUrl || seen.has(safeUrl) || /\.json(\?|$)/i.test(safeUrl)) continue;
      if (/\/(products|collections|pricing|plans)\b/i.test(safeUrl)) {
        seen.add(safeUrl);
        suggestions.push({
          title: chunk.sourceTitle.slice(0, 90),
          url: safeUrl,
        });
      }
    }
  }

  return suggestions;
}

export function escapeCsvCell(value: unknown): string {
  let str = String(value ?? '').replace(/\r\n/g, '\n');
  // Prevent CSV formula injection in Excel / Google Sheets
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildLeadsCsv(
  leads: Array<{
    name: string;
    email: string;
    phone?: string;
    note?: string;
    status: string;
    pageUrl: string;
    createdAt: string;
  }>
): string {
  const header = ['Name', 'Email', 'Phone', 'Status', 'Message / Note', 'Page URL', 'Captured At'];
  const rows = leads.map((lead) => [
    lead.name,
    lead.email,
    lead.phone ?? '',
    lead.status,
    lead.note ?? '',
    lead.pageUrl,
    lead.createdAt,
  ]);
  return [header, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
}
