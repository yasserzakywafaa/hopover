import { Box, Button, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { routes } from "src/application/routes";

/** Signed in, but not an admin. Merchants never land here. */
const UnauthorizedPage = () => {
  const { t } = useTranslation("auth");
  const navigate = useNavigate();
  return (
    <Box sx={{ minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 2 }}>
      <Typography variant="h5">{t("noAccess")}</Typography>
      <Button variant="outlined" onClick={() => navigate(routes.auth.login)}>{t("loginHeading")}</Button>
    </Box>
  );
};

export default UnauthorizedPage;
