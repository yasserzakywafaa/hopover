import { BlogLanguage, BlogPost, BlogStatus } from "../../models/types";
import { DBCollectionsEnum, getCollection } from "../../models/mongoDb";
import { excerptFrom, isHttpsUrl, slugify, unsafeContentReason } from "./blogContent";

import { ObjectId } from "mongodb";
import { scheduleSiteRebuild } from "./siteRebuild";

const posts = () => getCollection<BlogPost>(DBCollectionsEnum.blogPosts);

/** New posts one key may create per 24 hours: a leaked key can't fill the blog. */
export const DAILY_POSTS_PER_AUTHOR = Number(process.env.MCP_DAILY_POSTS ?? 20);

/** A mistake the AI tool can fix; its message is shown to the AI as is. */
export class BlogInputError extends Error {}

export interface BlogPostInput {
  title: string;
  body: string;
  language: BlogLanguage;
  slug?: string;
  excerpt?: string;
  tags?: string[];
  coverImageUrl?: string;
  seoTitle?: string;
  seoDescription?: string;
  publish?: boolean;
}

const check = (input: Partial<BlogPostInput>) => {
  for (const field of ["title", "body", "excerpt", "seoTitle", "seoDescription"] as const) {
    const value = input[field];
    const reason = value ? unsafeContentReason(value) : undefined;
    if (reason) throw new BlogInputError(`${field}: ${reason}`);
  }
  if (input.coverImageUrl && !isHttpsUrl(input.coverImageUrl)) throw new BlogInputError("coverImageUrl must be an https:// URL");
};

const cleanTags = (tags: string[] | undefined) => [...new Set((tags ?? []).map((tag) => tag.trim().toLowerCase()).filter(Boolean))];

/** Public shape for AI tools: an id string, ISO dates. */
export const toPublicPost = (post: BlogPost, withBody = false) => ({
  id: String(post._id),
  language: post.language,
  slug: post.slug,
  path: `/${post.language}/blog/${post.slug}`,
  title: post.title,
  excerpt: post.excerpt,
  tags: post.tags,
  status: post.status,
  author: post.author,
  createdAt: post.createdAt.toISOString(),
  updatedAt: post.updatedAt.toISOString(),
  publishedAt: post.publishedAt?.toISOString(),
  ...(withBody && { body: post.body, coverImageUrl: post.coverImageUrl, seoTitle: post.seoTitle, seoDescription: post.seoDescription }),
});

const toObjectId = (id: string) => {
  if (!ObjectId.isValid(id)) throw new BlogInputError(`No post with id "${id}"`);
  return new ObjectId(id);
};

export const createPost = async (input: BlogPostInput, author: string): Promise<BlogPost> => {
  check(input);
  const slug = slugify(input.slug || input.title);
  if (!slug) throw new BlogInputError("Couldn't make a URL slug from the title; send a slug with letters or numbers");

  const since = new Date(Date.now() - 24 * 3600_000);
  if ((await posts().countDocuments({ author, createdAt: { $gte: since } })) >= DAILY_POSTS_PER_AUTHOR) {
    throw new BlogInputError(`Daily limit reached (${DAILY_POSTS_PER_AUTHOR} new posts per 24 hours for this key). Try again tomorrow.`);
  }
  if (await posts().findOne({ language: input.language, slug })) {
    throw new BlogInputError(`A ${input.language} post with the slug "${slug}" already exists; update it or choose another slug`);
  }

  const now = new Date();
  const status: BlogStatus = input.publish === false ? "draft" : "published";
  const post: BlogPost = {
    language: input.language,
    slug,
    title: input.title.trim(),
    excerpt: input.excerpt?.trim() || excerptFrom(input.body),
    body: input.body,
    tags: cleanTags(input.tags),
    ...(input.coverImageUrl && { coverImageUrl: input.coverImageUrl }),
    ...(input.seoTitle && { seoTitle: input.seoTitle.trim() }),
    ...(input.seoDescription && { seoDescription: input.seoDescription.trim() }),
    status,
    author,
    updatedBy: author,
    createdAt: now,
    updatedAt: now,
    ...(status === "published" && { publishedAt: now }),
  };
  const { insertedId } = await posts().insertOne(post);
  console.info(`📝 Blog: ${author} created ${status} post /${post.language}/blog/${slug}`);
  if (status === "published") scheduleSiteRebuild(`published /${post.language}/blog/${slug}`);
  return { ...post, _id: insertedId };
};

