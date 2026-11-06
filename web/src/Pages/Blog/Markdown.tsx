import { Box, IconButton, Tooltip, Typography } from "@mui/material";
import { CheckOutlined, ContentCopyOutlined } from "@mui/icons-material";
import { ReactNode, isValidElement, useState } from "react";
import { oneDark, oneLight } from "react-syntax-highlighter/dist/esm/styles/prism";

import type { Components } from "react-markdown";
import { PrismLight as SyntaxHighlighter } from "react-syntax-highlighter";
import ReactMarkdown from "react-markdown";
import bash from "react-syntax-highlighter/dist/esm/languages/prism/bash";
import css from "react-syntax-highlighter/dist/esm/languages/prism/css";
import javascript from "react-syntax-highlighter/dist/esm/languages/prism/javascript";
import json from "react-syntax-highlighter/dist/esm/languages/prism/json";
import jsx from "react-syntax-highlighter/dist/esm/languages/prism/jsx";
import markup from "react-syntax-highlighter/dist/esm/languages/prism/markup";
import python from "react-syntax-highlighter/dist/esm/languages/prism/python";
import remarkGfm from "remark-gfm";
import tsx from "react-syntax-highlighter/dist/esm/languages/prism/tsx";
import typescript from "react-syntax-highlighter/dist/esm/languages/prism/typescript";
import yaml from "react-syntax-highlighter/dist/esm/languages/prism/yaml";
import { fontMono, labelSx } from "./BlogTheme";
import { useTheme } from "@mui/material/styles";
import { useTranslation } from "react-i18next";

const LANGUAGES = { bash, css, javascript, json, jsx, markup, python, tsx, typescript, yaml };
Object.entries(LANGUAGES).forEach(([name, grammar]) => SyntaxHighlighter.registerLanguage(name, grammar));
const ALIASES: Record<string, string> = {
  sh: "bash",
  shell: "bash",
  zsh: "bash",
  console: "bash",
  js: "javascript",
  ts: "typescript",
  html: "markup",
  xml: "markup",
  svg: "markup",
  liquid: "markup",
  yml: "yaml",
  py: "python",
};

/** Plain text of rendered children, for heading ids and the copy button. */
export const textOf = (node: ReactNode): string => {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children);
  return "";
};

export const headingId = (text: string) =>
  text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "section";

const CodeBlock = ({ language, code }: { language?: string; code: string }) => {
  const { t } = useTranslation("page");
  const theme = useTheme();
  const [copied, setCopied] = useState(false);
  const lang = language ? (ALIASES[language] ?? language) : undefined;
  const known = lang && lang in LANGUAGES;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard blocked: nothing to do */
    }
  };

  return (
    <Box component="figure" sx={{ m: 0, my: 3.5, border: "1px solid var(--line)", bgcolor: "var(--surface-panel)" }}>
      <Box
        component="figcaption"
        sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", px: 2, minHeight: 40, borderBottom: "1px solid var(--line)" }}
      >
        <Typography sx={labelSx}>{language || t("blog.code")}</Typography>
        <Tooltip title={copied ? t("blog.copied") : t("blog.copy")}>
          <IconButton size="small" onClick={copy} aria-label={t("blog.copy")} sx={{ borderRadius: 0, marginInlineEnd: -1 }}>
            {copied ? <CheckOutlined fontSize="inherit" /> : <ContentCopyOutlined fontSize="inherit" />}
          </IconButton>
        </Tooltip>
      </Box>
      {known ? (
        <SyntaxHighlighter
          language={lang}
          style={theme.palette.mode === "dark" ? oneDark : oneLight}
          customStyle={{ margin: 0, padding: "18px 20px", background: "transparent", fontSize: 14, lineHeight: 1.65 }}
          codeTagProps={{ style: { fontFamily: fontMono, background: "transparent" } }}
        >
          {code}
        </SyntaxHighlighter>
      ) : (
        <Box component="pre" sx={{ m: 0, p: "18px 20px", overflowX: "auto", fontFamily: fontMono, fontSize: 14, lineHeight: 1.65, color: "text.primary" }}>
          <code>{code}</code>
        </Box>
      )}
    </Box>
  );
};

