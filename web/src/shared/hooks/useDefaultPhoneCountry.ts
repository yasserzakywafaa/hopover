import type { CountryCode } from "libphonenumber-js";
import { useEffect, useRef, useState } from "react";

import { getDefaultPhoneCountrySync, resolveDefaultPhoneCountry } from "src/shared/utils/defaultPhoneCountry";

const STORAGE_KEY = "hopover.defaultPhoneCountry";
const RESOLVE_TIMEOUT_MS = 2000;

const isCountryCode = (value: string): value is CountryCode => /^[A-Z]{2}$/.test(value);

const readCachedCountry = (): CountryCode | null => {
  if (typeof sessionStorage === "undefined") return null;
  try {
    const value = sessionStorage.getItem(STORAGE_KEY)?.toUpperCase() ?? "";
    return isCountryCode(value) ? value : null;
  } catch {
    return null;
  }
};

const writeCachedCountry = (country: CountryCode): void => {
  if (typeof sessionStorage === "undefined") return;
  try {
    sessionStorage.setItem(STORAGE_KEY, country);
  } catch {
    // Storage can be unavailable in private mode.
  }
};

export type DefaultPhoneCountry = { country: CountryCode | null; ready: boolean };

/**
 * Shows a cached country immediately, then re-checks geolocation.
 * A live result replaces the cache unless the person has already typed a number.
 */
export const useDefaultPhoneCountry = (appLocale: string, phoneNumber: string): DefaultPhoneCountry => {
  const [state, setState] = useState<DefaultPhoneCountry>(() => {
    const cached = readCachedCountry();
    return cached ? { country: cached, ready: true } : { country: null, ready: false };
  });
  const phoneNumberRef = useRef(phoneNumber);
  phoneNumberRef.current = phoneNumber;

  useEffect(() => {
    let cancelled = false;
    let timeoutId = 0;
    const hadCountryOnStart = state.ready;

    const apply = (country: CountryCode) => {
      if (cancelled) return;
      writeCachedCountry(country);
      setState((prev) => {
        if (prev.ready && prev.country && prev.country !== country && phoneNumberRef.current.trim()) return prev;
        if (prev.ready && prev.country === country) return prev;
        return { country, ready: true };
      });
    };

    if (!hadCountryOnStart) {
      timeoutId = window.setTimeout(() => apply(getDefaultPhoneCountrySync(appLocale)), RESOLVE_TIMEOUT_MS);
    }

    resolveDefaultPhoneCountry(appLocale).then((resolved) => {
      window.clearTimeout(timeoutId);
      apply(resolved);
    });

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
    // Re-running when `ready` flips would cancel an in-flight geo result.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appLocale]);

  return state;
};
