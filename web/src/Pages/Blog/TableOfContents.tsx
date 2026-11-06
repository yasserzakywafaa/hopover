import { Box, Typography } from "@mui/material";
import { RefObject, useEffect, useState } from "react";

import { labelSx } from "./BlogTheme";
import { useTranslation } from "react-i18next";

interface Entry {
  id: string;
  text: string;
  level: number;
}

/** Built from the rendered h2/h3s (ids made unique here), with the section in view highlighted. */
const TableOfContents = ({ articleRef, deps }: { articleRef: RefObject<HTMLElement | null>; deps: unknown }) => {
  const { t } = useTranslation("page");
  const [entries, setEntries] = useState<Entry[]>([]);
  const [active, setActive] = useState<string>();

  useEffect(() => {
    const headings = [...(articleRef.current?.querySelectorAll<HTMLElement>("h2[id], h3[id]") ?? [])];
    const seen = new Map<string, number>();
    for (const heading of headings) {
      const count = seen.get(heading.id) ?? 0;
      seen.set(heading.id, count + 1);
      if (count) heading.id = `${heading.id}-${count + 1}`;
    }
    setEntries(headings.map((heading) => ({ id: heading.id, text: heading.textContent ?? "", level: heading.tagName === "H2" ? 2 : 3 })));

    if (typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (items) => {
        const visible = items.filter((item) => item.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (visible) setActive(visible.target.id);
      },
      { rootMargin: "-80px 0px -65% 0px" },
    );
    headings.forEach((heading) => observer.observe(heading));
    return () => observer.disconnect();
  }, [articleRef, deps]);

  if (entries.filter((entry) => entry.level === 2).length < 2) return null;

  return (
    <Box component="nav" aria-label={t("blog.onThisPage")} sx={{ position: "sticky", top: "calc(var(--header-h) + 32px)" }}>
      <Typography component="p" sx={{ ...labelSx, mb: 2 }}>
        {t("blog.onThisPage")}
      </Typography>
      <Box component="ol" sx={{ listStyle: "none", m: 0, p: 0, borderInlineStart: "1px solid var(--line)" }}>
        {entries.map((entry) => (
          <Box component="li" key={entry.id}>
            <Box
              component="a"
              href={`#${entry.id}`}
              sx={{
                display: "block",
                py: 0.75,
                paddingInlineStart: entry.level === 3 ? 3.5 : 2,
                marginInlineStart: "-1px",
                borderInlineStart: "1px solid",
                borderColor: active === entry.id ? "var(--red)" : "transparent",
                fontSize: entry.level === 3 ? 13.5 : 14,
                lineHeight: 1.45,
                color: active === entry.id ? "text.primary" : "text.secondary",
                transition: "color 120ms ease, border-color 120ms ease",
                "&:hover": { color: "text.primary" },
              }}
            >
              {entry.text}
            </Box>
          </Box>
        ))}
      </Box>
    </Box>
  );
};

export default TableOfContents;
