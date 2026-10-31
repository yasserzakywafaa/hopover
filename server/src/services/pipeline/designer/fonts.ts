/**
 * Font mapping to Shopify's font library (font_picker handles look like
 * `montserrat_n4`: family + style n/i + weight/100). Adobe Fonts (common on
 * Squarespace) cannot be copied, so they map to the closest library font and
 * the swap is reported. The list is curated; the Mover validates each handle
 * against the store on upload and falls back to Dawn's default if needed.
 */
const LIBRARY = new Set([
  "assistant", "lato", "montserrat", "open_sans", "roboto", "poppins", "work_sans", "karla", "rubik",
  "nunito_sans", "dm_sans", "inter", "figtree", "raleway", "josefin_sans", "oswald", "archivo", "chivo",
  "libre_franklin", "source_sans_pro", "roboto_condensed", "roboto_mono", "nunito", "quicksand", "mulish", "fira_sans", "space_grotesk", "barlow", "manrope", "jost",
  "playfair_display", "lora", "merriweather", "libre_baskerville", "cormorant", "crimson_text",
  "eb_garamond", "pt_serif", "bodoni_moda", "dm_serif_display", "abril_fatface", "cardo", "old_standard_tt",
  "space_mono", "ibm_plex_mono", "helvetica", "arial", "georgia", "garamond", "futura", "avenir_next",
]);

/** Adobe / system fonts seen on Squarespace → closest library family. */
const SWAPS: Record<string, string> = {
  "proxima-nova": "montserrat",
  "proxima nova": "montserrat",
  "brandon-grotesque": "josefin_sans",
  "futura-pt": "jost",
  "futura pt": "jost",
  "adobe-garamond-pro": "eb_garamond",
  "adobe garamond pro": "eb_garamond",
  "freight-big-pro": "cormorant",
  "freight-text-pro": "crimson_text",
  "freight-sans-pro": "work_sans",
  "acumin-pro": "inter",
  "museo-sans": "nunito_sans",
  "europa": "dm_sans",
  "aktiv-grotesk": "inter",
  "neue-haas-grotesk-display": "inter",
  "neue-haas-unica": "inter",
  "minion-pro": "crimson_text",
  "baskerville-display-pt": "libre_baskerville",
  "orpheuspro": "cormorant",
  "le-monde-livre-classic-byol": "lora",
  "helvetica neue": "helvetica",
  "cormorant garamond": "cormorant",
  "galano grotesque": "montserrat",
  "aktiv-grotesk-extended": "montserrat",
  "roc-grotesk": "inter",
  "-apple-system": "helvetica",
  "system-ui": "helvetica",
  "sans-serif": "helvetica",
  "serif": "georgia",
};

const SERIF_HINT = /(?<!sans-)serif|garamond|baskerville|bodoni|times|georgia|caslon|playfair|lora|merriweather|cormorant|minion|freight-(big|text)|didot|tiempos|canela|orpheus|livre/i;
const MONO_HINT = /mono|courier|code/i;

const slug = (family: string) =>
  family.toLowerCase().replace(/["']/g, "").trim().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");

export interface FontChoice {
  handle: string;
  sourceFamily: string;
  swapped: boolean;
}

export const toShopifyFont = (family: string, weight: number, role: "heading" | "body"): FontChoice => {
  const key = family.toLowerCase().trim();
  let target = slug(family);
  let swapped = false;

  if (!LIBRARY.has(target)) {
    // System fonts and near-identical families are equivalents, not swaps worth reporting.
    swapped = !/^(helvetica neue|-apple-system|system-ui|sans-serif|serif|cormorant garamond)$/.test(key);
    target =
      SWAPS[key] ??
      SWAPS[key.replace(/\s+/g, "-")] ??
      (MONO_HINT.test(key) ? "space_mono" : SERIF_HINT.test(key) ? (role === "heading" ? "playfair_display" : "lora") : role === "heading" ? "montserrat" : "assistant");
  }
  const w = Math.min(9, Math.max(1, Math.round((weight || 400) / 100)));
  // Library fonts reliably ship 4 and 7; keep light/heavy headings close.
  const libraryWeight = role === "body" ? 4 : w >= 6 ? 7 : w <= 3 ? 3 : 4;
  return { handle: `${target}_n${libraryWeight}`, sourceFamily: family, swapped };
};
