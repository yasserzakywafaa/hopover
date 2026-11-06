import { Box, Typography } from "@mui/material";
import { PostDateLine, Tags } from "./PostMeta";

import { ArrowForward } from "@mui/icons-material";
import { BlogPostSummary } from "./blogData";
import { Link } from "react-router-dom";
import { routes } from "src/application/routes";
import { useLocalizedPath } from "@yasserzakywafaa/client-core/web/i18n";
import { flipInRtl } from "./BlogTheme";
import { useTranslation } from "react-i18next";

/** Editorial list: date and reading time on the left, headline and summary on the right, hairlines between. */
const PostList = ({ posts, locale, headingLevel = "h2" }: { posts: BlogPostSummary[]; locale: string; headingLevel?: "h2" | "h3" }) => {
  const { t } = useTranslation("page");
  const localizedPath = useLocalizedPath();

  return (
    <Box component="ol" sx={{ listStyle: "none", m: 0, p: 0 }}>
      {posts.map((post) => (
        <Box component="li" key={post.slug} sx={{ "& + &": { borderTop: "1px solid var(--line)" } }}>
          <Box
            component={Link}
            to={localizedPath(routes.blogPost(post.slug))}
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", md: "220px minmax(0, 1fr)" },
              gap: { xs: 1.5, md: 4 },
              p: "var(--pad)",
              transition: "background-color 160ms ease",
              "&:hover": { bgcolor: "var(--surface-hover)" },
              "&:hover .post-title": { color: "var(--red)" },
              "&:hover .post-arrow": { transform: "translateX(4px)" },
            }}
          >
            <Box sx={{ pt: { md: 0.75 } }}>
              <PostDateLine post={post} locale={locale} />
            </Box>
            <Box>
              <Typography
                variant="h3"
                component={headingLevel}
                className="post-title"
                sx={{ fontSize: { xs: 22, md: 26 }, lineHeight: 1.2, letterSpacing: "-0.02em", transition: "color 160ms ease" }}
              >
                {post.title}
              </Typography>
              <Typography variant="body1" sx={{ mt: 1.25, color: "text.secondary", maxWidth: 640 }}>
                {post.excerpt}
              </Typography>
              <Box sx={{ mt: 2, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 2, flexWrap: "wrap" }}>
                <Tags tags={post.tags.slice(0, 4)} />
                <Typography
                  variant="body2"
                  sx={{ display: "flex", alignItems: "center", gap: 0.75, color: "text.primary", fontWeight: 500, marginInlineStart: "auto" }}
                >
                  {t("blog.readMore")}
                  <ArrowForward className="post-arrow" sx={[{ fontSize: 16, transition: "transform 160ms ease" }, flipInRtl]} />
                </Typography>
              </Box>
            </Box>
          </Box>
        </Box>
      ))}
    </Box>
  );
};

export default PostList;
