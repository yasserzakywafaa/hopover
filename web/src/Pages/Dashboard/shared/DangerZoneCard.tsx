import { Box, Typography } from "@mui/material";

const DangerZoneCard = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <Box sx={{ border: "1px solid", borderColor: "error.main", p: 2, display: "flex", flexDirection: "column", gap: 1.5 }}>
    <Typography color="error" variant="subtitle1">{title}</Typography>
    {children}
  </Box>
);

export default DangerZoneCard;
