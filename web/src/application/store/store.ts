import {
  ApplicationInitialState,
  TrackingInfo,
  getApplicationInitialState,
} from "./state";
import { User } from "src/shared/types/user";

import APP_CONSTANTS from "../shared/app_constants";
import type { ThemePreference } from "@yasserzakywafaa/client-core";
import { useState } from "react";

export interface ApplicationStore {
  state: ApplicationInitialState;
  updateState: (newState: ApplicationInitialState) => void;
  handleIsFetching: (handleIsFetching: boolean) => void;
  setPreviousUrl: (previousUrl: string) => void;
  setTrackingInfo: (trackingInfo: TrackingInfo) => void;
  setThemePreference: (themePreference: ThemePreference) => void;
  setAuth: (user: User | null) => void;
}

const useApplicationStore = (): ApplicationStore => {
  const [state, setState] = useState<ApplicationInitialState>(
    getApplicationInitialState(),
  );

  const updateState = (newState: ApplicationInitialState) => {
    setState(newState);
  };

  const handleIsFetching = (isFetching: boolean) => {
    setState((prev) => ({
      ...prev,
      isFetching,
    }));
  };

  const setPreviousUrl = (previousUrl: string) => {
    setState((prev) => ({
      ...prev,
      previousUrl,
    }));
  };

  const setTrackingInfo = (trackingInfo: TrackingInfo) => {
    setState((prev) => ({
      ...prev,
      trackingInfo,
    }));
  };

  const setAuth = (user: User | null) => {
    setState((prev) => ({
      ...prev,
      auth: { isAuthenticated: Boolean(user), user },
    }));
  };

  const setThemePreference = (themePreference: ThemePreference) => {
    setState((prev) => ({
      ...prev,
      themePreference,
    }));

    localStorage.setItem(
      APP_CONSTANTS.DESIGN.LOCAL_STORAGE_APP_THEME,
      themePreference,
    );
  };

  return {
    state,
    updateState,
    handleIsFetching,
    setPreviousUrl,
    setTrackingInfo,
    setThemePreference,
    setAuth,
  };
};

export default useApplicationStore;
