import { assertNoUserErrors, shopifyGql } from "../../shopify/shopifyClient";
import { DEFAULT_BLOG_HANDLE, postBlogHandle } from "./links";
import { Snapshot, SnapshotPage } from "../snapshot";

type Log = (message: string, extra?: Record<string, unknown>) => void;
type Progress = (done: number, total: number, label?: string) => Promise<void>;

const titleCase = (handle: string) => handle.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

/** Blogs to create: the snapshot's, plus any a post points at that the Reader did not list. */
export const blogsToMove = (snapshot: Snapshot) => {
  const blogs = [...(snapshot.blogs ?? [])].map((b) => ({ handle: b.handle, title: b.title || titleCase(b.handle) }));
  for (const post of snapshot.pages.filter((p) => p.role === "blog_post")) {
    const handle = postBlogHandle(snapshot, post);
    if (!blogs.some((b) => b.handle === handle)) blogs.push({ handle, title: handle === DEFAULT_BLOG_HANDLE ? "Blog" : titleCase(handle) });
  }
  return blogs;
};

const ensureBlog = async (shop: string, blog: { handle: string; title: string }) => {
  const found = await shopifyGql(shop, `query ($q: String!) { blogs(first: 5, query: $q) { nodes { id handle } } }`, { q: `handle:${blog.handle}` });
  const existing = found.blogs.nodes.find((b: { handle: string }) => b.handle === blog.handle);
  if (existing) return existing.id as string;
  const created = await shopifyGql(
    shop,
    `mutation ($blog: BlogCreateInput!) { blogCreate(blog: $blog) { blog { id } userErrors { field message } } }`,
    { blog: { title: blog.title, handle: blog.handle } },
  );
  assertNoUserErrors(`blogCreate ${blog.handle}`, created.blogCreate.userErrors);
  return created.blogCreate.blog.id as string;
};

const isoDate = (value?: string) => {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
};

export const articleInput = (post: SnapshotPage, fallbackAuthor: string) => ({
  title: post.title || titleCase(post.handle),
  handle: post.handle,
  body: post.bodyHtml,
  ...(post.excerpt && { summary: post.excerpt }),
  author: { name: post.author || fallbackAuthor },
  ...(isoDate(post.publishedAt) && { publishDate: isoDate(post.publishedAt) }),
  tags: (post.tags ?? []).slice(0, 250),
  isPublished: true,
  ...((post.imageUrl || post.images[0]?.url) && { image: { url: post.imageUrl || post.images[0].url, altText: post.images[0]?.alt ?? post.title } }),
});

const upsertArticle = async (shop: string, blogId: string, input: ReturnType<typeof articleInput>) => {
  const found = await shopifyGql(shop, `query ($q: String!) { articles(first: 10, query: $q) { nodes { id handle blog { id } } } }`, { q: `handle:${input.handle}` });
  const existing = found.articles.nodes.find((a: any) => a.handle === input.handle && a.blog?.id === blogId)?.id as string | undefined;
  const run = async (article: Record<string, unknown>) => {
    const data = existing
      ? await shopifyGql(shop, `mutation ($id: ID!, $article: ArticleUpdateInput!) { articleUpdate(id: $id, article: $article) { article { id } userErrors { field message } } }`, { id: existing, article })
      : await shopifyGql(shop, `mutation ($article: ArticleCreateInput!) { articleCreate(article: $article) { article { id } userErrors { field message } } }`, { article: { ...article, blogId } });
    return data.articleUpdate ?? data.articleCreate;
  };
  let result = await run(input);
  // An image Shopify cannot fetch should not cost us the article.
  if (result.userErrors?.length && "image" in input && result.userErrors.some((e: any) => /image/i.test(`${(e.field ?? []).join(".")} ${e.message}`))) {
    const { image: _image, ...withoutImage } = input as Record<string, unknown>;
    result = await run(withoutImage);
  }
  assertNoUserErrors(`article ${input.handle}`, result.userErrors);
  return result.article.id as string;
};

/** Blogs and their articles (blog_post pages). Idempotent: upsert by handle. */
export const moveBlogs = async (shop: string, snapshot: Snapshot, log: Log, progress?: Progress) => {
  const blogIds = new Map<string, string>();
  const articleIds = new Map<string, string>(); // "<blog>/<article>" → id
  const posts = snapshot.pages.filter((p) => p.role === "blog_post");
  for (const blog of blogsToMove(snapshot)) blogIds.set(blog.handle, await ensureBlog(shop, blog));
  for (const [index, post] of posts.entries()) {
    await progress?.(index, posts.length, "shopifyBlog");
    const blogHandle = postBlogHandle(snapshot, post);
    try {
      articleIds.set(`${blogHandle}/${post.handle}`, await upsertArticle(shop, blogIds.get(blogHandle)!, articleInput(post, snapshot.site.title || "Admin")));
    } catch (error) {
      log("article skipped", { handle: post.handle, error: (error as Error).message });
    }
  }
  log("blogs moved", { blogs: blogIds.size, articles: articleIds.size, posts: posts.length });
  return { blogs: blogIds, articles: articleIds };
};
