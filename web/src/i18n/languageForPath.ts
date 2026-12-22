import { parseLocalizedPathname } from "./localeConfig";

/** Pages without a locale segment ("/") are rendered in English. */
const FLAT_PAGE_LANGUAGE = "en";

/**
 * The language a prerendered page is rendered in, from its path. The server
 * and the browser both set it before rendering, so the hydrated text matches
 * the HTML (LocaleLayout only syncs it in an effect).
 */
export const languageForPath = (pathname: string): string =>
  parseLocalizedPathname(pathname).locale ?? FLAT_PAGE_LANGUAGE;

/** <html lang/dir> for a prerendered page (Hopover's locales are all ltr). */
export const documentLanguageForPath = (
  pathname: string,
): { lang: string; dir: "ltr" | "rtl" } => ({
  lang: languageForPath(pathname),
  dir: "ltr",
});
