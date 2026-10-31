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
      "Get in touch with Metriz team. We're here to help you with any questions about our AI-powered project creation platform.",
    url: contactUrl,
    mainEntity: {
      "@type": "Organization",
      name: "Metriz",
      url: getAbsoluteUrl(""),
    },
  };
};
