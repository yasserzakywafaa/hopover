import {
  ArrowOutward,
  Check,
  ContentCopy,
  InfoOutlined,
  LockOutlined,
  PaymentsOutlined,
  ScheduleOutlined,
  VisibilityOffOutlined,
} from "@mui/icons-material";
import { Box, Button, Typography } from "@mui/material";
import { MoveSummary, PublicMove } from "src/shared/types/move";

import { moveRef, trackEvent } from "src/shared/utils/ga4";
import { useMoveStatusContext } from "../store/Provider";
import { useState } from "react";
import { useTranslation } from "react-i18next";

/** Calm panel when a step waits for a person: not an error the merchant caused. */
export const NeedsPersonPanel = () => {
  const { t } = useTranslation("page");
  return (
    <Box
      component="section"
      sx={{
        p: "var(--pad)",
        borderBottom: "1px solid var(--line)",
        bgcolor: "var(--surface-panel)",
        display: "flex",
        gap: 2.5,
      }}
    >
      <Box
        sx={{
          width: 4,
          alignSelf: "stretch",
          bgcolor: "var(--red)",
          flexShrink: 0,
        }}
      />
      <Box>
        <Typography variant="label" component="p" sx={{ mb: 1 }}>
          {t("move.waiting.label")}
        </Typography>
        <Typography variant="h4" component="h2">
          {t("move.waiting.title")}
        </Typography>
        <Typography variant="body2" sx={{ mt: 1, maxWidth: 620 }}>
          {t("move.waiting.body")}
        </Typography>
      </Box>
    </Box>
  );
};

/** Out-of-scope items in plain words (neutral, not red). */
export const MoveNotes = ({
  notes,
}: {
  notes: NonNullable<MoveSummary["notes"]>;
}) => {
  const { t } = useTranslation("page");
  if (!notes.length) return null;
  return (
    <Box
      component="section"
      sx={{ p: "var(--pad)", borderBottom: "1px solid var(--line)" }}
    >
      <Typography variant="label" component="p" sx={{ mb: 2 }}>
        {t("move.notes.label")}
      </Typography>
      <Box
        component="ul"
        sx={{ m: 0, p: 0, listStyle: "none", display: "grid", gap: 1.25 }}
      >
        {notes.map((note) => (
          <Typography
            component="li"
            variant="body2"
            key={note.code}
            sx={{ display: "flex", gap: 1.25, alignItems: "flex-start" }}
          >
            <InfoOutlined
              sx={{ fontSize: 18, mt: "2px", color: "text.secondary" }}
            />
            {t(`move.notes.codes.${note.code}`, note.detail)}
          </Typography>
        ))}
      </Box>
    </Box>
  );
};

/** Preview ready: link and password, shown as a card beside the progress in the header. */
export const PreviewReadyPanel = ({
  preview,
  filling,
  token,
}: {
  preview: NonNullable<PublicMove["preview"]>;
  filling?: boolean;
  token: string;
}) => {
  const { t } = useTranslation("page");
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(preview.password);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked (permissions, insecure context): the password stays visible to copy by hand.
    }
  };

  return (
    <Box
      component="section"
      aria-labelledby="preview-ready-title"
      sx={{
        p: { xs: 2.5, md: 3 },
        bgcolor: "var(--block-bg)",
        color: "var(--block-fg)",
        display: "grid",
        gap: 2,
        alignSelf: "stretch",
        alignContent: "center",
      }}
    >
      <Box>
        <Typography
          id="preview-ready-title"
          variant="h4"
          component="h2"
          sx={{ color: "inherit" }}
        >
          {t(filling ? "move.previewFilling" : "move.previewReady")}
        </Typography>
        <Typography
          variant="body2"
          sx={{ mt: 0.5, color: "inherit", opacity: 0.75 }}
        >
          {t("move.previewHint")}
        </Typography>
      </Box>
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 1,
          px: 1.5,
          py: 1,
          border: "1px solid",
          borderColor: "currentColor",
          opacity: 0.95,
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography
            variant="label"
            component="p"
            sx={{ color: "inherit", opacity: 0.7 }}
          >
            {t("move.previewPassword")}
          </Typography>
          <Box
            component="code"
            sx={{
              fontFamily: "'Geist Mono', monospace",
              fontWeight: 600,
              fontSize: 16,
              overflowWrap: "anywhere",
            }}
          >
            {preview.password}
          </Box>
        </Box>
        <Button
          size="small"
          onClick={copy}
          startIcon={copied ? <Check /> : <ContentCopy />}
          sx={{ color: "inherit", flexShrink: 0 }}
          aria-live="polite"
        >
          {copied ? t("move.previewCopied") : t("move.previewCopy")}
        </Button>
      </Box>
      <Button
        color="primary"
        variant="contained"
        href={preview.url}
        target="_blank"
        rel="noopener"
        endIcon={<ArrowOutward />}
        onClick={() =>
          trackEvent("preview_open", {
            move_ref: moveRef(token),
            filling: Boolean(filling),
          })
        }
        sx={{ width: "100%", justifyContent: "space-between" }}
      >
        {t("move.previewOpen")}
      </Button>
    </Box>
  );
};

