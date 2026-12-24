import { Box } from "@mui/material";
import { MorphNameLink, MorphNameLinkProps } from "@yasserzakywafaa/client-core/web/motion/grid";

/** A record's name in a grid. It opens the record's page itself, so the row's own click must not open it again. */
const NameLink = (props: MorphNameLinkProps) => (
  <Box component="span" onClick={(event) => event.stopPropagation()} sx={{ display: "contents" }}>
    <MorphNameLink {...props} />
  </Box>
);

export default NameLink;
