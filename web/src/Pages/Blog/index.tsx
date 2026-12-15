import { ORGANIZATION_ID, getBaseUrl } from "src/shared/utils/schemaOrg";

import { PREVIEW_SECTION_ID } from "src/components/shared/ApplicationBar/ApplicationBar";
import Page from "src/components/shared/Page/Page";
import { createBlogPages } from "@yasserzakywafaa/client-core/web/blog";
import { fontMono } from "src/application/shared/themes";
import { publicApiUrl } from "src/application/shared/endpoints";
import { routes } from "src/application/routes";

/*
 * The blog's list and post pages come from client-core; this is Hopover's part.
 * Text: the package has it in every language, and the `blog.*` keys in
 * src/i18n/locales/<language>/page.json replace it (titles, SEO, call to action).
 */
export const { BlogIndexPage, BlogPostPage } = createBlogPages({
  apiUrl: publicApiUrl ?? "",
  siteUrl: getBaseUrl(),
  Page,
  homePath: routes.features,
  blogPath: routes.blog,
  // The call to action under each post opens the free-preview form.
  ctaPath: (localizedPath) => `${localizedPath(routes.features)}#${PREVIEW_SECTION_ID}`,
  // …and the same button under each post's header, for readers who leave early.
  ctaTop: true,
  // The publisher in the posts' JSON-LD: Hopover's Organization node.
  publisher: () => ({ "@id": ORGANIZATION_ID }),
  fontMono,
  // Hopover defines the blog's CSS variables (--line, --red, --pad…) site-wide and the page shell draws the frame.
  frame: false,
});
