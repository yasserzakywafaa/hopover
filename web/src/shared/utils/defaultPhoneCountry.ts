import type { CountryCode } from "libphonenumber-js";

export const LOCALE_COUNTRY_MAP: Record<string, CountryCode> = {
  en: "GB",
  de: "DE",
  fr: "FR",
};

export const PREFERRED_PHONE_COUNTRIES: CountryCode[] = ["PT", "GB", "DE", "FR", "AE"];

const isCountryCode = (value: string): value is CountryCode => /^[A-Z]{2}$/.test(value);

export const getCountryFromAppLocale = (appLocale: string): CountryCode => {
  const lang = (appLocale || "en").split("-")[0].toLowerCase();
  return LOCALE_COUNTRY_MAP[lang] ?? "GB";
};

/** Uses the region subtag when it is a real signal. Skips `en-US`, the generic browser default. */
export const detectCountryFromNavigator = (): CountryCode | null => {
  if (typeof navigator === "undefined") return null;
  const locales = navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const locale of locales) {
    const [language, region] = locale.split("-");
    const upper = region?.toUpperCase();
    if (!upper || !isCountryCode(upper)) continue;
    if (language?.toLowerCase() === "en" && upper === "US") continue;
    return upper;
  }
  return null;
};

export const detectCountryFromGeoIp = async (): Promise<CountryCode | null> => {
  if (typeof fetch === "undefined") return null;
  try {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 4000);
    const response = await fetch("https://ipapi.co/json/", { signal: controller.signal });
    window.clearTimeout(timeoutId);
    if (!response.ok) return null;
    const data = (await response.json()) as { country_code?: string };
    const code = data.country_code?.toUpperCase();
    if (code && isCountryCode(code)) return code;
  } catch {
    // Geo lookup is best-effort.
  }
  return null;
};

export const resolveDefaultPhoneCountry = async (appLocale: string): Promise<CountryCode> => {
  const geoCountry = await detectCountryFromGeoIp();
  if (geoCountry) return geoCountry;
  return detectCountryFromNavigator() ?? getCountryFromAppLocale(appLocale);
};

export const getDefaultPhoneCountrySync = (appLocale: string): CountryCode =>
  detectCountryFromNavigator() ?? getCountryFromAppLocale(appLocale);
