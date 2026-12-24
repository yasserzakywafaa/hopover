import * as React from "react";

import { ListItemButton, ListItemIcon, ListItemText } from "@mui/material";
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
  LocaleSwitcher,
  SettingsPanel,
  SettingsPanelRow,
  ThemeSwitcher,
} from "@yasserzakywafaa/client-core/web";
import { useDetectBrowserType } from "src/shared/hooks/useDetectBrowserType";

import { openCookieSettings } from "./CookiePolicy/CookiePolicy";
import { InstallAppModal } from "src/components/Modals/InstallAppModal/InstallAppModal";
import { localeConfig } from "src/i18n/localeConfig";
import { primaryColor } from "src/application/shared/themes";
import { useApplicationContext } from "src/application/store/Provider";
import { useTranslation } from "react-i18next";

/**
 * Only the locales Hopover ships. client-core's LanguageSwitcher lists all of
 * its locales (Arabic included) and changes i18n without updating the /:locale
 * URL, so the switcher here runs on changeLocale.
 */
const languageOptions = LANGUAGE_OPTIONS.filter((option) =>
  (localeConfig.supportedLocales as readonly string[]).includes(option.value),
);

export interface SettingsMenuButtonProps {
  children?: React.ReactNode;
};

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
  const [isInstallAppDialogOpen, setIsInstallAppDialogOpen] =
    React.useState(false);

  return (
    <>
      <SettingsPanel
        id="settings-button"
        label={t("settings.title", "Settings")}
        icon={
          <>
            <Settings fontSize="medium" color="secondary" />
            {props.children}
          </>
        }
      >
        {(close) => (
          <>
            <ThemeSwitcher
              wipe
              value={themePreference}
              onChange={handleThemePreferenceChange}
              t={t}
              accentColor={primaryColor}
            />
            <SettingsPanelRow label={t("settings.language")}>
              <LocaleSwitcher
                label={t("settings.language")}
                value={locale}
                options={languageOptions}
                onChange={changeLocale}
              />
            </SettingsPanelRow>
            {!isInStandaloneMode && (
              <ListItemButton
                onClick={() => {
                  close();
                  setIsInstallAppDialogOpen(true);
                }}
              >
                <ListItemIcon>
                  <InstallMobileOutlined fontSize="medium" color="secondary" />
                </ListItemIcon>
                <ListItemText primary={t("settings.install")} />
              </ListItemButton>
            )}
            <ListItemButton
              onClick={() => {
                close();
                openCookieSettings();
              }}
            >
              <ListItemIcon>
                <CookieOutlined fontSize="medium" color="secondary" />
              </ListItemIcon>
              <ListItemText primary={t("settings.cookies")} />
            </ListItemButton>
            <ListItemButton onClick={() => window.location.reload()}>
              <ListItemIcon>
                <RefreshOutlined fontSize="medium" color="secondary" />
              </ListItemIcon>
              <ListItemText primary={t("settings.refreshApp")} />
            </ListItemButton>
          </>
        )}
      </SettingsPanel>

      <InstallAppModal
        isInstallAppDialogOpen={isInstallAppDialogOpen}
        setIsInstallAppDialogOpen={setIsInstallAppDialogOpen}
      />
    </>
  );
};

export default SettingsMenuButton;
