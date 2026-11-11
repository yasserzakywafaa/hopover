import {
  Box,
  Chip,
  Skeleton,
  Stack,
  Typography,
  useTheme,
} from "@mui/material";
import {
  TrendingDown as TrendingDownIcon,
  TrendingUp as TrendingUpIcon,
} from "@mui/icons-material";

export interface StatCardDelta {
  direction: "up" | "down";
  label: string;
}

export interface StatCardProps {
  icon?: React.ReactNode;
  label: string;
  /** Already formatted by the caller — locale digits are its decision. */
  value: React.ReactNode;
  caption?: string;
  /** Breakdowns that read better than a sparkline on a small dataset. */
  chips?: string[];
  delta?: StatCardDelta;
  /** Cumulative values. Hidden below three points, where it reads as a bug. */
  sparkline?: number[];
  onClick?: () => void;
  isLoading?: boolean;
}

/**
 * The dashboard's number tile.
 *
 * Built on Box rather than Card deliberately: the theme overrides MuiCard with
 * `backgroundColor: transparent`, so a Card here would render as an invisible
 * box on the dashboard's dark background — which is what the old overview did.
 */
const StatCard = (props: StatCardProps) => {
  const theme = useTheme();
  const {
    icon,
    label,
    value,
    caption,
    chips,
    delta,
    onClick,
    isLoading,
  } = props;

  return (
    <Box
      onClick={onClick}
      sx={{
        p: 2.5,
        height: "100%",
        border: "1px solid",
        borderColor: "divider",
        borderRadius: 2,
        bgcolor: "background.paper",
        display: "flex",
        flexDirection: "column",
        gap: 1,
        transition: theme.transitions.create([
          "border-color",
          "background-color",
        ]),
        ...(onClick && {
          cursor: "pointer",
          "&:hover": { borderColor: "primary.main" },
        }),
      }}
    >
      <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
        {icon && (
          <Box sx={{ display: "flex", color: "primary.main" }}>{icon}</Box>
        )}
        <Typography variant="body2" sx={{ color: "text.secondary" }}>
          {label}
        </Typography>
      </Stack>

      {isLoading ? (
        <Skeleton variant="rounded" width="60%" height={48} />
      ) : (
        <Typography
          variant="h3"
          sx={{ fontWeight: 700, color: "primary.main", lineHeight: 1.1 }}
        >
          {value}
        </Typography>
      )}

      {caption && !isLoading && (
        <Typography variant="body2" sx={{ color: "text.secondary" }}>
          {caption}
        </Typography>
      )}

      {!!chips?.length && !isLoading && (
        <Stack direction="row" spacing={0.5} sx={{ flexWrap: "wrap" }}>
          {chips.map((chipLabel) => (
            <Chip key={chipLabel} label={chipLabel} size="small" />
          ))}
        </Stack>
      )}

      {delta && !isLoading && (
        <Stack
          direction="row"
          spacing={0.5}
          sx={{
            alignItems: "center",
            color: delta.direction === "up" ? "success.main" : "text.secondary",
          }}
        >
          {delta.direction === "up" ? (
            <TrendingUpIcon fontSize="small" />
          ) : (
            <TrendingDownIcon fontSize="small" />
          )}
          <Typography variant="caption">{delta.label}</Typography>
        </Stack>
      )}


    </Box>
  );
};

export default StatCard;
