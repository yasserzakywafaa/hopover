import { Fidelity, FidelityCheck, FidelityVisual } from "../../../models/types";

/**
 * Fidelity score: how closely the Shopify preview matches the Squarespace
 * site. Pure functions only (pixels in, numbers out), so it is deterministic
 * and unit-tested. It is a signal for us and the merchant, not a gate.
 *
 *   score = 60% × average visual score + 40% × share of checks passed
 *
 * Visual score of one page at one width (0–100), from both screenshots
 * downscaled to SAMPLE_WIDTH px over the same region (top VIEWPORTS
 * viewport heights, or less if either page is shorter):
 *   region score = 40% palette + 60% layout
 *     palette = histogram intersection of colours quantised to 4 levels per
 *               channel (64 bins): 1 = same colours in the same amounts
 *     layout  = ½ block SSIM on grayscale (8×8 blocks) + ½ cosine similarity
 *               of Sobel edge maps: 1 = same structure
 *   page score = ½ first viewport (above the fold) + ½ whole region, so the
 *               fold counts about twice as much as anything below it.
 */
export const SAMPLE_WIDTH = 64;
export const VIEWPORTS = 3;
export const VISUAL_WEIGHT = 0.6;
export const CHECKS_WEIGHT = 0.4;
/** Below this the preview still ships, with a note for a person to look. */
export const LOW_SCORE = 70;

const clamp01 = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);

/* ---------- pixels ---------- */

/** RGBA pixels (row-major), as a canvas returns them. */
export interface Pixels {
  width: number;
  height: number;
  rgba: ArrayLike<number>;
}

const LEVELS = 4;

/** Normalised colour histogram (LEVELS³ bins) of the first `rows` rows. */
export const paletteHistogram = (px: Pixels, rows = px.height): number[] => {
  const bins = new Array<number>(LEVELS ** 3).fill(0);
  const n = Math.min(rows, px.height) * px.width;
  const q = (v: number) => Math.min(LEVELS - 1, Math.floor((v * LEVELS) / 256));
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    bins[q(px.rgba[o]) * LEVELS * LEVELS + q(px.rgba[o + 1]) * LEVELS + q(px.rgba[o + 2])] += 1;
  }
  return n ? bins.map((b) => b / n) : bins;
};

/** Histogram intersection: 1 = identical colour distribution, 0 = nothing in common. */
export const histogramIntersection = (a: number[], b: number[]) => clamp01(a.reduce((sum, v, i) => sum + Math.min(v, b[i] ?? 0), 0));

/** Rec. 601 luma, one value per pixel. */
export const toGray = (px: Pixels, rows = px.height): number[] => {
  const n = Math.min(rows, px.height) * px.width;
  const out = new Array<number>(n);
  for (let i = 0; i < n; i++) out[i] = 0.299 * px.rgba[i * 4] + 0.587 * px.rgba[i * 4 + 1] + 0.114 * px.rgba[i * 4 + 2];
  return out;
};

/** Mean SSIM over non-overlapping blocks (standard constants for 8-bit images). */
export const blockSsim = (a: number[], b: number[], width: number, height: number, block = 8) => {
  const c1 = (0.01 * 255) ** 2;
  const c2 = (0.03 * 255) ** 2;
  let total = 0;
  let count = 0;
  for (let by = 0; by < height; by += block) {
    for (let bx = 0; bx < width; bx += block) {
      let sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0, n = 0;
      for (let y = by; y < Math.min(by + block, height); y++) {
        for (let x = bx; x < Math.min(bx + block, width); x++) {
          const va = a[y * width + x];
          const vb = b[y * width + x];
          sa += va; sb += vb; saa += va * va; sbb += vb * vb; sab += va * vb; n++;
        }
      }
      const ma = sa / n, mb = sb / n;
      const va = saa / n - ma * ma, vb = sbb / n - mb * mb, cov = sab / n - ma * mb;
      total += ((2 * ma * mb + c1) * (2 * cov + c2)) / ((ma * ma + mb * mb + c1) * (va + vb + c2));
      count++;
    }
  }
  return count ? clamp01(total / count) : 0;
};

/** Sobel gradient magnitude per pixel (borders are 0). */
export const sobel = (g: number[], width: number, height: number): number[] => {
  const out = new Array<number>(width * height).fill(0);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const p = (dx: number, dy: number) => g[(y + dy) * width + x + dx];
      const gx = p(1, -1) + 2 * p(1, 0) + p(1, 1) - p(-1, -1) - 2 * p(-1, 0) - p(-1, 1);
      const gy = p(-1, 1) + 2 * p(0, 1) + p(1, 1) - p(-1, -1) - 2 * p(0, -1) - p(1, -1);
      out[y * width + x] = Math.hypot(gx, gy);
    }
  }
  return out;
};

/** Cosine similarity of the two edge maps; two flat images count as identical. */
export const edgeSimilarity = (a: number[], b: number[], width: number, height: number) => {
  const ea = sobel(a, width, height);
  const eb = sobel(b, width, height);
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < ea.length; i++) {
    dot += ea[i] * eb[i]; na += ea[i] ** 2; nb += eb[i] ** 2;
  }
  const flat = 1e-6 * ea.length;
  if (na < flat && nb < flat) return 1;
  if (na < flat || nb < flat) return 0;
  return clamp01(dot / Math.sqrt(na * nb));
};

/** 0–1 similarity of the first `rows` rows of two same-size samples. */
export const regionSimilarity = (a: Pixels, b: Pixels, rows: number) => {
  const h = Math.min(rows, a.height, b.height);
  if (h < 3 || a.width !== b.width) return 0;
  const palette = histogramIntersection(paletteHistogram(a, h), paletteHistogram(b, h));
  const ga = toGray(a, h);
  const gb = toGray(b, h);
  const layout = 0.5 * blockSsim(ga, gb, a.width, h) + 0.5 * edgeSimilarity(ga, gb, a.width, h);
  return 0.4 * palette + 0.6 * layout;
};

