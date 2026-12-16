import { createGa4Tracker, isPrerendering } from "@yasserzakywafaa/client-core/web";
import type { LoadGa4Options } from "@yasserzakywafaa/client-core/web/analytics";
import APP_CONSTANTS from "src/application/shared/app_constants";
import { NICHE_BASE } from "src/Pages/Niche/niches";

export interface Ga4PageViewParams {
  page_path: string;
  page_title: string;
  page_location: string;
  page_type?: PageType;
  niche?: string;
  content_group?: string;
}

/**
 * The funnel, in order (mark the starred ones as key events in GA4):
 *   page_view → preview_form_start → build_preview_click → preview_start*
 *   → preview_store_open → preview_ready → preview_open*
 *   → begin_checkout* → purchase* → full_move_start
 * Plus engagement: cta_click, pricing_plan_click, faq_open, nav_click,
 * niche_link_click, scroll_depth, contact_submit*, preview_rebuild.
 * Launch offer: free_offer_view, promo_banner_click, promo_banner_dismiss, free_move_claim*, free_move_complete.
 * Every event carries page_type, so preview_start from /free-migration is page_type "free_migration".
 */
export type AnalyticsEventName =
  | "nav_click"
  | "cta_click"
  | "pricing_plan_click"
  | "niche_link_click"
  | "faq_open"
  | "scroll_depth"
  | "preview_form_start"
  | "build_preview_click"
  | "preview_form_error"
  | "preview_start"
  | "preview_store_open"
  | "preview_ready"
  | "preview_open"
  | "preview_rebuild"
  | "begin_checkout"
  | "purchase"
  | "full_move_start"
  | "contact_submit"
  | "free_offer_view"
  | "promo_banner_click"
  | "promo_banner_dismiss"
  | "free_move_claim"
  | "free_move_complete";

export type AnalyticsEventParams = Record<string, string | number | boolean | undefined>;

export type PageType = "home" | "niche" | "pricing" | "contact" | "legal" | "move_status" | "free_migration" | "blog" | "other";

/** GA4 measurement IDs look like G-ABC123XYZ; placeholders (G-REPLACE_ME, empty) don't. */
export const isMeasurementId = (value?: string): value is string => /^G-[A-Z0-9]{6,}$/.test(value ?? "");

const ga4Tracker = createGa4Tracker({ isEnabled: () => isGa4Enabled() });

export const isGa4Enabled = (): boolean =>
  APP_CONSTANTS.IS_PROD && isMeasurementId(APP_CONSTANTS.GOOGLE_ANALYTICS_ID) && !isPrerendering();

/** The production host, with and without www (GA never loads on previews or localhost). */
const productionHosts = (): string[] => {
  try {
    const host = new URL(APP_CONSTANTS.APP_URL).hostname.replace(/^www\./, "");
    return [`www.${host}`, host];
  } catch {
    return [];
  }
};

const cspNonce = (): string | undefined =>
  typeof document === "undefined"
    ? undefined
    : document.querySelector('meta[name="csp-nonce"]')?.getAttribute("content") ?? undefined;

/**
 * Options for <Analytics> (client-core): real visitors only (no bots, headless or
 * automated browsers, previews or team devices opted out with ?internal=1).
 * Page views are sent by Ga4PageView (send_page_view: false) so /m/ tokens are redacted.
 */
export const getGa4Options = (): LoadGa4Options => ({
  measurementId: APP_CONSTANTS.GOOGLE_ANALYTICS_ID ?? "",
  enabled: isGa4Enabled(),
  allowedHosts: productionHosts(),
  config: { send_page_view: false },
  nonce: cspNonce(),
});

/** Where an event happened, from the URL: "/de/squarespace-to-shopify/jewelry" → niche page, jewelry. */
export const describePath = (pathname: string): { page_type: PageType; niche?: string; locale?: string } => {
  const parts = pathname.split("/").filter(Boolean);
  if (parts[0] === "m") return { page_type: "move_status" };
  const [locale, first, second] = parts;
  if (!first) return { page_type: "home", locale };
  if (first === NICHE_BASE && second) return { page_type: "niche", niche: second, locale };
  if (first === "pricing") return { page_type: "pricing", locale };
  if (first === "contact") return { page_type: "contact", locale };
  if (first === "free-migration") return { page_type: "free_migration", locale };
  if (first === "blog") return { page_type: "blog", locale };
  if (first === "privacy-policy" || first === "terms-and-conditions") return { page_type: "legal", locale };
  return { page_type: "other", locale };
};

/** A move link is a private key: GA only ever sees /m/:token, never the token or its query flags. */
export const redactPath = (pathWithSearch: string): string =>
  pathWithSearch.startsWith("/m/") ? "/m/:token" : pathWithSearch;

export const redactLocation = (href: string): string => {
  try {
    const url = new URL(href);
    return url.pathname.startsWith("/m/") ? `${url.origin}/m/:token` : href;
  } catch {
    return href;
  }
};

export const trackGa4PageView = (params: Ga4PageViewParams) => ga4Tracker.trackGa4PageView({ ...params });

/**
 * GA4 reads event parameters named source, medium or campaign as the session's
 * traffic source, so an event like { source: "contact_form" } showed up in GA as a
 * referrer. Send them under event_* names instead.
 */
const RESERVED_PARAMS: Record<string, string> = {
  source: "event_source",
  medium: "event_medium",
  campaign: "event_campaign",
};

const withoutReservedParams = (params: AnalyticsEventParams): AnalyticsEventParams =>
  Object.fromEntries(
    Object.entries(params).map(([key, value]) => [RESERVED_PARAMS[key] ?? key, value]),
  );

export const trackGa4Event = (
  eventName: string,
  params: AnalyticsEventParams = {},
): void => ga4Tracker.trackGa4Event(eventName, withoutReservedParams(params));

export const trackEvent = (event: AnalyticsEventName, params: AnalyticsEventParams = {}): void => {
  const where = typeof window === "undefined" ? { page_type: "other" as PageType } : describePath(window.location.pathname);
  trackGa4Event(event, { ...where, ...params });
};

/** Fires an event at most once per browser session and key (e.g. "preview_ready" for one move). */
export const trackOnce = (onceKey: string, event: AnalyticsEventName, params: AnalyticsEventParams = {}): void => {
  const storageKey = `ga4_once:${onceKey}`;
  try {
    if (sessionStorage.getItem(storageKey)) return;
    sessionStorage.setItem(storageKey, "1");
  } catch {
    // Storage blocked: send anyway; a rare duplicate beats a missing step.
  }
  trackEvent(event, params);
};

/** A short, non-reversible id for a move (GA must not see the token). */
export const moveRef = (token: string): string => {
  let hash = 5381;
  for (let i = 0; i < token.length; i++) hash = ((hash << 5) + hash + token.charCodeAt(i)) >>> 0;
  return hash.toString(36);
};
