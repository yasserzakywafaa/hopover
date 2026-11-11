import { Accordion, AccordionDetails, AccordionSummary, Box, Button, Container, Typography } from "@mui/material";
import { LockOpenOutlined, Phone } from "@mui/icons-material";
import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";

import APP_CONSTANTS from "src/application/shared/app_constants";
import AuthDataDisclaimer from "./AuthDataDisclaimer";
import { Notification } from "src/components/shared/Notification/Notification";
import PhoneAuthForm from "./PhoneAuthForm";
import { primaryColor } from "src/application/shared/themes";
import { routes } from "src/application/routes";
import { useApplicationContext } from "src/application/store/Provider";

const LoginPage = () => {
  const { t } = useTranslation("auth");
  const navigate = useNavigate();
  const { store, manager: { handleInitialAuthentication } } = useApplicationContext();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("authStatus") === "success") {
      localStorage.setItem(APP_CONSTANTS.LOCAL_STORAGE.AUTHENTICATED, "true");
      localStorage.setItem(APP_CONSTANTS.LOCAL_STORAGE.USER, JSON.stringify({ _id: params.get("userId") }));
      window.history.replaceState({}, "", routes.auth.login);
    }
    handleInitialAuthentication().then((user) => {
      if (user) navigate(routes.dashboard.base, { replace: true });
    });
  }, [handleInitialAuthentication, navigate]);

  if (store.state.auth.user?._id) return null;

  return (
    <Box sx={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <Notification />
      <Container
        sx={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "center",
          minHeight: "50vh",
          gap: { xs: 4, sm: 6 },
        }}
      >
        <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
          <LockOpenOutlined color="primary" sx={{ m: 1 }} />
          <Typography component="h1" variant="h5">{t("loginHeading")}</Typography>
        </Box>

        <Box sx={{ display: "flex", flexDirection: "column", gap: 2, width: "100%", maxWidth: 420 }}>
          <Button
            fullWidth
            variant="contained"
            sx={{ display: "flex", justifyContent: "flex-start", textTransform: "none", gap: 2 }}
          >
            <Phone />
            {t("loginByPhone")}
          </Button>
          <Accordion
            expanded
            disableGutters
            elevation={0}
            sx={{
              "&.MuiPaper-root": { marginTop: "-1.1rem", borderTopLeftRadius: 0, borderTopRightRadius: 0 },
              border: "1px solid",
              borderColor: "divider",
              "&:before": { display: "none" },
              "&.Mui-expanded": { marginTop: "-1.1rem !important", borderColor: primaryColor },
            }}
          >
            <AccordionSummary sx={{ display: "none" }} />
            <AccordionDetails sx={{ p: 2 }}>
              <PhoneAuthForm mode="login" onAuthenticated={(user) => { store.setAuth(user); navigate(routes.dashboard.base); }} />
            </AccordionDetails>
          </Accordion>
          <AuthDataDisclaimer />
        </Box>
      </Container>
    </Box>
  );
};

export default LoginPage;
