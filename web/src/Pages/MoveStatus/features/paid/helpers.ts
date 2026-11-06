import { localizedPath } from "src/i18n/localeConfig";
import { routes } from "src/application/routes";
import { useTranslation } from "react-i18next";

const SHOP_NAME = /^[a-z0-9][a-z0-9-]{0,59}$/;

/**
 * Accepts `name`, `name.myshopify.com`, `https://name.myshopify.com/...` or an
 * admin URL (`admin.shopify.com/store/name/...`) and returns `name.myshopify.com`,
 * or undefined when it can't be a Shopify store name.
 */
export const normaliseShop = (input: string): string | undefined => {
  const raw = input
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "");
  if (!raw) return undefined;
  const admin = raw.match(/^admin\.shopify\.com\/store\/([^/?#]+)/);
  const host = raw.split(/[/?#]/)[0];
  const name = admin
    ? admin[1]
    : host.endsWith(".myshopify.com")
      ? host.slice(0, -".myshopify.com".length)
      : host.includes(".")
        ? undefined
        : host;
  return name && SHOP_NAME.test(name) ? `${name}.myshopify.com` : undefined;
};

/** Whole US dollars in the reader's language, e.g. "$49" / "49 $". */
export const useUsd = () => {
  const { i18n } = useTranslation();
  return (amount: number) =>
    new Intl.NumberFormat(i18n.resolvedLanguage ?? "en", {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 0,
    }).format(amount);
};

/** The move page isn't locale-prefixed: link to the contact page in the reader's language. */
export const useContactPath = () => {
  const { i18n } = useTranslation();
  return localizedPath(routes.contact, i18n.resolvedLanguage);
};

export const SHOPIFY_TRIAL_URL = "https://www.shopify.com/free-trial";
export const SHOPIFY_DOMAINS_HELP_URL =
  "https://help.shopify.com/en/manual/domains";
