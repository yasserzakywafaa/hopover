import * as html from "./html";

import { SnapshotPage } from "../../snapshot";
import { handleFromUrl } from "./products";

/** Paths under a blog that are not posts: tag/category/author listings, feeds, pagination. */
const NOT_A_POST = /\/(tag|tags|category|categories|author|feed|rss|page)(\/|$)|[?&](offset|tag|category|author|month)=/i;

/** True when `url` is a post of the blog at `blogUrl` (any depth below it). */
export const isPostUrl = (url: string, blogUrl: string): boolean => {
  const blog = html.pathKey(blogUrl);
  const path = html.pathKey(url);
  return path.startsWith(blog + "/") && path !== blog && !NOT_A_POST.test(url) && !/\.(xml|rss|json)$/i.test(path);
};

/**
 * Post links on a blog listing page, newest first as displayed: 7.0
 * `.BlogList-item-title`, 7.1 `.blog-title a` / `.blog-item a`, then any
 * link below the blog's path.
 */
export const blogPostLinks = ($: html.Root, blogUrl: string): string[] => {
  const links: string[] = [];
  const push = (href?: string) => {
    if (!href) return;
    try {
      const url = new URL(href, blogUrl);
      url.hash = "";
      if (isPostUrl(url.toString(), blogUrl) && !links.includes(url.toString())) links.push(url.toString());
    } catch {
      // ignore broken links
    }
  };
  $(".BlogList-item-title, .blog-title a, .blog-item a, article.BlogList-item a, .summary-title-link, .entry-title a").each((_, el) => push($(el).attr("href")));
  $("main a[href], #sections a[href], .Main a[href], article a[href]").each((_, el) => push($(el).attr("href")));
  return links;
};

const toIso = (value?: string | null): string | undefined => {
  if (!value) return undefined;
  // Squarespace writes offsets without a colon ("-0400"); Date handles both.
  const date = new Date(value.trim().replace(/([+-]\d{2})(\d{2})$/, "$1:$2"));
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
};

const absoluteImage = (src: string | undefined, base: string): string | undefined => {
  if (!src) return undefined;
  try {
    return html.originalImageUrl(new URL(src.startsWith("//") ? `https:${src}` : src, base).toString().replace(/^http:\/\//, "https://"));
  } catch {
    return undefined;
  }
};

/**
 * A blog post from its public page: title, date, author, excerpt, featured
 * image and tags from the page's meta (itemprop / Open Graph), JSON-LD
 * BlogPosting and the post's own markup; body = the post content only.
 */
export const blogPostFromHtml = (pageHtml: string, url: string, blogHandle: string): SnapshotPage => {
  const $ = html.load(pageHtml);
  const seo = html.pageSeo($);
  const ld = html.jsonLd($).find((node) => /BlogPosting|Article|NewsArticle/.test(String(node["@type"]))) ?? {};
  const siteSuffix = /\s+[—|]\s+[^—|]+$/;

  const title =
    html.text($(".BlogItem-title, .blog-item-title h1, h1.entry-title, .blog-title, article h1").first().text()) ||
    html.text(ld.headline) ||
    html.text($('meta[property="og:title"]').attr("content")).replace(siteSuffix, "") ||
    html.text($("h1").first().text()) ||
    seo.title?.replace(siteSuffix, "") ||
    handleFromUrl(url);

  const publishedAt =
    toIso($('meta[itemprop="datePublished"]').attr("content")) ??
    toIso(ld.datePublished) ??
    toIso($('meta[property="article:published_time"]').attr("content")) ??
    toIso($("article time[datetime], .BlogItem time[datetime], .blog-item time[datetime], time.dt-published").first().attr("datetime"));

  const ldAuthor = Array.isArray(ld.author) ? ld.author[0] : ld.author;
  const author =
    html.text($('meta[itemprop="author"]').attr("content")) ||
    html.text(typeof ldAuthor === "string" ? ldAuthor : ldAuthor?.name) ||
    html.text($(".Blog-meta-item--author, .blog-author, .entry-author, [data-content-field='author']").first().text()) ||
    undefined;

  const excerpt = html.text($('meta[name="description"]').attr("content") || $('meta[property="og:description"]').attr("content") || ld.description) || undefined;

  const imageUrl =
    absoluteImage($('meta[property="og:image"]').attr("content"), url) ??
    absoluteImage(typeof ld.image === "string" ? ld.image : ld.image?.url, url);

  // Tag names come from the post's tag links (?tag=Name or /tag/name); fall back to hentry slugs.
  const tags = new Set<string>();
  $("article a[href], .BlogItem a[href], .blog-item a[href], .blog-item-meta a[href], .entry-meta a[href]").each((_, el) => {
    try {
      const link = new URL($(el).attr("href") ?? "", url);
      const tag = link.searchParams.get("tag") ?? link.pathname.match(/\/tag\/([^/]+)/)?.[1];
      if (tag) tags.add(html.text(decodeURIComponent(tag.replace(/\+/g, " "))));
    } catch {
      // ignore
    }
  });
  if (!tags.size) for (const slug of html.hentryTags($)) tags.add(slug.replace(/-/g, " "));

  // Body: just the post content when the template marks it.
  const $content = $(".BlogItem-content, .blog-item-content, .entry-content, article [data-content-field='main-content'], article .sqs-layout").first();
  let bodyHtml: string;
  if ($content.length) {
    const $clone = $content.clone();
    $clone.find("script, style, noscript, iframe, form, .sqs-block-newsletter, .newsletter-block").remove();
    bodyHtml = ($clone.html() ?? "").replace(/\s{2,}/g, " ").trim();
  } else {
    bodyHtml = html.mainContentHtml($);
  }

  return {
    role: "blog_post",
    sourceUrl: url,
    handle: handleFromUrl(url),
    title,
    seo,
    bodyHtml,
    images: html.contentImages($, url),
    blogHandle,
    publishedAt,
    author,
    excerpt: excerpt && excerpt.length > 300 ? `${excerpt.slice(0, 297)}…` : excerpt,
    imageUrl,
    tags: [...tags],
  };
};
