import * as React from "react";

import { Box, SxProps, Theme } from "@mui/material";

import { red } from "src/application/shared/themes";
import { routes } from "src/application/routes";
import { useLocalizedPath } from "@yasserzakywafaa/client-core/web/i18n";
import { useNavigate } from "react-router-dom";

export enum LogoComponentEnum {
  ANCHOR = "anchor",
  IMAGE = "image",
}

export type LogoVariant = "mark" | "full";

export interface LogoProps {
  variant?: LogoVariant;
  component?: LogoComponentEnum;
  /** Height of the mark in px; the wordmark scales with it. */
  size?: number;
  sx?: SxProps<Theme>;
  onClick?: () => void;
}

/**
 * The Hopover mark: the old store (outlined block) and the new store (solid
 * block), joined by one red arc: the hop. Square, flat and Swiss red, like
 * the Swissli brand board.
 */
export const LogoMark = ({ size = 28 }: { size?: number }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 32 32"
    role="img"
    aria-label="Hopover"
    style={{ flexShrink: 0 }}
  >
    <path
      d="M7 20 C 8 6, 24 6, 25 20"
      fill="none"
      stroke={red}
      strokeWidth="3"
      strokeLinecap="square"
    />
    <rect x="2.75" y="20.75" width="8.5" height="8.5" fill="none" stroke="currentColor" strokeWidth="2.5" />
    <rect x="20.5" y="19.5" width="11" height="11" fill="currentColor" />
  </svg>
);

const Logo = (props: LogoProps) => {
  const navigate = useNavigate();
  const localizedPath = useLocalizedPath();
  const {
    variant = "full",
    component = LogoComponentEnum.ANCHOR,
    size = 28,
    sx,
    onClick,
  } = props;

  const isAnchor = component === LogoComponentEnum.ANCHOR;

  const handleClick = (event: React.MouseEvent) => {
    if (onClick) {
      onClick();
      return;
    }
    if (isAnchor) {
      event.preventDefault();
      navigate(localizedPath(routes.features));
    }
  };

  return (
    <Box
      component={isAnchor ? "a" : "span"}
      href={isAnchor ? localizedPath(routes.features) : undefined}
      onClick={handleClick}
      aria-label="Hopover home"
      sx={{
        display: "inline-flex",
        alignItems: "center",
        gap: `${Math.round(size * 0.32)}px`,
        color: "text.primary",
        cursor: isAnchor || onClick ? "pointer" : "default",
        ...sx,
      }}
    >
      <LogoMark size={size} />
      {variant === "full" && (
        <Box
          component="span"
          sx={{
            fontWeight: 700,
            fontSize: `${Math.round(size * 0.78)}px`,
            letterSpacing: "-0.045em",
            lineHeight: 1,
          }}
        >
          hopover
        </Box>
      )}
    </Box>
  );
};

export default Logo;