/** Visual score 0–100 for one page: the fold (first `foldRows` rows) weighs in twice. */
export const pageVisualScore = (before: Pixels, after: Pixels, foldRows: number) => {
  const rows = Math.min(before.height, after.height);
  const fold = regionSimilarity(before, after, Math.min(foldRows, rows));
  const whole = regionSimilarity(before, after, rows);
  return Math.round(100 * (0.5 * fold + 0.5 * whole));
};

/* ---------- colours ---------- */

export const parseRgb = (color: string | undefined): [number, number, number] | undefined => {
  if (!color) return undefined;
  const hex = color.match(/^#([0-9a-f]{6})$/i);
  if (hex) return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16)) as [number, number, number];
  const m = color.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?/i);
  if (!m) return undefined;
  const a = m[4] === undefined ? 1 : Number(m[4]);
  if (a === 0) return undefined; // transparent: no colour of its own
  const blend = (v: number) => v * a + 255 * (1 - a);
  return [blend(Number(m[1])), blend(Number(m[2])), blend(Number(m[3]))];
};

const toLab = ([r, g, b]: [number, number, number]) => {
  const lin = (c: number) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  const x = f((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047);
  const y = f(0.2126 * R + 0.7152 * G + 0.0722 * B);
  const z = f((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
};

/** CIE76 ΔE between two CSS colours (Infinity if either can't be read). ~2.3 = just noticeable. */
export const deltaE = (a: string | undefined, b: string | undefined) => {
  const ra = parseRgb(a);
  const rb = parseRgb(b);
  if (!ra || !rb) return Infinity;
  const [la, lb] = [toLab(ra), toLab(rb)];
  return Math.hypot(la[0] - lb[0], la[1] - lb[1], la[2] - lb[2]);
};

export const COLOR_TOLERANCE = 6;

/* ---------- text ---------- */

/** Lowercase letters and digits only: "EB Garamond", "eb_garamond" → "ebgaramond". */
export const squash = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]/g, "");

/** First family of a CSS font-family list, squashed. */
export const firstFamily = (stack: string | undefined) => squash((stack ?? "").split(",")[0] ?? "");

/** Family of a Shopify font handle ("eb_garamond_n6" → "ebgaramond"). */
export const handleFamily = (handle: string) => squash(handle.replace(/_[a-z]\d$/, ""));

/** Human name of a Shopify font handle ("eb_garamond_n6" → "Eb Garamond"). */
export const handleName = (handle: string) =>
  handle.replace(/_[a-z]\d$/, "").replace(/_/g, " ").replace(/\b\w/g, (m) => m.toUpperCase());

/** Labels as compared: case, spacing and punctuation ignored. */
export const labelSet = (labels: string[]) => new Set(labels.map(squash).filter(Boolean));

/**
 * Dawn's default texts (from Dawn's locales/en.default.schema.json and
 * en.default.json). Short ones only count when they are a whole line on the
 * page (a real store may say "Heading" inside a sentence); long ones count
 * anywhere. Generic UI words Dawn also uses for real ("Share", "You may also
 * like", "Subscribe to our emails") are left out on purpose.
 */
export const DAWN_PLACEHOLDER_LINES = [
  "Button label",
  "Image banner",
  "Image with text",
  "Multicolumn",
  "Column",
  "Heading",
  "Caption",
  "Row",
  "Image slide",
  "Text block",
  "Collapsible row",
  "Collapsible content",
  "Multimedia collage",
  "Add a tagline",
  "Pop-up link text",
  "Talk about your brand",
  "Welcome to our store",
  "Slideshow about our brand",
  "Tell your brand's story through images",
  "Describe the video",
  "Example product title",
  "Your collection's name",
  "Collection title",
  "Your content",
];

export const DAWN_PLACEHOLDER_PHRASES = [
  "Share information about your brand with your customers",
  "Pair text with an image to focus on your chosen product",
  "Give customers details about the banner image",
  "Share contact information, store details, and brand content",
  "Describe a product, make announcements, or welcome customers",
  "Be the first to know about new collections and exclusive offers",
];

const norm = (s: string) => s.replace(/[‘’]/g, "'").replace(/\s+/g, " ").trim().toLowerCase();

/** Dawn placeholder texts found in page text (innerText, one block per line). Unique, in list order. */
export const findPlaceholders = (text: string): string[] => {
  const lines = new Set(text.split(/\n+/).map(norm).filter(Boolean));
  const flat = norm(text);
  return [
    ...DAWN_PLACEHOLDER_LINES.filter((p) => lines.has(norm(p))),
    ...DAWN_PLACEHOLDER_PHRASES.filter((p) => flat.includes(norm(p))),
  ];
};

/* ---------- combining ---------- */

/** Overall 0–100. Either half alone if the other is missing; 0 if both are. */
export const combineScore = (visual: Pick<FidelityVisual, "score">[], checks: Pick<FidelityCheck, "ok">[]): number => {
  const v = visual.length ? visual.reduce((sum, item) => sum + item.score, 0) / visual.length : undefined;
  const c = checks.length ? (100 * checks.filter((item) => item.ok).length) / checks.length : undefined;
  if (v === undefined && c === undefined) return 0;
  if (v === undefined) return Math.round(c!);
  if (c === undefined) return Math.round(v);
  return Math.round(VISUAL_WEIGHT * v + CHECKS_WEIGHT * c);
};

export const buildFidelity = (visual: FidelityVisual[], checks: FidelityCheck[]): Fidelity => ({
  score: combineScore(visual, checks),
  visual,
  checks,
});
