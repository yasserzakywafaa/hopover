import { Box, Button, Link as MuiLink, Stack, Typography } from "@mui/material";
import { Google } from "@mui/icons-material";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";

import END_POINTS from "src/application/shared/endpoints";
import { Notification } from "src/components/shared/Notification/Notification";
import PhoneAuthForm from "./PhoneAuthForm";
import { routes } from "src/application/routes";
import { useApplicationContext } from "src/application/store/Provider";

const RegisterPage = () => {
  const { t } = useTranslation("auth");
  const navigate = useNavigate();
  const { store } = useApplicationContext();

  return (
    <Box sx={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", p: 3 }}>
      <Notification />
      <Stack spacing={2} sx={{ width: "100%", maxWidth: 420 }}>
        <Typography variant="h4">{t("registerHeading")}</Typography>
        <Button variant="contained" startIcon={<Google />} onClick={() => window.location.assign(END_POINTS.AUTH.GOOGLE)}>{t("google")}</Button>
        <PhoneAuthForm mode="register" onAuthenticated={(user) => { store.setAuth(user); navigate(routes.dashboard.base); }} />
        <MuiLink component={Link} to={routes.auth.login}>{t("haveAccount")}</MuiLink>
      </Stack>
    </Box>
  );
};

export default RegisterPage;
