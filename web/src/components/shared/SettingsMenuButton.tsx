import * as React from "react";

import { Box, ListItemIcon, Typography } from "@mui/material";
import {
  CookieOutlined,
  InstallMobileOutlined,
  RefreshOutlined,
  Settings,
} from "@mui/icons-material";
import {
  LANGUAGE_OPTIONS,
  useLocaleContext,
} from "@yasserzakywafaa/client-core/web/i18n";
import {
  ThemeSwitcher,
  useDetectBrowserType,
} from "@yasserzakywafaa/client-core/web";

import { openCookieSettings } from "./CookiePolicy/CookiePolicy";
import { InstallAppModal } from "src/components/Modals/InstallAppModal/InstallAppModal";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import { localeConfig } from "src/i18n/localeConfig";
import { primaryColor } from "src/application/shared/themes";
import { useApplicationContext } from "src/application/store/Provider";
import { useTranslation } from "react-i18next";

/**
 * Only the locales Hopover ships. client-core's LanguageSwitcher lists all of
 * its locales (Arabic included) and changes i18n without updating the /:locale
 * URL, so the same flag + submenu UI is rebuilt here on top of changeLocale.
 */
const languageOptions = LANGUAGE_OPTIONS.filter((option) =>
  (localeConfig.supportedLocales as readonly string[]).includes(option.value),
);

const hoverStyle = {
  "&:hover": {
    "& .MuiTypography-root, & .MuiSvgIcon-root": { color: primaryColor },
  },
};

const Flag = ({ src, alt }: { src: string; alt: string }) => (
  <Box
    component="img"
    src={src}
    alt={alt}
    sx={{ width: 18, objectFit: "cover", borderRadius: 0.5, mr: 1.5 }}
  />
);

export interface SettingsMenuButtonProps {
  children?: React.ReactNode;
}

const SettingsMenuButton = (props: SettingsMenuButtonProps) => {
  const { t } = useTranslation("common");
  const {
    store: {
      state: { themePreference },
    },
    manager: { handleThemePreferenceChange },
  } = useApplicationContext();
  const { locale, changeLocale } = useLocaleContext();
  const { isInStandaloneMode } = useDetectBrowserType();

  const [element, setElement] = React.useState<null | HTMLElement>(null);
  const [languageElement, setLanguageElement] =
    React.useState<null | HTMLElement>(null);
  const [isInstallAppDialogOpen, setIsInstallAppDialogOpen] =
    React.useState(false);

  const isOpen = Boolean(element);
  const current =
    languageOptions.find((option) => option.value === locale) ??
    languageOptions[0];

  const closeAll = () => {
    setLanguageElement(null);
    setElement(null);
  };

  return (
    <>
      <Box
        id="settings-button"
        aria-haspopup="true"
        aria-expanded={isOpen ? "true" : undefined}
        aria-controls={isOpen ? "settings-menu" : undefined}
        aria-label={t("settings.title", "Settings")}
        role="button"
        sx={{ display: "flex", alignItems: "center", cursor: "pointer" }}
        onClick={(event) => setElement(event.currentTarget)}
      >
        <Settings fontSize="medium" color="secondary" />
        {props.children}
      </Box>

      <Menu
        open={isOpen}
        anchorEl={element}
        disableScrollLock
        id="settings-menu"
        slotProps={{ list: { "aria-labelledby": "settings-button" } }}
        variant="menu"
        onClose={closeAll}
      >
        <ThemeSwitcher
          value={themePreference}
          onChange={handleThemePreferenceChange}
          accentColor={primaryColor}
        />

        <MenuItem
          id="language-button"
          sx={hoverStyle}
          aria-haspopup="true"
          aria-controls={languageElement ? "language-menu" : undefined}
          onClick={(event) => setLanguageElement(event.currentTarget)}
        >
          <ListItemIcon sx={{ minWidth: 40 }}>
            <Flag src={current.image} alt={current.label} />
          </ListItemIcon>
          <Typography variant="body1">{current.label}</Typography>
        </MenuItem>

        {!isInStandaloneMode && (
          <MenuItem
            sx={hoverStyle}
            onClick={() => {
              setIsInstallAppDialogOpen(true);
              closeAll();
            }}
          >
            <ListItemIcon>
              <InstallMobileOutlined
                fontSize="medium"
                color="secondary"
                sx={{ mr: 1 }}
              />
            </ListItemIcon>
            <Typography variant="body1">{t("settings.install")}</Typography>
          </MenuItem>
        )}

        <MenuItem
          sx={hoverStyle}
          onClick={() => {
            closeAll();
            openCookieSettings();
          }}
        >
          <CookieOutlined fontSize="medium" color="secondary" sx={{ mr: 1 }} />
          <Typography variant="body1">{t("settings.cookies")}</Typography>
        </MenuItem>

        <MenuItem sx={hoverStyle} onClick={() => window.location.reload()}>
          <RefreshOutlined fontSize="medium" color="secondary" sx={{ mr: 1 }} />
          <Typography variant="body1">{t("settings.refreshApp")}</Typography>
        </MenuItem>
      </Menu>

      <Menu
        id="language-menu"
        anchorEl={languageElement}
        open={Boolean(languageElement)}
        disableScrollLock
        onClose={() => setLanguageElement(null)}
        slotProps={{ list: { "aria-labelledby": "language-button" } }}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
      >
        {languageOptions.map((option) => (
          <MenuItem
            key={option.value}
            sx={hoverStyle}
            selected={locale === option.value}
            onClick={() => {
              changeLocale(option.value);
              closeAll();
            }}
          >
            <ListItemIcon sx={{ minWidth: 40 }}>
              <Flag src={option.image} alt={option.label} />
            </ListItemIcon>
            <Typography variant="body1">{option.label}</Typography>
          </MenuItem>
        ))}
      </Menu>

      <InstallAppModal
        isInstallAppDialogOpen={isInstallAppDialogOpen}
        setIsInstallAppDialogOpen={setIsInstallAppDialogOpen}
      />
    </>
  );
};

export default SettingsMenuButton;