export const updatePost = async (id: string, changes: Partial<BlogPostInput>, editor: string): Promise<BlogPost> => {
  check(changes);
  const current = await posts().findOne({ _id: toObjectId(id) });
  if (!current) throw new BlogInputError(`No post with id "${id}"`);

  const set: Partial<BlogPost> = { updatedAt: new Date(), updatedBy: editor };
  if (changes.title !== undefined) set.title = changes.title.trim();
  if (changes.body !== undefined) set.body = changes.body;
  if (changes.excerpt !== undefined) set.excerpt = changes.excerpt.trim() || excerptFrom(changes.body ?? current.body);
  if (changes.tags !== undefined) set.tags = cleanTags(changes.tags);
  if (changes.coverImageUrl !== undefined) set.coverImageUrl = changes.coverImageUrl || undefined;
  if (changes.seoTitle !== undefined) set.seoTitle = changes.seoTitle.trim() || undefined;
  if (changes.seoDescription !== undefined) set.seoDescription = changes.seoDescription.trim() || undefined;
  if (changes.slug !== undefined) {
    const slug = slugify(changes.slug);
    if (!slug) throw new BlogInputError("The slug needs letters or numbers");
    if (slug !== current.slug && (await posts().findOne({ language: current.language, slug }))) {
      throw new BlogInputError(`A ${current.language} post with the slug "${slug}" already exists`);
    }
    set.slug = slug;
  }
  if (changes.publish !== undefined) {
    set.status = changes.publish ? "published" : "draft";
    if (changes.publish && !current.publishedAt) set.publishedAt = new Date();
  }

  const updated = await posts().findOneAndUpdate({ _id: current._id }, { $set: set }, { returnDocument: "after" });
  if (!updated) throw new BlogInputError(`No post with id "${id}"`);
  console.info(`✏️  Blog: ${editor} updated /${updated.language}/blog/${updated.slug} (${updated.status})`);
  if (current.status === "published" || updated.status === "published") scheduleSiteRebuild(`updated /${updated.language}/blog/${updated.slug}`);
  return updated;
};

export const getPost = async (id: string): Promise<BlogPost | null> => posts().findOne({ _id: toObjectId(id) });

export const listPosts = async (filters: { language?: BlogLanguage; status?: BlogStatus; limit?: number }): Promise<BlogPost[]> =>
  posts()
    .find({ ...(filters.language && { language: filters.language }), ...(filters.status && { status: filters.status }) })
    .sort({ createdAt: -1 })
    .limit(Math.min(filters.limit ?? 20, 50))
    .toArray();

export const deletePost = async (id: string, editor: string): Promise<boolean> => {
  const removed = await posts().findOneAndDelete({ _id: toObjectId(id) });
  if (removed) console.info(`🗑️  Blog: ${editor} deleted /${removed.language}/blog/${removed.slug}`);
  if (removed?.status === "published") scheduleSiteRebuild(`deleted /${removed.language}/blog/${removed.slug}`);
  return Boolean(removed);
};

/* ----------------------------- Public website ----------------------------- */

/** "yasser-zaky" → "Yasser Zaky": the MCP key name is the byline. */
export const authorDisplayName = (name: string): string =>
  name
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join(" ");

/** About 230 words a minute, at least one. */
export const readingMinutes = (markdown: string): number => Math.max(1, Math.round(markdown.split(/\s+/).filter(Boolean).length / 230));

/** What the website may see: published posts only, no ids or key names. */
export const toWebsitePost = (post: BlogPost, withBody = false) => ({
  language: post.language,
  slug: post.slug,
  title: post.title,
  excerpt: post.excerpt,
  tags: post.tags,
  author: authorDisplayName(post.author),
  publishedAt: (post.publishedAt ?? post.createdAt).toISOString(),
  updatedAt: post.updatedAt.toISOString(),
  readingMinutes: readingMinutes(post.body),
  ...(post.coverImageUrl && { coverImageUrl: post.coverImageUrl }),
  ...(post.seoTitle && { seoTitle: post.seoTitle }),
  ...(post.seoDescription && { seoDescription: post.seoDescription }),
  ...(withBody && { body: post.body }),
});

export const listPublishedPosts = async (filters: { language?: BlogLanguage; limit?: number }): Promise<BlogPost[]> =>
  posts()
    .find({ status: "published", ...(filters.language && { language: filters.language }) })
    .sort({ publishedAt: -1 })
    .limit(Math.min(Math.max(filters.limit ?? 50, 1), 500))
    .toArray();

export const getPublishedPost = async (language: BlogLanguage, slug: string): Promise<BlogPost | null> =>
  posts().findOne({ status: "published", language, slug });
