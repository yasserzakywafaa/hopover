# MCP connector: AI tools publish the blog

Claude, ChatGPT and other AI tools connect to the API over MCP and publish blog
posts. The AI writes the post; the app only checks it and saves it in the
`blogPosts` collection. The web app shows it at `/<language>/blog/<slug>`.

## Set up a new project

1. **Server env** (Railway or `.env`):
   - `MCP_KEYS="jane-doe:<key>,john:<key>"`: one key per person, each at least 32 characters (`openssl rand -hex 24`). The name is the byline: `jane-doe` → "Jane Doe".
   - `MCP_SITE_NAME` and `MCP_SITE_ABOUT`: how the tools describe the site to the AI, so posts stay on topic.
   - `VERCEL_DEPLOY_HOOK_URL`: Vercel → Project → Settings → Git → Deploy Hooks (branch `master`). Rebuilds the site a few minutes after a published post changes, so the post is prerendered and in the sitemap.
   - Optional: `MCP_DAILY_POSTS` (default 20).
2. **Web env** (Vercel): `REACT_APP_PROD_API_URL` must point at the API; the build reads published posts from it.
3. **Languages**: `BLOG_LANGUAGES=en,de,fr` in the server env, same as the web locales.
4. **Look and links**: `web/src/Pages/Blog/index.tsx` is the only project-specific blog file (API and site URLs, page shell, routes, and optionally where the call to action goes and the publisher). The look follows the MUI theme. Text the project changes (titles, SEO, call to action) is under `blog` in `web/src/i18n/locales/*/page.json`; the rest comes from client-core.

Everything else (server and pages) comes from server-core and client-core: upgrade the packages to get updates.

## Connect (no code)

Send each person their link privately: `https://<api-domain>/mcp/<their-key>`. It works like a password.

- **Claude** (claude.ai or desktop): Settings → Connectors → Add custom connector → paste the link.
- **ChatGPT**: Settings → Apps & Connectors → Advanced → Developer mode → Create → paste the link, Authentication "No authentication".
- **Claude Code**: `claude mcp add --transport http <name> https://<api-domain>/mcp/<key>`

Then ask, for example: *"Write a 1,200-word post about … and publish it on the blog."*

## Tools

| Tool | What it does |
|---|---|
| `create_post` | Saves a new post (Markdown). Published unless `publish: false`. |
| `update_post` | Changes fields; `publish` true/false publishes or hides it. |
| `list_posts` | Newest posts (no body), to avoid repeating topics. |
| `get_post` | One post with its body. |
| `delete_post` | Deletes a post for good. |

### GA4 reports (keys with the `ga` scope)

Set the key as `name:<key>:blog+ga` in `MCP_KEYS` (the connector link stays `/mcp/<key>`). Read-only, aggregate numbers only:

| Tool | What it does |
|---|---|
| `ga_traffic_summary` | Users and sessions, compared with the period before. |
| `ga_top_pages` | Most viewed pages (`pathPrefix: "/en/blog"` for posts only). |
| `ga_traffic_sources` | Channels and source / medium. |
| `ga_key_events` | Per-day counts of the events in `GA4_KEY_EVENTS`. |

Needs `GA4_PROPERTY_ID` (numeric), `GA4_SERVICE_ACCOUNT_JSON` (service account as JSON or base64, Viewer on the property) and optionally `GA4_KEY_EVENTS`. Details: server-core README.

Titles not in Latin letters (e.g. Arabic) need a `slug` in Latin letters; the tool tells the AI so.

## Protection

- Unknown or missing key → 401. Remove someone's entry from `MCP_KEYS` and redeploy to revoke them.
- 300 requests per 15 minutes per key; `MCP_DAILY_POSTS` new posts per key per 24 hours.
- Every post stores `author` and `updatedBy`; the server log records each change.
- Scripts, iframes, forms, inline event handlers and `javascript:` links are refused; the page drops raw HTML when it renders.

## Where the code is

- **Server: `@yasserzakywafaa/server-core` ≥ 0.6.0** (`createBlogMcp`): MCP endpoint, keys, rate limit (in MongoDB), tools, storage, checks, the Vercel rebuild and the public read API. The app adds one line: `app.use(createBlogMcp({ getDb: () => database, siteUrl: CONFIG.APP_URL }))`, plus `@modelcontextprotocol/sdk` and `zod`. See the server-core README for every option.
- **Web: `@yasserzakywafaa/client-core` ≥ 0.10.0** (`/web/blog`, `createBlogPages`): list and post pages, Markdown rendering (tables, code, quotes, task lists). The app's only file is `web/src/Pages/Blog/index.tsx` (API and site URLs, page shell, routes); its `blog.*` keys in `page.json` replace the package's default text.
- `web/vite.config.ts`: prerenders each post and adds it to the sitemap.
