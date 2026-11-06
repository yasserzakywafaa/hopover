import { Box, Typography } from "@mui/material";
import { StepMarker, StepState } from "./ui";

interface ChecklistStepProps {
  index: number;
  state: StepState;
  title: string;
  /** Small mono tag next to the title, e.g. "Recommended". */
  tag?: string;
  body?: string;
  children?: React.ReactNode;
}

/** One row of the numbered checklist: marker, title, short body, then the step's controls. */
const ChecklistStep = ({
  index,
  state,
  title,
  tag,
  body,
  children,
}: ChecklistStepProps) => (
  <Box
    component="li"
    aria-current={state === "next" ? "step" : undefined}
    sx={{
      p: "var(--pad-cell)",
      borderTop: "1px solid var(--line)",
      display: "grid",
      gridTemplateColumns: "32px minmax(0, 1fr)",
      columnGap: { xs: 2, md: 3 },
      ...(state === "next" && { boxShadow: "inset 3px 0 0 var(--red)" }),
    }}
  >
    <StepMarker state={state} index={index} />
    <Box sx={{ minWidth: 0 }}>
      <Box
        sx={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "baseline",
          columnGap: 1.5,
          rowGap: 0.5,
          minHeight: 32,
          alignContent: "center",
        }}
      >
        <Typography variant="h5" component="h3" sx={{ fontSize: 17 }}>
          {title}
        </Typography>
        {tag && (
          <Typography
            variant="label"
            sx={{
              fontSize: 11,
              color: state === "done" ? undefined : "var(--red)",
            }}
          >
            {tag}
          </Typography>
        )}
      </Box>
      {body && (
        <Typography variant="body2" sx={{ mt: 0.5, maxWidth: 620 }}>
          {body}
        </Typography>
      )}
      {children && <Box sx={{ mt: 2.5 }}>{children}</Box>}
    </Box>
  </Box>
);

export default ChecklistStep;