const Heading = ({ level, children }: { level: 2 | 3 | 4; children: ReactNode }) => (
  <Typography
    variant={level === 2 ? "h2" : level === 3 ? "h3" : "h4"}
    component={`h${level}`}
    id={headingId(textOf(children))}
    sx={{
      mt: level === 2 ? 6 : 4.5,
      mb: 2,
      scrollMarginTop: "calc(var(--header-h) + 24px)",
      ...(level === 2 && { fontSize: "clamp(24px, 2.4vw, 30px)" }),
      ...(level === 3 && { fontSize: 21 }),
    }}
  >
    {children}
  </Typography>
);

const isExternal = (href?: string) => !!href && /^https?:\/\//i.test(href) && !/^https?:\/\/(www\.)?hopover\.net/i.test(href);

const components: Components = {
  // The page title is the only h1: a Markdown "#" becomes a section heading.
  h1: ({ children }) => <Heading level={2}>{children}</Heading>,
  h2: ({ children }) => <Heading level={2}>{children}</Heading>,
  h3: ({ children }) => <Heading level={3}>{children}</Heading>,
  h4: ({ children }) => <Heading level={4}>{children}</Heading>,
  h5: ({ children }) => <Heading level={4}>{children}</Heading>,
  h6: ({ children }) => <Heading level={4}>{children}</Heading>,
  p: ({ children }) => (
    <Typography component="p" sx={{ fontSize: { xs: 17, md: 18 }, lineHeight: 1.75, my: 2.25 }}>
      {children}
    </Typography>
  ),
  a: ({ href, children }) => (
    <Box
      component="a"
      href={href}
      {...(isExternal(href) && { target: "_blank", rel: "noopener noreferrer nofollow" })}
      sx={{
        color: "text.primary",
        textDecoration: "underline",
        textDecorationColor: "var(--red)",
        textDecorationThickness: "1.5px",
        textUnderlineOffset: "3px",
        "&:hover": { color: "var(--red)" },
      }}
    >
      {children}
    </Box>
  ),
  strong: ({ children }) => (
    <Box component="strong" sx={{ fontWeight: 600, color: "text.primary" }}>
      {children}
    </Box>
  ),
  ul: ({ children, className }) => (
    <Box
      component="ul"
      sx={{
        my: 2.25,
        paddingInlineStart: className?.includes("contains-task-list") ? 0 : 3,
        listStyle: className?.includes("contains-task-list") ? "none" : undefined,
        "& li::marker": { color: "var(--red)" },
      }}
    >
      {children}
    </Box>
  ),
  ol: ({ children, start }) => (
    <Box
      component="ol"
      start={start}
      sx={{ my: 2.25, paddingInlineStart: 3.5, "& li::marker": { color: "text.secondary", fontFamily: fontMono, fontSize: "0.9em" } }}
    >
      {children}
    </Box>
  ),
  li: ({ children, className }) => (
    <Box
      component="li"
      sx={{
        fontSize: { xs: 17, md: 18 },
        lineHeight: 1.7,
        my: 0.75,
        paddingInlineStart: 0.5,
        "& > p": { my: 0.5 },
        ...(className?.includes("task-list-item") && { display: "flex", alignItems: "baseline", gap: 1.25, paddingInlineStart: 0 }),
      }}
    >
      {children}
    </Box>
  ),
  input: ({ checked }) => (
    <Box
      component="span"
      role="img"
      aria-label={checked ? "done" : "not done"}
      sx={{
        flexShrink: 0,
        width: 16,
        height: 16,
        border: "1px solid",
        borderColor: checked ? "var(--red)" : "var(--line)",
        bgcolor: checked ? "var(--red)" : "transparent",
        color: "#fff",
        fontSize: 12,
        lineHeight: "14px",
        textAlign: "center",
        transform: "translateY(2px)",
      }}
    >
      {checked ? "✓" : ""}
    </Box>
  ),
  blockquote: ({ children }) => (
    <Box
      component="blockquote"
      sx={{
        m: 0,
        my: 3.5,
        paddingInlineStart: 3,
        py: 0.5,
        borderInlineStart: "3px solid var(--red)",
        "& p": { fontSize: { xs: 19, md: 21 }, lineHeight: 1.55, color: "text.primary", fontWeight: 500, letterSpacing: "-0.01em" },
      }}
    >
      {children}
    </Box>
  ),
  hr: () => <Box component="hr" sx={{ border: 0, borderTop: "1px solid var(--line)", my: 5 }} />,
  img: ({ src, alt }) => (
    <Box component="figure" sx={{ m: 0, my: 3.5 }}>
      <Box
        component="img"
        src={typeof src === "string" ? src : undefined}
        alt={alt ?? ""}
        loading="lazy"
        sx={{ width: "100%", height: "auto", border: "1px solid var(--line)" }}
      />
      {alt && (
        <Typography component="figcaption" variant="body2" sx={{ mt: 1, color: "text.secondary" }}>
          {alt}
        </Typography>
      )}
    </Box>
  ),
  table: ({ children }) => (
    <Box sx={{ my: 3.5, overflowX: "auto", border: "1px solid var(--line)" }}>
      <Box
        component="table"
        sx={{
          width: "100%",
          borderCollapse: "collapse",
          fontSize: 15,
          lineHeight: 1.5,
          "& th, & td": { px: 2, py: 1.5, textAlign: "start", verticalAlign: "top", borderBottom: "1px solid var(--line)" },
          "& th + th, & td + td": { borderInlineStart: "1px solid var(--line)" },
          "& tbody tr:last-of-type td": { borderBottom: 0 },
          "& th": {
            fontFamily: fontMono,
            fontSize: 12,
            fontWeight: 400,
            letterSpacing: "0.06em",
            textTransform: "uppercase",
            color: "text.secondary",
            bgcolor: "var(--surface-panel)",
            whiteSpace: "nowrap",
          },
          "& td": { color: "text.primary", minWidth: 120 },
        }}
      >
        {children}
      </Box>
    </Box>
  ),
  del: ({ children }) => (
    <Box component="del" sx={{ color: "text.secondary" }}>
      {children}
    </Box>
  ),
  pre: ({ children }) => {
    // A fenced block: <pre><code class="language-x">…</code></pre>.
    const code = isValidElement<{ className?: string; children?: ReactNode }>(children) ? children : undefined;
    const language = code?.props.className?.match(/language-([\w+-]+)/)?.[1];
    return <CodeBlock language={language} code={textOf(code?.props.children ?? children).replace(/\n$/, "")} />;
  },
  code: ({ children }) => (
    <Box
      component="code"
      sx={{
        fontFamily: fontMono,
        fontSize: "0.86em",
        px: 0.75,
        py: 0.25,
        bgcolor: "var(--surface-panel)",
        border: "1px solid var(--line)",
        color: "text.primary",
        wordBreak: "break-word",
      }}
    >
      {children}
    </Box>
  ),
};

/**
 * Renders an AI-written Markdown post: GitHub Markdown (tables, task lists,
 * strikethrough, autolinks), code with highlighting, quotes. Raw HTML is dropped
 * and unsafe link protocols are removed (react-markdown's default URL filter).
 */
const Markdown = ({ children }: { children: string }) => (
  <Box sx={{ color: "text.primary", "& > :first-of-type": { mt: 0 }, overflowWrap: "break-word" }}>
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={components} skipHtml>
      {children}
    </ReactMarkdown>
  </Box>
);

export default Markdown;
