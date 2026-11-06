/** Pure helpers for blog posts written by AI tools (no database, easy to test). */

/** "Moving from Squarespace — 2026!" → "moving-from-squarespace-2026" */
export const slugify = (text: string): string =>
  text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");

/**
 * The body is Markdown from an AI tool, so treat it as untrusted. Raw HTML that
 * could run code or pull in other pages is refused, with a reason the AI can fix.
 * The blog page must still sanitise when it renders.
 */
const UNSAFE: [RegExp, string][] = [
  [
    /<\s*(script|iframe|object|embed|form|style|link|meta|base)\b/i,
    "HTML tags like <script>, <iframe>, <form> or <style> aren't allowed; write plain Markdown",
  ],
  [/<[^>]*\son[a-z]+\s*=/i, "inline event handlers (onclick=…) aren't allowed"],
  [/(javascript|vbscript|data:text\/html)\s*:/i, "javascript:, vbscript: and data:text/html links aren't allowed"],
];

export const unsafeContentReason = (text: string): string | undefined => UNSAFE.find(([pattern]) => pattern.test(text))?.[1];

export const isHttpsUrl = (value: string): boolean => {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
};

/** A short plain-text summary from the Markdown body, when the AI didn't send one. */
export const excerptFrom = (markdown: string, max = 200): string => {
  const text = markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/^\s*\|?[\s:|-]+\|?\s*$/gm, " ")
    .replace(/^\s*([-*+]\s+)?\[[ xX]\]\s+/gm, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s+.*$/gm, " ")
    .replace(/^\s*([-*+]|\d+\.)\s+/gm, " ")
    .replace(/[*_`>#~|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 20)).trim()}…`;
};
