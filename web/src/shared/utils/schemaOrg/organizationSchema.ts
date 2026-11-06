import APP_CONSTANTS from "src/application/shared/app_constants";
import { getAbsoluteUrl, getImageUrl } from "./schemaHelpers";
import { localeConfig, localizedPath } from "src/i18n/localeConfig";

import { routes } from "src/application/routes";

const DEFAULT_LOCALE = localeConfig.defaultLocale;

/** Stable ids so every page's JSON-LD points at the same Organization. */
export const ORGANIZATION_ID = `${getAbsoluteUrl("")}#organization`;

/** Organization schema: Hopover, a product of Swissli. No ratings until we have real reviews. */
export const createOrganizationSchemaForSite = (
  locale: string = DEFAULT_LOCALE,
): object => ({
  "@context": "https://schema.org",
  "@type": "Organization",
  "@id": ORGANIZATION_ID,
  name: "Hopover",
  url: getAbsoluteUrl(""),
  logo: getImageUrl("/icons/icon_512x512.png"),
  description:
    "Hopover moves Squarespace stores to Shopify, design included, and shows the new store before you pay.",
  parentOrganization: {
    "@type": "Organization",
    name: "Swissli (Swiss Lab of Intelligence)",
    url: APP_CONSTANTS.SWISSLI_URL,
  },
  contactPoint: {
    "@type": "ContactPoint",
    contactType: "Customer Service",
    url: getAbsoluteUrl(localizedPath(routes.contact, locale)),
    availableLanguage: ["English", "German", "French"],
  },
});

interface ServiceOptions {
  /** Defaults to the general service; niche pages pass their own. */
  name?: string;
  description?: string;
  /** e.g. "Squarespace store owners selling jewelry". */
  audience?: string;
  /** Path of the page the service is described on. */
  path?: string;
}

/** Service schema with the free preview and the three fixed-price offers (launch prices, same automated move). */
export const createMigrationServiceSchema = (
  locale: string = DEFAULT_LOCALE,
  options: ServiceOptions = {},
): object => {
  const pricingUrl = getAbsoluteUrl(localizedPath(routes.pricing, locale));
  const offer = (name: string, price: string, description: string) => ({
    "@type": "Offer",
    name,
    description,
    price,
    priceCurrency: "USD",
    availability: "https://schema.org/InStock",
    url: pricingUrl,
  });
  return {
    "@context": "https://schema.org",
    "@type": "Service",
    name: options.name ?? "Squarespace to Shopify migration with design",
    description:
      options.description ??
      "Moves a Squarespace store to Shopify with its design, products, variants, images with alt text, reviews, pages, blog posts and 301 redirects. A free preview store is built first; you pay only if you like it.",
    serviceType: "E-commerce store migration (Squarespace to Shopify)",
    provider: { "@id": ORGANIZATION_ID },
    brand: { "@type": "Brand", name: "Hopover" },
    areaServed: "Worldwide",
    availableLanguage: ["en", "de", "fr"],
    url: getAbsoluteUrl(options.path ?? localizedPath(routes.features, locale)),
    ...(options.audience && { audience: { "@type": "BusinessAudience", audienceType: options.audience } }),
    offers: [
      offer("Free preview", "0", "A private Shopify preview store in your design with up to 8 products, 8 pages and 3 blog posts, ready in about 5 minutes."),
      offer("Starter", "49", "Up to 1,000 products, built from your live site, fully automated. Most stores within 24 hours."),
      offer("Growth", "99", "1,001 to 5,000 products, the same automated move, within 48 hours."),
      offer("Scale", "499", "5,001 to 20,000 products, the same automated move, within 72 hours."),
    ],
  };
};

/** The four steps as a HowTo (answer engines quote these directly). */
export const createHowToSchema = (
  name: string,
  steps: { title: string; body: string }[],
  path: string,
): object => ({
  "@context": "https://schema.org",
  "@type": "HowTo",
  name,
  totalTime: "P2D",
  estimatedCost: { "@type": "MonetaryAmount", currency: "USD", value: "49" },
  url: getAbsoluteUrl(path),
  step: steps.map((step, index) => ({
    "@type": "HowToStep",
    position: index + 1,
    name: step.title,
    text: step.body,
  })),
});
