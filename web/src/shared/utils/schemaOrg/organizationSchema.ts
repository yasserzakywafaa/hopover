import APP_CONSTANTS from "src/application/shared/app_constants";
import { getAbsoluteUrl, getImageUrl } from "./schemaHelpers";
import { localeConfig, localizedPath } from "src/i18n/localeConfig";

import { routes } from "src/application/routes";

const DEFAULT_LOCALE = localeConfig.defaultLocale;

/** Organization schema: Hopover, a product of Swissli. No ratings until we have real reviews. */
export const createOrganizationSchemaForSite = (
  locale: string = DEFAULT_LOCALE,
): object => ({
  "@context": "https://schema.org",
  "@type": "Organization",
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
  },
});

/** Service schema with the two fixed-price offers. */
export const createMigrationServiceSchema = (
  locale: string = DEFAULT_LOCALE,
): object => ({
  "@context": "https://schema.org",
  "@type": "Service",
  name: "Squarespace to Shopify migration with design",
  serviceType: "E-commerce store migration",
  provider: { "@type": "Organization", name: "Hopover" },
  areaServed: "Worldwide",
  url: getAbsoluteUrl(localizedPath(routes.features, locale)),
  offers: [
    {
      "@type": "Offer",
      name: "Switch: up to 100 products, built from your live site",
      price: "49",
      priceCurrency: "USD",
      url: getAbsoluteUrl(localizedPath(routes.pricing, locale)),
    },
    {
      "@type": "Offer",
      name: "Standard: up to 1,000 products, checked by a person",
      price: "649",
      priceCurrency: "USD",
      url: getAbsoluteUrl(localizedPath(routes.pricing, locale)),
    },
  ],
});
