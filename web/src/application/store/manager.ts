import type { ThemePreference } from "@yasserzakywafaa/client-core";
import { getClientIdFromGoogleAnalyticsCookie } from "@yasserzakywafaa/client-core/web";
import { useRef } from "react";

import APP_CONSTANTS from "../shared/app_constants";
import END_POINTS from "../shared/endpoints";
import axios, { withAuth } from "../shared/axiosConfig";
import { ApplicationStore } from "./store";
import { User } from "src/shared/types/user";

export interface ApplicationManager {
  handleIsFetching: (isFetching: boolean) => void;
  handleThemePreferenceChange: (preference: ThemePreference) => void;
  handleInitialTracking: () => void;
  handleInitialAuthentication: () => Promise<User | null>;
  handleLogout: () => Promise<void>;
}

export const useApplicationManager = (
  store: ApplicationStore,
): ApplicationManager => {
  const authRequest = useRef<Promise<User | null> | null>(null);
  const { AUTHENTICATED, USER } = APP_CONSTANTS.LOCAL_STORAGE;

  const handleIsFetching = (isFetching: boolean) => {
    store.handleIsFetching(isFetching);
  };

  const handleInitialAuthentication = (): Promise<User | null> => {
    if (!authRequest.current) {
      authRequest.current = (async () => {
        if (localStorage.getItem(AUTHENTICATED) !== "true") {
          store.setAuth(null);
          return null;
        }
        try {
          const { data } = await axios.get<User>(END_POINTS.AUTH.USER_INFO, withAuth);
          localStorage.setItem(USER, JSON.stringify(data));
          store.setAuth(data);
          return data;
        } catch {
          localStorage.setItem(AUTHENTICATED, "false");
          localStorage.setItem(USER, "null");
          store.setAuth(null);
          return null;
        }
      })();
    }
    return authRequest.current;
  };

  const handleLogout = async () => {
    try {
      await axios.post(END_POINTS.AUTH.LOGOUT, {}, withAuth);
    } catch {
      // The local session is cleared either way.
    }
    localStorage.setItem(AUTHENTICATED, "false");
    localStorage.setItem(USER, "null");
    authRequest.current = null;
    store.setAuth(null);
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
    handleInitialAuthentication,
    handleLogout,
  };
};
