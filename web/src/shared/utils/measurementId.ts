/**
 * A GA4 Measurement ID as G-XXXXXXXXXX, or undefined for an empty value or a
 * placeholder (G-REPLACE_ME). Accepts the ID pasted without its "G-" prefix
 * (W5VQDF4TEM), in any case, with stray spaces. Shared by vite.config.ts
 * (the build-time tag) and the app (events), so both agree on the ID.
 */
export const normalizeMeasurementId = (value?: string): string | undefined => {
  const raw = (value ?? "").trim().toUpperCase();
  const id = /^G-/.test(raw) ? raw : raw ? `G-${raw}` : "";
  return /^G-[A-Z0-9]{6,}$/.test(id) && !/REPLACE|XXXX/.test(id) ? id : undefined;
};
