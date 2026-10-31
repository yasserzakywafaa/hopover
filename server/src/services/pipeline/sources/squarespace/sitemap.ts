import { ReadSession } from "./fetcher";

const MAX_URLS = 5000;

const locs = (xml: string): string[] =>
  [...xml.matchAll(/<loc>\s*(?:<!\[CDATA\[)?([^<\]]+?)(?:\]\]>)?\s*<\/loc>/g)].map((m) =>
    m[1].trim().replace(/&amp;/g, "&"),
  );

/** All page URLs from /sitemap.xml (follows a sitemap index one level). */
export const readSitemap = async (session: ReadSession): Promise<string[]> => {
  const root = await session.get("/sitemap.xml", "application/xml,text/xml");
  if (!root) return [];

  if (/<sitemapindex/i.test(root.body)) {
    const urls: string[] = [];
    for (const child of locs(root.body).slice(0, 20)) {
      const response = await session.get(child, "application/xml,text/xml");
      if (response) urls.push(...locs(response.body));
      if (urls.length >= MAX_URLS) break;
    }
    return [...new Set(urls)].slice(0, MAX_URLS);
  }
  return [...new Set(locs(root.body))].slice(0, MAX_URLS);
};

/** First path segment, e.g. "/shop/p/mug" → "shop". "" for the home page. */
export const firstSegment = (url: string): string => {
  try {
    return new URL(url).pathname.split("/").filter(Boolean)[0] ?? "";
  } catch {
    return "";
  }
};
