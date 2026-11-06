import { Box, ButtonBase, Typography } from "@mui/material";
import { useRef, useState } from "react";

import END_POINTS from "src/application/shared/endpoints";
import { useTranslation } from "react-i18next";

type Device = "desktop" | "mobile";

const Toggle = <T extends string>({
  items,
  value,
  onChange,
  label,
}: {
  items: T[];
  value: T;
  onChange: (v: T) => void;
  label: (v: T) => string;
}) => (
  <Box role="tablist" sx={{ display: "flex", border: "1px solid var(--line)" }}>
    {items.map((item, i) => (
      <ButtonBase
        key={item}
        role="tab"
        aria-selected={item === value}
        onClick={() => onChange(item)}
        sx={{
          px: 1.75,
          py: 1,
          borderLeft: i ? "1px solid var(--line)" : "none",
          bgcolor: item === value ? "text.primary" : "transparent",
          color: item === value ? "background.default" : "text.secondary",
          fontFamily: "'Geist Mono', monospace",
          fontSize: 11,
          letterSpacing: "1.4px",
          textTransform: "uppercase",
        }}
      >
        {label(item)}
      </ButtonBase>
    ))}
  </Box>
);

const Tag = ({
  children,
  side,
}: {
  children: React.ReactNode;
  side: "left" | "right";
}) => (
  <Typography
    component="span"
    sx={{
      position: "absolute",
      top: 12,
      [side]: 12,
      zIndex: 2,
      px: 1,
      py: 0.5,
      bgcolor: side === "left" ? "rgba(18,18,18,.85)" : "var(--red)",
      color: "#FAFAF8",
      fontFamily: "'Geist Mono', monospace",
      fontSize: 10,
      letterSpacing: "1.4px",
      textTransform: "uppercase",
      pointerEvents: "none",
    }}
  >
    {children}
  </Typography>
);

/**
 * Before/after: the merchant's Squarespace page under the Shopify preview,
 * split by a draggable handle (a range input underneath, so keyboard and
 * screen readers work too).
 */
const BeforeAfter = ({ token, roles }: { token: string; roles: string[] }) => {
  const { t } = useTranslation("page");
  const [role, setRole] = useState(roles[0]);
  const [device, setDevice] = useState<Device>("desktop");
  const [split, setSplit] = useState(50);
  const frame = useRef<HTMLDivElement>(null);
  const current = roles.includes(role) ? role : roles[0];

  const moveTo = (clientX: number) => {
    const rect = frame.current?.getBoundingClientRect();
    if (!rect) return;
    setSplit(
      Math.min(100, Math.max(0, ((clientX - rect.left) / rect.width) * 100)),
    );
  };

  const before = END_POINTS.MOVES.SCREEN(token, current, device);
  const after = END_POINTS.MOVES.SCREEN(token, current, device, true);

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
          <Typography
            variant="label"
            component="p"
            sx={{ mb: 1.5, color: "var(--red)" }}
          >
            {t("move.compare.label")}
          </Typography>
          <Typography variant="h3" component="h2">
            {t("move.compare.title")}
          </Typography>
          <Typography variant="body2" sx={{ mt: 1, maxWidth: 560 }}>
            {t("move.compare.body")}
          </Typography>
        </Box>
        <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
          <Toggle
            items={roles}
            value={current}
            onChange={setRole}
            label={(r) => t(`move.pages.${r}`, r)}
          />
          <Toggle<Device>
            items={["desktop", "mobile"]}
            value={device}
            onChange={setDevice}
            label={(d) => t(`move.compare.${d}`)}
          />
        </Box>
      </Box>

      <Box
        sx={{
          px: "var(--pad)",
          pb: "var(--pad)",
          display: "flex",
          justifyContent: "center",
        }}
      >
        <Box
          ref={frame}
          onPointerDown={(e) => {
            (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
            moveTo(e.clientX);
          }}
          onPointerMove={(e) => e.buttons === 1 && moveTo(e.clientX)}
          sx={{
            position: "relative",
            width: "100%",
            maxWidth: device === "mobile" ? 360 : "none",
            aspectRatio: device === "mobile" ? "9 / 16" : "16 / 10",
            overflow: "hidden",
            border: "1px solid var(--line)",
            bgcolor: "var(--surface-raised)",
            cursor: "ew-resize",
            touchAction: "pan-y",
            userSelect: "none",
          }}
        >
          <Box
            component="img"
            src={after}
            alt={t("move.compare.after")}
            draggable={false}
            sx={{
              position: "absolute",
              inset: 0,
              width: "100%",
              display: "block",
            }}
          />
          <Box
            component="img"
            src={before}
            alt={t("move.compare.before")}
            draggable={false}
            sx={{
              position: "absolute",
              inset: 0,
              width: "100%",
              display: "block",
              clipPath: `inset(0 ${100 - split}% 0 0)`,
            }}
          />
          <Tag side="left">{t("move.compare.before")}</Tag>
          <Tag side="right">{t("move.compare.after")}</Tag>
          <Box
            sx={{
              position: "absolute",
              top: 0,
              bottom: 0,
              left: `${split}%`,
              width: 2,
              ml: "-1px",
              bgcolor: "#FAFAF8",
              zIndex: 3,
              pointerEvents: "none",
            }}
          >
            <Box
              sx={{
                position: "absolute",
                top: "50%",
                left: "50%",
                width: 40,
                height: 40,
                transform: "translate(-50%, -50%)",
                bgcolor: "var(--red)",
                color: "#FAFAF8",
                display: "grid",
                placeItems: "center",
                fontSize: 16,
                fontWeight: 700,
              }}
            >
              ↔
            </Box>
          </Box>
          <Box
            component="input"
            type="range"
            min={0}
            max={100}
            value={split}
            aria-label={t("move.compare.drag")}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
              setSplit(Number(e.target.value))
            }
            sx={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              opacity: 0,
              m: 0,
              cursor: "ew-resize",
              zIndex: 4,
            }}
          />
        </Box>
      </Box>
    </Box>
  );
};

export default BeforeAfter;
