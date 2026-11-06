import { ObjectId } from "mongodb";

/**
 * Languages posts can be written in: BLOG_LANGUAGES="en,de,fr" (default en,de,fr,ar).
 * Keep it in line with the web app's locales (web/src/i18n/locales), or posts
 * in a missing language have no page.
 */
const parseLanguages = (raw: string | undefined): [string, ...string[]] => {
  const list = (raw ?? "")
    .split(",")
    .map((code) => code.trim().toLowerCase())
    .filter((code) => /^[a-z]{2}$/.test(code));
  return list.length ? (list as [string, ...string[]]) : ["en", "de", "fr", "ar"];
};
export const BLOG_LANGUAGES = parseLanguages(process.env.BLOG_LANGUAGES);
export type BlogLanguage = string;
export type BlogStatus = "draft" | "published";

/** A blog post written by an AI tool through the MCP connector. `body` is Markdown. */
export interface BlogPost {
  _id?: ObjectId;
  language: BlogLanguage;
  /** Unique per language; the post lives at /<language>/blog/<slug>. */
  slug: string;
  title: string;
  excerpt: string;
  body: string;
  tags: string[];
  coverImageUrl?: string;
  seoTitle?: string;
  seoDescription?: string;
  status: BlogStatus;
  /** The MCP key owner who created it (from MCP_KEYS). */
  author: string;
  /** The last key owner who changed it. */
  updatedBy: string;
  createdAt: Date;
  updatedAt: Date;
  publishedAt?: Date;
}
