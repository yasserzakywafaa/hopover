import { headTag, type HeadTags } from "@yasserzakywafaa/client-core/web/framework";

const TITLE = "Squarespace to Shopify migration, design included | Hopover";
const SHARE_TITLE = "Hopover: Squarespace to Shopify, design included";

/**
 * Default title, share tags and site verification (what index.html had). A
 * page's own tags replace these by key; the app shell (move links,
 * dashboard) keeps them.
 */
export const defaultHead = (origin: string, siteVerification?: string): HeadTags =>
  new Map([
    headTag.title(TITLE),
    headTag.meta(
      "name",
      "description",
      "Move your Squarespace store to Shopify with your design, products, reviews, blog and SEO redirects. See your new Shopify store before you pay.",
    ),
    headTag.meta("name", "robots", "index, follow"),
    headTag.meta("property", "og:type", "website"),
    headTag.meta("property", "og:site_name", "Hopover"),
    headTag.meta("property", "og:url", `${origin}/en`),
    headTag.meta("property", "og:title", SHARE_TITLE),
    headTag.meta(
      "property",
      "og:description",
      "See your Squarespace store rebuilt on Shopify before you pay. Design, products, reviews, blog and redirects.",
    ),
    headTag.meta("property", "og:image", `${origin}/brand/og-image.png`),
    headTag.meta("property", "og:image:width", "1200"),
    headTag.meta("property", "og:image:height", "630"),
    headTag.meta("property", "og:image:alt", SHARE_TITLE),
    headTag.meta("name", "twitter:card", "summary_large_image"),
    headTag.meta("name", "twitter:title", SHARE_TITLE),
    headTag.meta(
      "name",
      "twitter:description",
      "See your Squarespace store rebuilt on Shopify before you pay.",
    ),
    headTag.meta("name", "twitter:image", `${origin}/brand/og-image.png`),
    headTag.canonical(`${origin}/en`),
    ...(siteVerification
      ? [headTag.meta("name", "google-site-verification", siteVerification)]
      : []),
  ]);
