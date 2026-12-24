import { Box, Button, Stack, Typography } from "@mui/material";

export interface PanelCardProps {
  title: React.ReactNode;
  helper?: string;
  icon?: React.ReactNode;
  /** Rendered in the header, typically a "view all" link. */
  action?: { label: string; onClick: () => void };
  /** When true the children are replaced by the empty state. */
  isEmpty?: boolean;
  emptyState?: {
    message: string;
    action?: { label: string; onClick: () => void };
  };
  children?: React.ReactNode;
}

/**
 * The dashboard's section shell. Box rather than Card for the same reason as
 * StatCard: the theme makes MuiCard transparent.
 */
const PanelCard = (props: PanelCardProps) => {
  const { title, helper, icon, action, isEmpty, emptyState, children } = props;

  return (
    <Box
      sx={{
        p: 3,
        height: "100%",
        border: "1px solid",
        borderColor: "divider",
        borderRadius: 2,
        bgcolor: "background.paper",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <Stack
        direction="row"
        spacing={2}
        sx={{
          alignItems: "flex-start",
          justifyContent: "space-between",
          mb: helper ? 0.5 : 2,
        }}
      >
        <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
          {icon && (
            <Box sx={{ display: "flex", color: "primary.main" }}>{icon}</Box>
          )}
          <Typography variant="h6">{title}</Typography>
        </Stack>
        {action && (
          <Button size="small" onClick={action.onClick}>
            {action.label}
          </Button>
        )}
      </Stack>

      {helper && (
        <Typography variant="body2" sx={{ color: "text.secondary", mb: 2 }}>
          {helper}
        </Typography>
      )}

      {isEmpty ? (
        <Stack
          spacing={1.5}
          sx={{
            alignItems: "center",
            justifyContent: "center",
            flexGrow: 1,
            py: 4,
            textAlign: "center",
          }}
        >
          <Typography variant="body2" sx={{ color: "text.secondary" }}>
            {emptyState?.message}
          </Typography>
          {emptyState?.action && (
            <Button
              variant="outlined"
              size="small"
              onClick={emptyState.action.onClick}
            >
              {emptyState.action.label}
            </Button>
          )}
        </Stack>
      ) : (
        <Box sx={{ flexGrow: 1 }}>{children}</Box>
      )}
    </Box>
  );
};

export default PanelCard;
