import { BLOG_LANGUAGES, BlogLanguage } from "../models/types";
import { getPublishedPost, listPublishedPosts, toWebsitePost } from "../services/blog/blogService";
import { Request, Response } from "express";

const isLanguage = (value: unknown): value is BlogLanguage => BLOG_LANGUAGES.includes(value as BlogLanguage);

/** Browsers and Vercel's edge may keep a list for a minute; posts change rarely. */
const cache = (response: Response) => response.set("Cache-Control", "public, max-age=60, stale-while-revalidate=300");

/**
 * GET /api/v1/blog/posts?language=en&limit=50: published posts, newest first, without bodies.
 * `includeBody=1` adds them (the website build prerenders every post from one call).
 */
export const listPosts = async (request: Request, response: Response) => {
  const { language, limit, includeBody } = request.query;
  if (language !== undefined && !isLanguage(language)) {
    response.status(400).json({ error: "unknown language" });
    return;
  }
  try {
    const posts = await listPublishedPosts({ language, limit: limit ? Number(limit) || undefined : undefined });
    cache(response).json({ posts: posts.map((post) => toWebsitePost(post, includeBody === "1")) });
  } catch (error) {
    console.error("❌ Blog list failed:", (error as Error).message);
    response.status(500).json({ error: "blog unavailable" });
  }
};

/** GET /api/v1/blog/posts/:language/:slug: one published post with its Markdown body. */
export const getPost = async (request: Request, response: Response) => {
  const { language, slug } = request.params;
  if (!isLanguage(language) || !/^[a-z0-9-]{1,80}$/.test(slug)) {
    response.status(404).json({ error: "not found" });
    return;
  }
  try {
    const post = await getPublishedPost(language, slug);
    if (!post) {
      response.status(404).json({ error: "not found" });
      return;
    }
    cache(response).json({ post: toWebsitePost(post, true) });
  } catch (error) {
    console.error("❌ Blog post failed:", (error as Error).message);
    response.status(500).json({ error: "blog unavailable" });
  }
};

const BlogController = { listPosts, getPost };
export default BlogController;
