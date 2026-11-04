import { getAbsoluteUrl } from "./schemaHelpers";
import { localeConfig, localizedPath } from "src/i18n/localeConfig";
const DEFAULT_LOCALE = localeConfig.defaultLocale;
import { routes } from "src/application/routes";

/**
 * Create ContactPage schema
 * Note: ContactPage is not a Google Rich Result type, but it provides structured data for SEO
 */
export const createContactPageSchema = (
  locale: string = DEFAULT_LOCALE,
): object => {
  const contactUrl = getAbsoluteUrl(localizedPath(routes.contact, locale));

  return {
    "@context": "https://schema.org",
    "@type": "ContactPage",
    name: "Contact Us",
    description:
      "Get in touch with the Hopover team. We're here to help with any question about moving your Squarespace store to Shopify.",
    url: contactUrl,
    mainEntity: {
      "@type": "Organization",
      name: "Hopover",
      url: getAbsoluteUrl(""),
    },
  };
};
