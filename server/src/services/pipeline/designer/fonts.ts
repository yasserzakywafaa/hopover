import LIBRARY_JSON from "./shopifyFonts.json";

/**
 * Font mapping to Shopify's font library. Handles look like `montserrat_n4`
 * (family prefix + style n/i + weight/100) and Shopify rejects the whole
 * settings_data.json if one is invalid, so every handle comes from
 * `shopifyFonts.json`: the official list (display name → [prefix, normal
 * weights]) taken from
 * https://shopify.dev/docs/storefronts/themes/architecture/settings/fonts#available-fonts
 *
 * Adobe Fonts (common on Squarespace) cannot be copied, so they map to the
 * closest library family and the swap is reported.
 */
const LIBRARY = LIBRARY_JSON as unknown as Record<string, [string, number[]]>;

const key = (family: string) => family.toLowerCase().replace(/["']/g, "").replace(/[^a-z0-9]+/g, "");

/** Normalised family name → [prefix, weights]. */
const BY_KEY = new Map<string, [string, number[]]>(Object.entries(LIBRARY).map(([name, value]) => [key(name), value]));

/** Adobe / system / non-library fonts seen on Squarespace → closest library family (display name). */
const SWAPS: Record<string, string> = {
  proximanova: "Montserrat",
  brandongrotesque: "Josefin Sans",
  futurapt: "Jost",
  adobegaramondpro: "EB Garamond",
  freightbigpro: "Cormorant",
  freighttextpro: "Crimson Text",
  freightsanspro: "Work Sans",
  acuminpro: "Inter",
  museosans: "Nunito Sans",
  europa: "DM Sans",
  aktivgrotesk: "Inter",
  aktivgroteskextended: "Montserrat",
  neuehaasgroteskdisplay: "Inter",
  neuehaasgrotesktext: "Inter",
  neuehaasunica: "Inter",
  minionpro: "Crimson Text",
  baskervilledisplaypt: "Libre Baskerville",
  orpheuspro: "Cormorant",
  lemondelivreclassicbyol: "Lora",
  helveticaneue: "Helvetica",
  cormorantgaramond: "Cormorant",
  galanogrotesque: "Montserrat",
  rocgrotesk: "Inter",
  rocgrotesksans: "Inter",
  sourcesans3: "Source Sans Pro",
  georgia: "Libre Baskerville",
  timesnewroman: "Times New Roman",
  times: "Times New Roman",
  applesystem: "Helvetica",
  systemui: "Helvetica",
  sansserif: "Helvetica",
  serif: "Times New Roman",
  monospace: "Courier New",
  ptsans: "PT Sans",
  clarendonurwmedium: "Old Standard TT",
  pragmaticabook: "Roboto",
  pragmatica: "Roboto",
  ivymode: "Cormorant",
  ivyjournal: "Lora",
  ogg: "Playfair Display",
  canela: "Playfair Display",
  tiempos: "Lora",
  sofiapro: "Nunito Sans",
  gilroy: "Montserrat",
  circular: "DM Sans",
  avenir: "Avenir Next",
  quincycf: "Playfair Display",
  ltcbodoni175: "Bodoni Moda",
  bodoni: "Bodoni Moda",
  didot: "Bodoni Moda",
  caslon: "Libre Caslon Text",
  anticdidone: "Bodoni Moda",
  anziano: "Crimson Text",
  bodonimoda: "Bodoni Moda",
};

/** Families that are the same design under another name: not worth reporting as a swap. */
const EQUIVALENT = new Set(["helveticaneue", "applesystem", "systemui", "sansserif", "serif", "monospace", "cormorantgaramond", "sourcesans3", "timesnewroman", "times"]);

const SERIF_HINT = /(?<!sans-?)serif|garamond|baskerville|bodoni|times|georgia|caslon|playfair|lora|merriweather|cormorant|minion|freight-?(big|text)|didot|didone|tiempos|canela|orpheus|livre/i;
const MONO_HINT = /mono|courier|code/i;

export interface FontChoice {
  handle: string;
  /** Shopify display name of the chosen family. */
  family: string;
  sourceFamily: string;
  swapped: boolean;
}

const nearestWeight = (weights: number[], wanted: number) =>
  weights.reduce((best, w) => (Math.abs(w - wanted) < Math.abs(best - wanted) || (Math.abs(w - wanted) === Math.abs(best - wanted) && w > best) ? w : best), weights[0]);

const lookup = (name: string) => {
  const entry = BY_KEY.get(key(name));
  return entry ? { name: Object.keys(LIBRARY).find((n) => key(n) === key(name)) ?? name, entry } : undefined;
};

export const isLibraryFont = (family: string) => BY_KEY.has(key(family));

export const toShopifyFont = (family: string, weight: number, role: "heading" | "body"): FontChoice => {
  const k = key(family);
  let found = lookup(family);
  let swapped = false;
  if (!found) {
    swapped = !EQUIVALENT.has(k);
    const target =
      SWAPS[k] ??
      // "brandon-grotesque-web" → brandongrotesque; "proxima-nova-soft" → proximanova
      Object.entries(SWAPS).find(([swapKey]) => swapKey.length > 4 && k.startsWith(swapKey))?.[1] ??
      (MONO_HINT.test(family) ? "Space Mono" : SERIF_HINT.test(family) ? (role === "heading" ? "Playfair Display" : "Lora") : role === "heading" ? "Montserrat" : "Assistant");
    found = lookup(target) ?? lookup("Assistant")!;
  }
  const [prefix, weights] = found.entry;
  const wanted = Math.min(9, Math.max(1, Math.round((weight || 400) / 100)));
  return { handle: `${prefix}_n${nearestWeight(weights, wanted)}`, family: found.name, sourceFamily: family, swapped };
};

/** Every handle we may emit is in the official list. */
export const isValidFontHandle = (handle: string) => {
  const m = /^(.+)_n(\d)$/.exec(handle);
  return !!m && [...BY_KEY.values()].some(([prefix, weights]) => prefix === m[1] && weights.includes(Number(m[2])));
};
