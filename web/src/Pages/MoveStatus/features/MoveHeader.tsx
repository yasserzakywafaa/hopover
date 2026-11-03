import { Box, Typography } from "@mui/material";

import { PublicMove } from "src/shared/types/move";
import { Trans, useTranslation } from "react-i18next";

const host = (url: string) => url.replace(/^https?:\/\//, "").replace(/\/$/, "");

/** Live line under the bar: what the running step is doing right now. */
export const useActivity = (move: PublicMove): string => {
  const { t } = useTranslation("page");
  if (move.status === "preview_ready") return t("move.activity.ready");
  if (move.status === "moved") return t("move.activity.moved");
  if (move.status === "needs_person") return t("move.activity.waiting");
  if (move.status === "failed") return t("move.activity.failed");
  if (move.stalled) return t("move.activity.stalled");
  const running = move.steps.find((s) => s.status === "running");
  // Mover waiting for a free preview store (shown instead of a plain "queued").
  if (!running && move.steps.some((s) => s.status === "queued" && s.progress?.label === "waitingForStore")) return t("move.activity.waitingForStore");
  if (!running) return t("move.activity.queued");
  const label = running.progress?.label ?? "";
  const [code, detail] = label.split(":");
  if (running.name === "designer" && code === "capture") {
    return t("move.activity.capture", {
      page: t(`move.pages.${detail}`, detail),
      n: (running.progress?.done ?? 0) + 1,
      total: Math.max(1, (running.progress?.total ?? 3) - 2),
    });
  }
  if (code) {
    const key = detail ? `move.activity.${code}N` : `move.activity.${code}`;
    return t(key, { n: detail, defaultValue: t(`move.steps.${running.name}.title`) });
  }
  return t(`move.steps.${running.name}.title`);
};

/** Title by phase: the preview, then the move into the merchant's own store. */
const HeaderTitle = ({ move }: { move: PublicMove }) => {
  const { t } = useTranslation("page");
  const shop = move.target?.shop;
  const moved = move.status === "moved";
  if (move.phase !== "full") return <>{move.status === "preview_ready" ? t("move.titleReady") : t("move.title")}</>;
  if (!shop) return <>{moved ? t("move.full.titleMovedNoShop") : t("move.full.titleNoShop")}</>;
  // The domain goes on its own line in mono: a 27-character host can't wrap nicely at h1 size.
  return (
    <Trans
      t={t}
      i18nKey={moved ? "move.full.titleMoved" : "move.full.title"}
      values={{ shop }}
      components={{
        shop: (
          <Box
            component="span"
            sx={{ display: "block", mt: 1.5, fontFamily: "'Geist Mono', monospace", fontSize: "0.5em", fontWeight: 500, letterSpacing: "-0.02em", lineHeight: 1.2, overflowWrap: "anywhere" }}
          />
        ),
      }}
    />
  );
};

const ProgressBar = ({ percent, live }: { percent: number; live: boolean }) => (
  <Box
    role="progressbar"
    aria-valuemin={0}
    aria-valuemax={100}
    aria-valuenow={percent}
    sx={{ position: "relative", height: 6, bgcolor: "var(--line)", overflow: "hidden" }}
  >
    <Box
      sx={{
        position: "absolute",
        inset: 0,
        width: `${percent}%`,
        bgcolor: "var(--red)",
        transition: "width 900ms cubic-bezier(.2,.7,.2,1)",
        ...(live && {
          "&::after": {
            content: '""',
            position: "absolute",
            inset: 0,
            background: "linear-gradient(90deg, transparent, rgba(255,255,255,.35), transparent)",
            "@keyframes sweep": { from: { transform: "translateX(-100%)" }, to: { transform: "translateX(100%)" } },
            animation: "sweep 1.6s linear infinite",
            "@media (prefers-reduced-motion: reduce)": { animation: "none" },
          },
        }),
      }}
    />
  </Box>
);

/** Store identity + overall progress: the first thing the merchant sees. */
const MoveHeader = ({ move }: { move: PublicMove }) => {
  const { t } = useTranslation("page");
  const activity = useActivity(move);
  const site = move.summary?.site;
  const live = move.status === "running" || move.status === "moving";
  const full = move.phase === "full";
  const shop = move.target?.shop;
  const minutesAgo = Math.max(0, Math.round((Date.now() - new Date(move.createdAt).getTime()) / 60000));
  const icon = site?.faviconUrl ?? site?.logoUrl;

  return (
    <Box component="section" sx={{ borderBottom: "1px solid var(--line)" }}>
      <Box sx={{ p: "var(--pad)" }}>
        <Typography variant="label" component="p" sx={{ mb: 2 }}>
          {full ? t("move.full.label") : t("move.label")}
        </Typography>
        <Typography variant="h1" sx={{ maxWidth: 760, overflowWrap: "anywhere" }}>
          <HeaderTitle move={move} />
        </Typography>
        <Typography variant="body1" sx={{ mt: 2, maxWidth: 640 }}>
          {t("move.keepLink")}
        </Typography>

        <Box sx={{ mt: 4, display: "flex", alignItems: "center", gap: 2, flexWrap: "wrap" }}>
          <Box
            sx={{
              width: 48,
              height: 48,
              flexShrink: 0,
              border: "1px solid var(--line)",
              bgcolor: "#fff",
              display: "grid",
              placeItems: "center",
              overflow: "hidden",
            }}
          >
            {icon ? (
              <Box component="img" src={icon} alt="" sx={{ maxWidth: "80%", maxHeight: "80%", objectFit: "contain" }} />
            ) : (
              <Typography sx={{ color: "#121212", fontWeight: 700 }}>{(site?.title ?? host(move.sourceUrl))[0]?.toUpperCase()}</Typography>
            )}
          </Box>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="h5" component="p" sx={{ color: "text.primary" }}>
              {site?.title ?? host(move.sourceUrl)}
            </Typography>
            <Typography variant="body2">
              <Box component="span" sx={{ fontFamily: "'Geist Mono', monospace", color: "text.primary" }}>
                {host(move.sourceUrl)}
              </Box>
              {move.squarespaceVersion && ` · Squarespace ${move.squarespaceVersion}`}
              {" → "}
              {full && shop ? (
                <Box component="span" sx={{ fontFamily: "'Geist Mono', monospace", color: "text.primary", overflowWrap: "anywhere" }}>
                  {shop}
                </Box>
              ) : (
                "Shopify"
              )}
            </Typography>
          </Box>
        </Box>
      </Box>

      <Box sx={{ px: "var(--pad)", pb: "var(--pad)" }}>
        <Box sx={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 2, mb: 1.5 }}>
          <Typography
            sx={{ fontSize: { xs: 44, md: 64 }, lineHeight: 1, fontWeight: 700, letterSpacing: "-2px", color: "text.primary" }}
          >
            {move.percent}
            <Box component="span" sx={{ fontSize: "0.45em", color: "text.secondary", ml: 0.5 }}>
              %
            </Box>
          </Typography>
          <Typography variant="label" sx={{ textAlign: "right" }}>
            {t("move.startedAgo", { count: minutesAgo })}
            {move.minutesLeft !== undefined && ` · ${t("move.minutesLeft", { count: move.minutesLeft })}`}
          </Typography>
        </Box>
        <ProgressBar percent={move.percent} live={live} />
        <Typography variant="body2" aria-live="polite" sx={{ mt: 1.5, color: "text.primary", display: "flex", gap: 1, alignItems: "center" }}>
          {live && (
            <Box
              component="span"
              sx={{
                width: 8,
                height: 8,
                bgcolor: "var(--red)",
                flexShrink: 0,
                "@keyframes pulse": { "50%": { opacity: 0.25 } },
                animation: "pulse 1.2s ease-in-out infinite",
              }}
            />
          )}
          {activity}
        </Typography>
      </Box>
    </Box>
  );
};

export default MoveHeader;
