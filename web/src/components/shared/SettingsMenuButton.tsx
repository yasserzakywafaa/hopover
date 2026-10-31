import * as React from "react";

import { Box, ListItemIcon, ListSubheader, Typography } from "@mui/material";
import { Check, RefreshOutlined, Settings } from "@mui/icons-material";
import { LANGUAGE_OPTIONS } from "@yasserzakywafaa/client-core/web/i18n";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import { ThemeSwitcher } from "@yasserzakywafaa/client-core/web";
import { localeConfig } from "src/i18n/localeConfig";
import { primaryColor } from "src/application/shared/themes";
import { useApplicationContext } from "src/application/store/Provider";
import { useLocaleContext } from "@yasserzakywafaa/client-core/web/i18n";
import { useTranslation } from "react-i18next";

/** Only the locales Hopover ships (client-core's switcher lists all of its locales). */
const languageOptions = LANGUAGE_OPTIONS.filter((option) =>
  (localeConfig.supportedLocales as readonly string[]).includes(option.value),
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
  const [element, setElement] = React.useState<null | HTMLElement>(null);

  const isOpen = Boolean(element);

  const hoverStyle = {
    "&:hover": {
      "& .MuiTypography-root, & .MuiSvgIcon-root": { color: primaryColor },
    },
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
        onClose={() => setElement(null)}
      >
        <ThemeSwitcher
          value={themePreference}
          onChange={handleThemePreferenceChange}
          accentColor={primaryColor}
        />

        <ListSubheader sx={{ bgcolor: "transparent", lineHeight: "32px" }}>
          {t("settings.language", "Language")}
        </ListSubheader>
        {languageOptions.map((option) => (
          <MenuItem
            key={option.value}
            sx={hoverStyle}
            selected={locale === option.value}
            onClick={() => {
              changeLocale(option.value);
              setElement(null);
            }}
          >
            <ListItemIcon>
              {locale === option.value && <Check fontSize="small" />}
            </ListItemIcon>
            <Typography>{option.label}</Typography>
          </MenuItem>
        ))}

        <MenuItem sx={hoverStyle} onClick={() => window.location.reload()}>
          <ListItemIcon>
            <RefreshOutlined fontSize="medium" color="secondary" sx={{ mr: 1 }} />
          </ListItemIcon>
          <Typography>{t("settings.refresh", "Refresh")}</Typography>
        </MenuItem>
      </Menu>
    </>
  );
};

export default SettingsMenuButton;
