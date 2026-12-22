import APP_CONSTANTS from "../shared/app_constants";
import {
  getInitialThemePreference,
  type ThemePreference,
} from "@yasserzakywafaa/client-core";
import { User } from "src/shared/types/user";

/** Marketing pages ignore auth. The dashboard and login pages fill it in. */
export interface ApplicationInitialState {
  isFetching: boolean;
  themePreference: ThemePreference;
  previousUrl: string;
  trackingInfo: TrackingInfo;
  auth: { isAuthenticated: boolean; user: User | null };
}

export interface TrackingInfo {
  clientId: string;
}

/** Dark (Ink) by default, like the Swissli site. */
export const DEFAULT_THEME_PREFERENCE = "dark";

const themePreferenceConfig = {
  storageKey: APP_CONSTANTS.DESIGN.LOCAL_STORAGE_APP_THEME,
};

/** The saved choice, else dark. Not rendered: ColorSchemeSync hands it to MUI after mount. */
const getInitialTheme = (): ThemePreference => {
  try {
    if (localStorage.getItem(themePreferenceConfig.storageKey)) {
      return getInitialThemePreference(null, themePreferenceConfig);
    }
  } catch {
    // Storage blocked: fall through to the default.
  }
  return DEFAULT_THEME_PREFERENCE;
};

export const getApplicationInitialState = (): ApplicationInitialState => ({
  isFetching: false,
  themePreference: getInitialTheme(),
  previousUrl: "",
  trackingInfo: { clientId: "" },
  auth: { isAuthenticated: false, user: null },
});
