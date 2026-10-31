import APP_CONSTANTS from "../shared/app_constants";
import {
  getInitialThemePreference,
  type ThemePreference,
} from "@yasserzakywafaa/client-core";

/** No login in v1: the app state only holds UI concerns. */
export interface ApplicationInitialState {
  isFetching: boolean;
  themePreference: ThemePreference;
  previousUrl: string;
  trackingInfo: TrackingInfo;
}

export interface TrackingInfo {
  clientId: string;
}

const themePreferenceConfig = {
  storageKey: APP_CONSTANTS.DESIGN.LOCAL_STORAGE_APP_THEME,
};

/** Dark (Ink) by default, like the Swissli site; a saved choice wins. */
const getInitialTheme = (): ThemePreference => {
  try {
    if (localStorage.getItem(themePreferenceConfig.storageKey)) {
      return getInitialThemePreference(null, themePreferenceConfig);
    }
  } catch {
    // Storage blocked: fall through to the default.
  }
  return "dark";
};

export const getApplicationInitialState = (): ApplicationInitialState => ({
  isFetching: false,
  themePreference: getInitialTheme(),
  previousUrl: "",
  trackingInfo: { clientId: "" },
});
