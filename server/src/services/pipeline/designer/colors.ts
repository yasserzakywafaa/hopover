/** rgb()/rgba() → #rrggbb (alpha blended on white), and simple contrast helpers. */
export const toHex = (color: string | undefined, fallback = "#ffffff"): string => {
  if (!color) return fallback;
  if (/^#[0-9a-f]{6}$/i.test(color)) return color.toLowerCase();
  const m = color.match(/rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)(?:[,\s/]+([\d.]+))?/i);
  if (!m) return fallback;
  const a = m[4] === undefined ? 1 : Number(m[4]);
  const blend = (v: number) => Math.round(v * a + 255 * (1 - a));
  return `#${[m[1], m[2], m[3]].map((v) => blend(Number(v)).toString(16).padStart(2, "0")).join("")}`;
};

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

export const contrast = (a: string, b: string) => {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
};

export const isDark = (hex: string) => luminance(hex) < 0.35;

/** Readable text for a background: the given colour if it contrasts, else black/white. */
export const readableOn = (background: string, preferred?: string) =>
  preferred && contrast(background, preferred) >= 3 ? preferred : isDark(background) ? "#ffffff" : "#121212";

export const sameColor = (a: string, b: string) => {
  const d = [1, 3, 5].reduce((sum, i) => sum + Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)), 0);
  return d < 24;
};
