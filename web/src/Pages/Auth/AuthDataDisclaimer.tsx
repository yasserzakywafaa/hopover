import Box from "@mui/material/Box";
import { Link as MuiLink } from "@mui/material";
import Typography from "@mui/material/Typography";
import { Link as RouterLink } from "react-router-dom";
import { Trans, useTranslation } from "react-i18next";
import { localizedPath } from "@yasserzakywafaa/client-core/web/i18n";
import { routes } from "src/application/routes";

const AuthDataDisclaimer = () => {
  const { i18n } = useTranslation("auth");
  const privacyPath = localizedPath(routes.privacyPolicy, i18n.language);
  const termsPath = localizedPath(routes.termsAndConditions, i18n.language);

  return (
    <Box sx={{ pt: 2, maxWidth: 480, mx: "auto", textAlign: "center" }}>
      <Typography variant="caption" component="div" sx={{ color: "text.secondary" }}>
        <Trans
          i18nKey="dataDisclaimer"
          ns="auth"
          components={{
            privacyLink: (
              <MuiLink component={RouterLink} to={privacyPath} underline="hover" variant="caption" color="primary" />
            ),
            termsLink: (
              <MuiLink component={RouterLink} to={termsPath} underline="hover" variant="caption" color="primary" />
            ),
          }}
        />
      </Typography>
    </Box>
  );
};

export default AuthDataDisclaimer;
