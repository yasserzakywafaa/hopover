import type { BuildBlogPost } from "@yasserzakywafaa/client-core/web/framework";
import { blogPostPath } from "@yasserzakywafaa/client-core/web/framework";

import pageJson from "src/i18n/locales/en/page.json";
import { NICHES, nicheSegment } from "src/Pages/Niche/niches";
import { localizedPath } from "src/i18n/localeConfig";

/** The parts of the English copy the brief reads. */
type PageCopy = {
  features: {
    hero: { title: string; subtitle: string };
    steps: { items: { title: string; body: string }[] };
    moves: {
      legend: Record<string, string>;
      rows: { item: string; switch: string; standard: string }[];
      notMoved: string;
    };
    compare: { rows: Record<string, string>[] };
    faq: { items: { q: string; a: string }[] };
  };
  pricing: { plans: { name: string; price: string; limit: string; time: string; summary: string }[] };
  niches: Record<string, { link: string; seoDescription: string }>;
};

const page = pageJson as unknown as PageCopy;

/**
 * /llms.txt: a plain-text brief of Hopover for answer engines (ChatGPT,
 * Perplexity, Claude, Gemini), built from the English copy so it never
 * drifts from the site, plus the published posts.
 */
export const buildLlmsTxt = (origin: string, posts: BuildBlogPost[]): string => {
  const f = page.features;
  const { legend } = f.moves;
  const { niches } = page;
  const url = (segment: string, locale: string) => `${origin}${localizedPath(segment, locale)}`;
  const strip = (text: string) => text.replace(/<\/?accent>/g, "");

  const lines: string[] = [
    "# Hopover",
    "",
    `> ${strip(f.hero.title)} ${f.hero.subtitle}`,
    "",
    "Hopover (a product of Swissli, Swiss Lab of Intelligence) moves Squarespace stores to Shopify, including the design: colours, fonts, logo, header, footer and page layouts, plus products, variants, images with alt text, reviews, collections, pages, blog posts and 301 redirects. A free, private preview store is built from the public site in about 5 minutes (up to 8 products, 8 pages and 3 blog posts); the merchant pays only for the full move. No Squarespace login or API key is needed.",
    "",
    "## How it works",
    ...f.steps.items.map((step, i) => `${i + 1}. ${step.title}: ${step.body}`),
    "",
    "## Pricing (fixed, USD)",
    "- Free preview: $0, private Shopify preview store, about 5 minutes.",
    ...page.pricing.plans.map(
      (plan) =>
        `- ${plan.name}: ${plan.price}, ${plan.limit.toLowerCase()}, ${plan.time.toLowerCase()}. ${plan.summary}`,
    ),
    "",
    "## What moves",
    ...f.moves.rows.map(
      (row) =>
        `- ${row.item}: Switch ${legend[row.switch]?.toLowerCase() ?? row.switch}; Standard ${legend[row.standard]?.toLowerCase() ?? row.standard}.`,
    ),
    `- ${f.moves.notMoved}`,
    "",
    "## Compared with other options",
    ...f.compare.rows.map(
      (row) =>
        `- ${row.option}: ${row.price}, ${row.time}, moves the design: ${row.design}, preview before paying: ${row.preview}.`,
    ),
    "",
    "## FAQ",
    ...f.faq.items.flatMap((item) => [`### ${item.q}`, item.a, ""]),
    "## Squarespace to Shopify for specific kinds of stores",
    ...NICHES.map(
      (niche) =>
        `- [${niches[niche].link}](${url(nicheSegment(niche), "en")}): ${niches[niche].seoDescription}`,
    ),
    "",
    "## Pages",
    `- [Home: start a free preview](${url("", "en")})`,
    `- [Pricing](${url("pricing", "en")})`,
    `- [Contact](${url("contact", "en")})`,
    `- [Blog](${url("blog", "en")})`,
    `- Also in German (${url("", "de")}) and French (${url("", "fr")}).`,
    "",
    ...(posts.length
      ? [
          "## Blog posts",
          ...posts.map(
            (post) =>
              `- [${post.title}](${origin}${blogPostPath(post)}) (${post.language}): ${post.excerpt}`,
          ),
          "",
        ]
      : []),
  ];
  return lines.join("\n");
};
