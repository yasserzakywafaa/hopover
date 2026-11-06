import { Box, ButtonBase, Skeleton, Typography } from "@mui/material";

import END_POINTS from "src/application/shared/endpoints";
import { useState } from "react";
import { useTranslation } from "react-i18next";

/** Browser-chrome frame around a screenshot. */
const BrowserFrame = ({
  src,
  alt,
  host,
}: {
  src: string;
  alt: string;
  host: string;
}) => {
  const [loaded, setLoaded] = useState(false);
  return (
    <Box
      sx={{
        border: "1px solid var(--line)",
        bgcolor: "var(--surface-raised)",
        minWidth: 0,
      }}
    >
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 1,
          px: 1.5,
          height: 30,
          borderBottom: "1px solid var(--line)",
        }}
      >
        {[0, 1, 2].map((i) => (
          <Box
            key={i}
            sx={{ width: 8, height: 8, border: "1px solid var(--line)" }}
          />
        ))}
        <Typography
          variant="label"
          sx={{
            ml: 1,
            fontSize: 10,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {host}
        </Typography>
      </Box>
      <Box
        sx={{
          position: "relative",
          aspectRatio: "16 / 11",
          overflow: "hidden",
        }}
      >
        {!loaded && (
          <Skeleton
            variant="rectangular"
            sx={{ position: "absolute", inset: 0, height: "100%" }}
          />
        )}
        <Box
          component="img"
          src={src}
          alt={alt}
          onLoad={() => setLoaded(true)}
          loading="lazy"
          sx={{ width: "100%", display: "block" }}
        />
      </Box>
    </Box>
  );
};

/** Phone frame around the mobile screenshot. */
const PhoneFrame = ({ src, alt }: { src: string; alt: string }) => {
  const [loaded, setLoaded] = useState(false);
  return (
    <Box
      sx={{
        border: "1px solid var(--line)",
        p: 0.75,
        pt: 2,
        pb: 2,
        bgcolor: "var(--surface-raised)",
        width: 170,
        flexShrink: 0,
      }}
    >
      <Box
        sx={{
          position: "relative",
          aspectRatio: "9 / 19",
          overflow: "hidden",
          border: "1px solid var(--line)",
        }}
      >
        {!loaded && (
          <Skeleton
            variant="rectangular"
            sx={{ position: "absolute", inset: 0, height: "100%" }}
          />
        )}
        <Box
          component="img"
          src={src}
          alt={alt}
          onLoad={() => setLoaded(true)}
          loading="lazy"
          sx={{ width: "100%", display: "block" }}
        />
      </Box>
    </Box>
  );
};

/** "Your store today": the Designer's screenshots of the merchant's own site. */
const StoreScreens = ({
  token,
  screens,
  host,
}: {
  token: string;
  screens: string[];
  host: string;
}) => {
  const { t } = useTranslation("page");
  const [role, setRole] = useState(screens[0]);
  const current = screens.includes(role) ? role : screens[0];
  const label = (r: string) => t(`move.pages.${r}`, r);

  return (
    <Box component="section" sx={{ borderBottom: "1px solid var(--line)" }}>
      <Box
        sx={{
          p: "var(--pad)",
          pb: 3,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-end",
          gap: 2,
          flexWrap: "wrap",
        }}
      >
        <Box>
          <Typography variant="label" component="p" sx={{ mb: 1.5 }}>
            {t("move.screens.label")}
          </Typography>
          <Typography variant="h3" component="h2">
            {t("move.screens.title")}
          </Typography>
          <Typography variant="body2" sx={{ mt: 1, maxWidth: 560 }}>
            {t("move.screens.body")}
          </Typography>
        </Box>
        <Box
          role="tablist"
          sx={{ display: "flex", border: "1px solid var(--line)" }}
        >
          {screens.map((r, i) => (
            <ButtonBase
              key={r}
              role="tab"
              aria-selected={r === current}
              onClick={() => setRole(r)}
              sx={{
                px: 2,
                py: 1,
                borderLeft: i ? "1px solid var(--line)" : "none",
                bgcolor: r === current ? "text.primary" : "transparent",
                color: r === current ? "background.default" : "text.secondary",
                fontFamily: "'Geist Mono', monospace",
                fontSize: 11,
                letterSpacing: "1.4px",
                textTransform: "uppercase",
              }}
            >
              {label(r)}
            </ButtonBase>
          ))}
        </Box>
      </Box>
      <Box
        sx={{
          px: "var(--pad)",
          pb: "var(--pad)",
          display: "flex",
          gap: 3,
          alignItems: "flex-start",
        }}
      >
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <BrowserFrame
            key={`${current}-d`}
            src={END_POINTS.MOVES.SCREEN(token, current, "desktop")}
            alt={label(current)}
            host={host}
          />
        </Box>
        <Box sx={{ display: { xs: "none", sm: "block" } }}>
          <PhoneFrame
            key={`${current}-m`}
            src={END_POINTS.MOVES.SCREEN(token, current, "mobile")}
            alt={label(current)}
          />
        </Box>
      </Box>
    </Box>
  );
};

export default StoreScreens;
