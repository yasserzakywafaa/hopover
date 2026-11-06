# Hopover MCP connector

AI tools (Claude, ChatGPT, …) connect to Hopover and publish blog posts. The AI
writes the post; Hopover only checks it and saves it in the `blogPosts` collection.

## Connect (no code)

You get a personal link from Yasser: `https://api.hopover.net/mcp/<your-key>`.
Keep it private, like a password: anyone with the link can publish.

- **Claude** (claude.ai or the desktop app): Settings → Connectors → Add custom connector →
  name it "Hopover", paste the link → Add. In a chat, turn on "Hopover" from the tools menu.
- **ChatGPT**: Settings → Apps & Connectors → Advanced → turn on Developer mode →
  Create → paste the link, Authentication "No authentication" → Create.
- **Claude Code**: `claude mcp add --transport http hopover https://api.hopover.net/mcp/<your-key>`

Then just ask: *"Write a 1,200-word post about moving a Squarespace store to Shopify and publish it on Hopover."*

## Tools

| Tool | What it does |
|---|---|
| `create_post` | Saves a new post (Markdown). Published unless `publish: false`. |
| `update_post` | Changes fields of a post; `publish` true/false publishes or hides it. |
| `list_posts` | Newest posts (no body), to avoid repeating topics. |
| `get_post` | One post with its body. |
| `delete_post` | Deletes a post for good. |

## Where posts appear

Published posts show at `https://www.hopover.net/<language>/blog/<slug>` (list: `/en/blog`, `/de/blog`, `/fr/blog`),
right away. Each change to a published post also starts a Vercel build a few minutes later
(`VERCEL_DEPLOY_HOOK_URL` in Railway), which prerenders the post for Google and adds it to the sitemap.
The byline is the key name: `yasser-zaky` shows as "Yasser Zaky".

## Keys and protection

- **One key per person** in Railway: `MCP_KEYS="yasser:<key>,partner:<key>"`.
  Make a key with `openssl rand -hex 24` (at least 32 characters). Shorter keys are ignored.
- **Revoke**: remove that person's entry and redeploy. Their link stops working at once.
- **Traceable**: every post stores who created it (`author`) and who last changed it (`updatedBy`); the server log records each change.
- **Limits**: 300 requests per 15 minutes per key, and `MCP_DAILY_POSTS` (default 20) new posts per key per 24 hours.
- **Untrusted content**: scripts, iframes, forms, inline event handlers and `javascript:` links are refused. The blog page must still sanitise Markdown when it renders.

## Reuse in another project

`server/src/mcp/` is generic: `createMcpRouter({ name, version, keys, registerTools })`
mounts `POST /mcp` (Bearer header) and `POST /mcp/:key` (key in the link). Copy the folder,
then write that project's tools like `server/src/mcp/tools/blogTools.ts`.
