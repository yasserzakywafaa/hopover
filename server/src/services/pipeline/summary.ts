import { DesignCapture } from "./designer/types";
import { MoveSummary } from "../../models/types";
import { Snapshot } from "./snapshot";
import { ThemeFiles } from "./designer/dawnTheme";
import { toHex } from "./designer/colors";
import { toShopifyFont } from "./designer/fonts";

/** Merchant-facing facts from the Reader's snapshot (no personal data). */
export const summarizeSnapshot = (snapshot: Snapshot): Partial<MoveSummary> => {
  const products = snapshot.products;
  return {
    site: { title: snapshot.site.title, logoUrl: snapshot.site.logoUrl, faviconUrl: snapshot.site.faviconUrl },
    found: {
      products: snapshot.stats.productsFound ?? products.length,
      variants: products.reduce((sum, p) => sum + Math.max(1, p.variants.length), 0),
      images: products.reduce((sum, p) => sum + p.images.length, 0) + snapshot.pages.reduce((sum, p) => sum + p.images.length, 0),
      pages: snapshot.pages.filter((p) => p.role !== "blog_post").length,
      collections: snapshot.collections.length,
      reviews: products.reduce((sum, p) => sum + p.reviews.length, 0),
      urls: snapshot.urls.length,
    },
    productSample: products.slice(0, 3).map((p) => ({
      title: p.title,
      imageUrl: p.images[0]?.url,
      price: p.variants[0]?.price,
      url: p.sourceUrl,
    })),
    // Internal-only flags stay out of the merchant's view.
    notes: snapshot.flags.filter((f) => f.code !== "json_blocked_by_robots"),
  };
};

/** Merchant-facing facts from the Designer's capture. */
export const summarizeDesign = (capture: DesignCapture, theme: ThemeFiles): Partial<MoveSummary> => {
  const home = capture.pages.find((p) => p.role === "home") ?? capture.pages[0];
  if (!home) return {};
  const c = home.colors;
  const colors = [
    ...new Set(
      [c.background, c.text, c.heading, c.link, c.buttonBackground, c.headerBackground, c.footerBackground]
        .filter(Boolean)
        .map((color) => toHex(color).toUpperCase()),
    ),
  ].slice(0, 6);
  const heading = toShopifyFont(home.fonts.heading.family, home.fonts.heading.weight, "heading");
  const body = toShopifyFont(home.fonts.body.family, home.fonts.body.weight, "body");
  // "adobe-garamond-pro" → "Adobe Garamond Pro"
  const family = (name: string) => name.replace(/[-_]+/g, " ").replace(/\b\w/g, (m) => m.toUpperCase());
  return {
    design: {
      colors,
      fonts: {
        heading: family(home.fonts.heading.family),
        body: family(home.fonts.body.family),
        headingShopify: heading.family,
        bodyShopify: body.family,
      },
      sections: theme.sectionKinds,
      // The status page knows these roles; extra content pages only feed page templates.
      screens: capture.pages.map((p) => p.role).filter((role) => ["home", "shop", "product", "about"].includes(role)),
      fontSwaps: theme.notes.filter((note) => note.startsWith("Font ")),
    },
  };
};
