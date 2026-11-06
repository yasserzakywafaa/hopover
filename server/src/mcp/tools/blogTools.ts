import { BlogInputError, createPost, deletePost, getPost, listPosts, toPublicPost, updatePost } from "../../services/blog/blogService";

import { BLOG_LANGUAGES } from "../../models/types";
import { McpCaller } from "../mcpRouter";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

/** The website the posts appear on. `about` tells the AI what the site is, so it writes on topic. */
export interface BlogSite {
  name: string;
  url: string;
  about?: string;
}

const text = (value: unknown) => ({ content: [{ type: "text" as const, text: typeof value === "string" ? value : JSON.stringify(value, null, 2) }] });

/** Input mistakes go back to the AI so it can fix them; anything else is logged and kept vague. */
const run = async (action: () => Promise<unknown>) => {
  try {
    return text(await action());
  } catch (error) {
    if (error instanceof BlogInputError) return { ...text(error.message), isError: true };
    console.error("❌ MCP blog tool failed:", (error as Error).message);
    return { ...text("Something went wrong on the server. Try again in a minute."), isError: true };
  }
};

const language = z.enum(BLOG_LANGUAGES).describe(`Language of the post: ${BLOG_LANGUAGES.join(", ")}`);
const fields = {
  title: z.string().trim().min(5).max(160).describe("Headline, ideally 50–70 characters"),
  body: z.string().min(200).max(100_000).describe("The full article in Markdown (## headings, lists, links). No HTML scripts, iframes or forms."),
  slug: z
    .string()
    .max(80)
    .optional()
    .describe(
      "URL part in Latin letters, e.g. 'getting-started-guide'. Made from the title when left out; required when the title isn't in Latin letters (e.g. Arabic): use a short English slug.",
    ),
  excerpt: z.string().max(300).optional().describe("1–2 sentence summary for the blog list. Made from the body when left out."),
  tags: z.array(z.string().max(40)).max(10).optional().describe("Up to 10 short topic tags"),
  coverImageUrl: z.string().url().max(2000).optional().describe("https:// URL of a cover image"),
  seoTitle: z.string().max(70).optional().describe("Title for search results, up to 70 characters"),
  seoDescription: z.string().max(170).optional().describe("Meta description for search results, up to 160 characters"),
};

/** Blog tools: the AI writes the post, the app only checks it and stores it. */
export const registerBlogTools = (server: McpServer, caller: McpCaller, site: BlogSite) => {
  const origin = site.url.replace(/\/$/, "");
  server.registerTool(
    "create_post",
    {
      title: "Publish a blog post",
      description:
        `Save a new blog post on ${site.name} (${origin})${site.about ? `: ${site.about}` : ""}. You write the whole article; this stores it. ` +
        "Published by default; set publish=false to save it as a draft. Call list_posts first to avoid repeating a topic.",
      inputSchema: { ...fields, language: language.default("en"), publish: z.boolean().default(true).describe("false saves it as a draft") },
    },
    (input) =>
      run(async () => {
        const post = await createPost(input, caller.name);
        return { ok: true, url: `${origin}${toPublicPost(post).path}`, post: toPublicPost(post) };
      }),
  );

  server.registerTool(
    "update_post",
    {
      title: "Update a blog post",
      description: "Change an existing post by id. Only the fields you send change. publish=true publishes a draft, publish=false unpublishes.",
      inputSchema: {
        id: z.string().describe("The post id from create_post or list_posts"),
        title: fields.title.optional(),
        body: fields.body.optional(),
        slug: fields.slug,
        excerpt: fields.excerpt,
        tags: fields.tags,
        coverImageUrl: fields.coverImageUrl,
        seoTitle: fields.seoTitle,
        seoDescription: fields.seoDescription,
        publish: z.boolean().optional(),
      },
    },
    ({ id, ...changes }) => run(async () => ({ ok: true, post: toPublicPost(await updatePost(id, changes, caller.name)) })),
  );

  server.registerTool(
    "list_posts",
    {
      title: "List blog posts",
      description: "Newest first: id, title, slug, status and dates (no body). Use it to check what's already written.",
      inputSchema: { language: language.optional(), status: z.enum(["draft", "published"]).optional(), limit: z.number().int().min(1).max(50).default(20) },
      annotations: { readOnlyHint: true },
    },
    (filters) => run(async () => (await listPosts(filters)).map((post) => toPublicPost(post))),
  );

  server.registerTool(
    "get_post",
    {
      title: "Read a blog post",
      description: "One post by id, including its Markdown body.",
      inputSchema: { id: z.string() },
      annotations: { readOnlyHint: true },
    },
    ({ id }) =>
      run(async () => {
        const post = await getPost(id);
        if (!post) throw new BlogInputError(`No post with id "${id}"`);
        return toPublicPost(post, true);
      }),
  );

  server.registerTool(
    "delete_post",
    {
      title: "Delete a blog post",
      description: "Permanently delete a post by id. Ask the user to confirm first; prefer update_post with publish=false to hide it.",
      inputSchema: { id: z.string() },
      annotations: { destructiveHint: true },
    },
    ({ id }) =>
      run(async () => {
        if (!(await deletePost(id, caller.name))) throw new BlogInputError(`No post with id "${id}"`);
        return { ok: true, deleted: id };
      }),
  );
};
