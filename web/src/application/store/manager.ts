import type { ThemePreference } from "@yasserzakywafaa/client-core";
import { getClientIdFromGoogleAnalyticsCookie } from "@yasserzakywafaa/client-core/web";

import { ApplicationStore } from "./store";

export interface ApplicationManager {
  handleIsFetching: (isFetching: boolean) => void;
  handleThemePreferenceChange: (preference: ThemePreference) => void;
  handleInitialTracking: () => void;
}

export const useApplicationManager = (
  store: ApplicationStore,
): ApplicationManager => {
  const handleIsFetching = (isFetching: boolean) => {
    store.handleIsFetching(isFetching);
  };

  const handleThemePreferenceChange = (preference: ThemePreference) => {
    store.setThemePreference(preference);
  };

  const handleInitialTracking = () => {
    const gaClientId = getClientIdFromGoogleAnalyticsCookie();
    if (gaClientId) store.setTrackingInfo({ clientId: gaClientId });
  };

  return {
    handleIsFetching,
    handleThemePreferenceChange,
    handleInitialTracking,
  };
};
