import { Box, Typography } from "@mui/material";

import { BlogPostSummary, formatDate } from "./blogData";
import { labelSx } from "./BlogTheme";
import { useTranslation } from "react-i18next";

/** The date, then the reading time under it, in mono labels. */
export const PostDateLine = ({ post, locale }: { post: BlogPostSummary; locale: string }) => {
  const { t } = useTranslation("page");
  return (
    <Box sx={{ display: "flex", flexDirection: { xs: "row", md: "column" }, gap: { xs: 1.5, md: 0.5 }, flexWrap: "wrap" }}>
      <Typography component="time" dateTime={post.publishedAt} sx={{ ...labelSx, color: "text.primary" }}>
        {formatDate(post.publishedAt, locale)}
      </Typography>
      <Typography sx={labelSx} component="span">
        {t("blog.minRead", { count: post.readingMinutes })}
      </Typography>
    </Box>
  );
};

/** A square red mark with the author's initials. */
export const AuthorMark = ({ name, size = 40 }: { name: string; size?: number }) => (
  <Box
    aria-hidden
    sx={{
      width: size,
      height: size,
      flexShrink: 0,
      display: "grid",
      placeItems: "center",
      bgcolor: "var(--red)",
      color: "#fff",
      fontSize: size * 0.38,
      fontWeight: 600,
      letterSpacing: "0.02em",
    }}
  >
    {name
      .split(/\s+/)
      .map((part) => part[0])
      .join("")
      .slice(0, 2)
      .toUpperCase()}
  </Box>
);

export const Tags = ({ tags }: { tags: string[] }) =>
  tags.length ? (
    <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, display: "flex", flexWrap: "wrap", gap: 1 }}>
      {tags.map((tag) => (
        <Typography key={tag} component="li" sx={{ ...labelSx, px: 1, py: 0.25, border: "1px solid var(--line)", fontSize: 11, color: "text.secondary" }}>
          {tag}
        </Typography>
      ))}
    </Box>
  ) : null;
