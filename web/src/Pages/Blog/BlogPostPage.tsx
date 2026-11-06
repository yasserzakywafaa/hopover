import { Box, Button, Typography } from "@mui/material";
import { ArrowBack, ArrowForward } from "@mui/icons-material";
import { AuthorMark, Tags } from "./PostMeta";
import { BlogPost, EMBED_ID, embedJson, formatDate, postKey, useBlogList, useBlogPost } from "./blogData";
import { Link, useParams } from "react-router-dom";
import BlogTheme, { blogCtaPath, blogPublisher, flipInRtl, labelSx } from "./BlogTheme";
import { createBreadcrumbSchema, getAbsoluteUrl, useSchemaOrg } from "src/shared/utils/schemaOrg";
import { useEffect, useMemo, useRef } from "react";
import { useLocaleContext, useLocalizedPath } from "@yasserzakywafaa/client-core/web/i18n";

import Markdown from "./Markdown";
import Page from "src/components/shared/Page/Page";
import PostList from "./PostList";
import TableOfContents from "./TableOfContents";
import { routes } from "src/application/routes";
import { useTranslation } from "react-i18next";

const setMeta = (attribute: "name" | "property", key: string, content?: string) => {
  let element = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}='${key}']`);
  if (!content) {
    element?.remove();
    return;
  }
  if (!element) {
    element = document.createElement("meta");
    element.setAttribute(attribute, key);
    document.head.appendChild(element);
  }
  element.setAttribute("content", content);
};

/**
 * A post exists in one language, so the hreflang alternates the page shell adds
 * for every locale would point at pages that don't exist: drop them, and mark
 * the page as an article.
 */
const useArticleHead = (post: BlogPost | undefined) => {
  useEffect(() => {
    if (!post) return;
    // The shell re-adds them whenever it re-renders, so keep removing them while the post is shown.
    const dropAlternates = () => document.head.querySelectorAll('link[rel="alternate"][hreflang]').forEach((node) => node.remove());
    dropAlternates();
    const observer = new MutationObserver(dropAlternates);
    observer.observe(document.head, { childList: true });
    setMeta("property", "og:type", "article");
    setMeta("property", "article:published_time", post.publishedAt);
    setMeta("property", "article:modified_time", post.updatedAt);
    setMeta("property", "article:author", post.author);
    return () => {
      observer.disconnect();
      setMeta("property", "og:type", "website");
      ["article:published_time", "article:modified_time", "article:author"].forEach((key) => setMeta("property", key));
    };
  }, [post]);
};

const NotFound = () => {
  const { t } = useTranslation("page");
  const localizedPath = useLocalizedPath();
  return (
    <Page title={t("blog.notFoundTitle")} noIndex>
      <BlogTheme>
        <Box sx={{ p: "var(--pad)", py: { xs: 8, md: 12 }, maxWidth: 640 }}>
          <Typography component="p" sx={{ ...labelSx, mb: 2 }}>
            404
          </Typography>
          <Typography variant="h1" sx={{ fontSize: "clamp(32px, 4vw, 48px)" }}>
            {t("blog.notFoundTitle")}
          </Typography>
          <Typography variant="body1" sx={{ mt: 2, color: "text.secondary" }}>
            {t("blog.notFoundBody")}
          </Typography>
          <Button component={Link} to={localizedPath(routes.blog)} variant="outlined" startIcon={<ArrowBack sx={flipInRtl} />} sx={{ mt: 4 }}>
            {t("blog.backToBlog")}
          </Button>
        </Box>
      </BlogTheme>
    </Page>
  );
};

const BlogPostPage = () => {
  const { t } = useTranslation("page");
  const { slug = "" } = useParams();
  const { locale } = useLocaleContext();
  const localizedPath = useLocalizedPath();
  const articleRef = useRef<HTMLElement>(null);
  const loaded = useBlogPost(locale, slug);
  const list = useBlogList(locale);
  const post = loaded.status === "ready" ? loaded.data : undefined;
  const more = list.status === "ready" ? list.data.filter((other) => other.slug !== slug).slice(0, 3) : [];
  const url = localizedPath(routes.blogPost(slug));

  useArticleHead(post);
  const breadcrumb = useMemo(
    () =>
      post
        ? createBreadcrumbSchema([
            { name: t("blog.breadcrumbHome"), url: localizedPath(routes.features) },
            { name: t("blog.label"), url: localizedPath(routes.blog) },
            { name: post.title, url },
          ])
        : null,
    [localizedPath, post, t, url],
  );
  const articleSchema = useMemo(
    () =>
      post
        ? {
            "@context": "https://schema.org",
            "@type": "BlogPosting",
            headline: post.title,
            description: post.seoDescription || post.excerpt,
            datePublished: post.publishedAt,
            dateModified: post.updatedAt,
            inLanguage: post.language,
            keywords: post.tags.join(", ") || undefined,
            wordCount: post.body.split(/\s+/).filter(Boolean).length,
            mainEntityOfPage: { "@type": "WebPage", "@id": getAbsoluteUrl(url) },
            url: getAbsoluteUrl(url),
            author: { "@type": "Person", name: post.author },
            publisher: blogPublisher(),
          }
        : null,
    [post, url],
  );
  useSchemaOrg(breadcrumb, "blog-post-breadcrumb-schema");
  useSchemaOrg(articleSchema, "blog-post-schema");

  if (loaded.status === "notFound") return <NotFound />;
  if (!post) {
    return (
      <Page title={t("blog.label")} isLoading={loaded.status === "loading"} noIndex>
        {loaded.status === "error" && (
          <BlogTheme>
            <Typography variant="body1" sx={{ p: "var(--pad)", color: "text.secondary" }}>
              {t("blog.error")}
            </Typography>
          </BlogTheme>
        )}
      </Page>
    );
  }

  const updated = post.updatedAt.slice(0, 10) !== post.publishedAt.slice(0, 10);

  return (
    <Page title={post.seoTitle || post.title} seo={{ description: post.seoDescription || post.excerpt, segment: routes.blogPost(post.slug) }}>
      <BlogTheme>
        <Box component="article" ref={articleRef} lang={post.language} dir={post.language === "ar" ? "rtl" : undefined}>
          {/* Header */}
          <Box component="header" sx={{ p: "var(--pad)", pt: { xs: 4, md: 6 }, pb: { xs: 4, md: 6 }, borderBottom: "1px solid var(--line)" }}>
            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 2, flexWrap: "wrap", mb: { xs: 4, md: 5 } }}>
              <Typography
                component={Link}
                to={localizedPath(routes.blog)}
                sx={{ ...labelSx, display: "inline-flex", alignItems: "center", gap: 1, "&:hover": { color: "text.primary" } }}
              >
                <ArrowBack sx={[{ fontSize: 14 }, flipInRtl]} />
                {t("blog.backToBlog")}
              </Typography>
              <Tags tags={post.tags} />
            </Box>
            <Typography variant="h1" sx={{ fontSize: "clamp(34px, 4.6vw, 56px)", lineHeight: 1.05, maxWidth: 860 }}>
              {post.title}
            </Typography>
            {post.excerpt && (
              <Typography sx={{ mt: 3, maxWidth: 720, fontSize: { xs: 19, md: 22 }, lineHeight: 1.45, color: "text.secondary", letterSpacing: "-0.01em" }}>
                {post.excerpt}
              </Typography>
            )}
            <Box sx={{ mt: { xs: 4, md: 5 }, display: "flex", alignItems: "center", gap: 2, flexWrap: "wrap" }}>
              <AuthorMark name={post.author} />
              <Box sx={{ marginInlineEnd: "auto" }}>
                <Typography variant="body2" sx={{ color: "text.primary", fontWeight: 500 }}>
                  {t("blog.by", { author: post.author })}
                </Typography>
                <Typography variant="body2" sx={{ color: "text.secondary" }}>
                  <Box component="time" dateTime={post.publishedAt}>
                    {formatDate(post.publishedAt, locale)}
                  </Box>
                  <Box component="span" aria-hidden sx={{ mx: 1 }}>
                    ·
                  </Box>
                  {t("blog.minRead", { count: post.readingMinutes })}
                </Typography>
              </Box>
              {updated && (
                <Typography sx={labelSx} component="p">
                  {t("blog.updated", { date: formatDate(post.updatedAt, locale) })}
                </Typography>
              )}
            </Box>
          </Box>

          {/* Body with an "On this page" column on wide screens */}
          <Box sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "minmax(0, 1fr) 260px" } }}>
            <Box sx={{ p: "var(--pad)", py: { xs: 5, md: 7 }, minWidth: 0 }}>
              <Box sx={{ maxWidth: 700 }}>
                <Markdown>{post.body}</Markdown>
              </Box>
            </Box>
            <Box component="aside" sx={{ display: { xs: "none", lg: "block" }, borderInlineStart: "1px solid var(--line)", p: "var(--pad-cell)", py: 7 }}>
              <TableOfContents articleRef={articleRef} deps={post.body} />
            </Box>
          </Box>
        </Box>

        {/* Call to action */}
        <Box
          component="aside"
          sx={{
            bgcolor: "var(--block-bg)",
            color: "var(--block-fg)",
            p: "var(--pad)",
            py: { xs: 6, md: 8 },
            display: "grid",
            gridTemplateColumns: { xs: "1fr", md: "minmax(0, 1fr) auto" },
            gap: 3,
            alignItems: "center",
          }}
        >
          <Box>
            <Typography variant="h2" component="p" sx={{ color: "inherit" }}>
              {t("blog.ctaTitle")}
            </Typography>
            <Typography variant="body1" sx={{ mt: 1.5, color: "var(--block-body)", maxWidth: 560 }}>
              {t("blog.ctaBody")}
            </Typography>
          </Box>
          <Button component={Link} to={blogCtaPath(localizedPath)} variant="contained" color="primary" endIcon={<ArrowForward sx={flipInRtl} />}>
            {t("blog.ctaButton")}
          </Button>
        </Box>

        {more.length > 0 && (
          <Box component="section" aria-labelledby="more-posts" sx={{ borderTop: "1px solid var(--line)" }}>
            <Typography component="h2" id="more-posts" sx={{ ...labelSx, display: "block", p: "var(--pad)", pb: 0 }}>
              {t("blog.morePosts")}
            </Typography>
            <PostList posts={more} locale={locale} headingLevel="h3" />
          </Box>
        )}
      </BlogTheme>
      <script type="application/json" id={EMBED_ID} dangerouslySetInnerHTML={embedJson(postKey(locale, slug), post)} />
    </Page>
  );
};

export default BlogPostPage;
