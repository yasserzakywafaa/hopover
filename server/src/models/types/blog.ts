import { ObjectId } from "mongodb";

export const BLOG_LANGUAGES = ["en", "de", "fr"] as const;
export type BlogLanguage = (typeof BLOG_LANGUAGES)[number];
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