/** The preview's pool store went to another shop: one click builds it again (saved snapshot, a few minutes). */
export const PreviewReplacedPanel = ({ token }: { token: string }) => {
  const { t } = useTranslation("page");
  const {
    manager: { handleRebuildPreview },
  } = useMoveStatusContext();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const rebuild = async () => {
    setBusy(true);
    setFailed(false);
    trackEvent("preview_rebuild", { move_ref: moveRef(token) });
    const result = await handleRebuildPreview(token);
    setBusy(false);
    if (!result.ok) setFailed(true);
  };

  return (
    <Box
      component="section"
      sx={{
        p: "var(--pad)",
        borderBottom: "1px solid var(--line)",
        bgcolor: "var(--surface-panel)",
      }}
    >
      <Box
        sx={{
          display: "flex",
          flexWrap: "wrap",
          gap: 3,
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <Box sx={{ maxWidth: 620 }}>
          <Typography variant="label" component="p" sx={{ mb: 1 }}>
            {t("move.previewReplaced.label")}
          </Typography>
          <Typography variant="h4" component="h2">
            {t("move.previewReplaced.title")}
          </Typography>
          <Typography variant="body2" sx={{ mt: 1 }}>
            {t("move.previewReplaced.body")}
          </Typography>
          {failed && (
            <Typography
              variant="body2"
              role="alert"
              sx={{ mt: 1, color: "var(--red)" }}
            >
              {t("move.previewReplaced.error")}
            </Typography>
          )}
        </Box>
        <Button color="primary" onClick={rebuild} disabled={busy}>
          {t("move.previewReplaced.button")}
        </Button>
      </Box>
    </Box>
  );
};

/** What we promise, always visible. */
export const TrustStrip = () => {
  const { t } = useTranslation("page");
  const items = [
    { icon: <VisibilityOffOutlined />, key: "readOnly" },
    { icon: <LockOutlined />, key: "private" },
    { icon: <ScheduleOutlined />, key: "deleted" },
    { icon: <PaymentsOutlined />, key: "pay" },
  ];
  return (
    <Box
      component="section"
      sx={{
        display: "grid",
        gridTemplateColumns: { xs: "1fr 1fr", md: "repeat(4, 1fr)" },
      }}
    >
      {items.map((item, index) => (
        <Box
          key={item.key}
          sx={{
            p: "var(--pad-cell)",
            borderLeft: {
              xs: index % 2 ? "1px solid var(--line)" : "none",
              md: index ? "1px solid var(--line)" : "none",
            },
            borderTop: {
              xs: index > 1 ? "1px solid var(--line)" : "none",
              md: "none",
            },
            display: "flex",
            gap: 1.5,
            alignItems: "flex-start",
            "& svg": { fontSize: 20, color: "var(--red)", mt: "2px" },
          }}
        >
          {item.icon}
          <Box>
            <Typography
              variant="body2"
              sx={{ color: "text.primary", fontWeight: 500 }}
            >
              {t(`move.trust.${item.key}.title`)}
            </Typography>
            <Typography variant="body2" sx={{ fontSize: 13 }}>
              {t(`move.trust.${item.key}.body`)}
            </Typography>
          </Box>
        </Box>
      ))}
    </Box>
  );
};
