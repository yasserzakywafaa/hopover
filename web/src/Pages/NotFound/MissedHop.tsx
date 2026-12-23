import { Box } from "@mui/material";

import { red } from "src/application/shared/themes";

/** The Hopover mark (Logo.tsx) with the new store missing: the hop lands on an empty, dashed plot. */
const MissedHop = () => (
  <Box
    component="svg"
    viewBox="0 0 32 32"
    aria-hidden
    focusable="false"
    sx={{ width: { xs: 200, md: 300 }, height: "auto", color: "text.primary" }}
  >
    <path
      d="M7 20 C 8 6, 24 6, 25 20"
      fill="none"
      stroke={red}
      strokeWidth="1.5"
      strokeDasharray="2.4 1.8"
    />
    <rect x="2.75" y="20.75" width="8.5" height="8.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
    <rect
      x="20.75"
      y="20.75"
      width="8.5"
      height="8.5"
      fill="none"
      stroke="var(--label)"
      strokeWidth="0.6"
      strokeDasharray="1.4 1.1"
    />
  </Box>
);

export default MissedHop;
