import { Box, Typography } from "@mui/material";
import { EMBED_ID, embedJson, listKey, useBlogList } from "./blogData";
import BlogTheme, { blogPublisher, labelSx } from "./BlogTheme";
import { createBreadcrumbSchema, getAbsoluteUrl, useSchemaOrg } from "src/shared/utils/schemaOrg";
import { useLocaleContext, useLocalizedPath } from "@yasserzakywafaa/client-core/web/i18n";

import Page from "src/components/shared/Page/Page";
import PostList from "./PostList";
import { routes } from "src/application/routes";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";

const BlogIndex = () => {
  const { t } = useTranslation("page");
  const { locale } = useLocaleContext();
  const localizedPath = useLocalizedPath();
  const list = useBlogList(locale);
  const posts = list.status === "ready" ? list.data : [];

  const breadcrumb = useMemo(
    () =>
      createBreadcrumbSchema([
        { name: t("blog.breadcrumbHome"), url: localizedPath(routes.features) },
        { name: t("blog.label"), url: localizedPath(routes.blog) },
      ]),
    [localizedPath, t],
  );
  const blogSchema = useMemo(
    () => ({
      "@context": "https://schema.org",
      "@type": "Blog",
      name: t("blog.pageTitle"),
      description: t("blog.seoDescription"),
      url: getAbsoluteUrl(localizedPath(routes.blog)),
      inLanguage: locale,
      publisher: blogPublisher(),
      blogPost: posts
        .slice(0, 20)
        .map((post) => ({
          "@type": "BlogPosting",
          headline: post.title,
          url: getAbsoluteUrl(localizedPath(routes.blogPost(post.slug))),
          datePublished: post.publishedAt,
          author: { "@type": "Person", name: post.author },
        })),
    }),
    [locale, localizedPath, posts, t],
  );
  useSchemaOrg(breadcrumb, "blog-breadcrumb-schema");
  useSchemaOrg(blogSchema, "blog-schema");

  return (
    <Page title={t("blog.pageTitle")} seo={{ description: t("blog.seoDescription"), segment: routes.blog }}>
      <BlogTheme>
        <Box component="section" aria-labelledby="blog-title">
          <Box sx={{ p: "var(--pad)", py: { xs: 5, md: 7 } }}>
            <Typography component="p" sx={{ ...labelSx, mb: 2 }}>
              {t("blog.label")}
            </Typography>
            <Typography variant="h1" id="blog-title" sx={{ fontSize: "clamp(34px, 4.6vw, 56px)", lineHeight: 1.05, maxWidth: 760 }}>
              {t("blog.title")}
            </Typography>
            <Typography variant="body1" sx={{ mt: 2, maxWidth: 640, color: "text.secondary", fontSize: { xs: 17, md: 19 } }}>
              {t("blog.subtitle")}
            </Typography>
          </Box>
          <Box sx={{ borderTop: "1px solid var(--line)", minHeight: 200 }}>
            {list.status === "ready" && posts.length > 0 && <PostList posts={posts} locale={locale} />}
            {((list.status === "ready" && posts.length === 0) || list.status === "error") && (
              <Typography variant="body1" sx={{ p: "var(--pad)", color: "text.secondary" }}>
                {list.status === "error" ? t("blog.error") : t("blog.empty")}
              </Typography>
            )}
          </Box>
        </Box>
      </BlogTheme>
      {list.status === "ready" && <script type="application/json" id={EMBED_ID} dangerouslySetInnerHTML={embedJson(listKey(locale), posts)} />}
    </Page>
  );
};

export default BlogIndex;
