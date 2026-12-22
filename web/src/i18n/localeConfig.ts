import {
  createLocaleRouting,
  createSupportedLocalesConfig,
} from "@yasserzakywafaa/client-core/web/i18n";

/** Hopover locales: EN first, DE + FR for the Swiss market. AR dropped (DECISIONS.md). */
export const localeConfig = createSupportedLocalesConfig({
  supportedLocales: ["en", "de", "fr"] as const,
  defaultLocale: "en",
  localeOgMap: { en: "en_US", de: "de_CH", fr: "fr_CH" },
});

export const localeRouting = createLocaleRouting(localeConfig);
export const { localizedPath, getPrerenderPaths, parseLocalizedPathname } = localeRouting;
