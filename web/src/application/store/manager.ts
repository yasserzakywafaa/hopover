import {
  Authentication,
  getApplicationInitialState,
} from "./state";
import axios, { AxiosResponse } from "axios";
import i18n from "i18next";

import APP_CONSTANTS from "../shared/app_constants";
import type { ThemePreference } from "@yasserzakywafaa/client-core";
import { syncI18nWithUser } from "@yasserzakywafaa/client-core";
import { ApplicationStore } from "./store";
import END_POINTS from "../shared/endpoints";
import { User } from "src/shared/types/user";
import { getClientIdFromGoogleAnalyticsCookie } from "@yasserzakywafaa/client-core/web";
import { getLocalStorageAuthItems } from "src/shared/utils/localstorage";

export interface ApplicationManager {
  handleIsFetching: (isFetching: boolean) => void;
  handleThemePreferenceChange: (preference: ThemePreference) => Promise<void>;
  handleSetAuthInfo: (authInfo: Authentication) => void;
  handleFetchUserInfo: (userId: string) => Promise<User | null>;
  handleInitialAuthentication: () => Promise<void>;
  handleUpdateUserInfoInApplication: (
    userInfoToUpdate: Partial<User>,
  ) => Promise<void>;
}

export const useApplicationManager = (
  store: ApplicationStore,
): ApplicationManager => {
  const handleIsFetching = (isFetching: boolean) => {
    store.handleIsFetching(isFetching);
  };

  const handleThemePreferenceChange = async (preference: ThemePreference) => {
    store.setThemePreference(preference);

    if (store.state.auth.isAuthenticated && store.state.auth.user) {
      await handleUpdateUserInfoInApplication({
        preferences: {
          ...store.state.auth.user.preferences,
          theme: preference,
        },
      });
    }
  };

  const handleSetAuthInfo = (authInfo: Authentication) => {
    const { USER, AUTHENTICATED: IS_AUTHENTICATED } =
      APP_CONSTANTS.LOCAL_STORAGE;
    localStorage.setItem(USER, JSON.stringify(authInfo.user));
    localStorage.setItem(IS_AUTHENTICATED, JSON.stringify(!!authInfo.user));
    store.updateAuthInfo(authInfo);
    syncI18nWithUser(i18n, authInfo.user ?? undefined);
  };

  const handleFetchUserInfo = async (userId: string): Promise<User | null> => {
    try {
      const response: AxiosResponse<User, User> = await axios.get(
        END_POINTS.AUTH.USER_INFO,
        {
          params: {
            _id: userId,
          },
          withCredentials: true,
        },
      );

      return response.data;
    } catch (error) {
      console.error("Failed to get User Information:", error);
      return null;
    }
  };

  const handleInitialAuthentication = async () => {
    const storedAuthInfo = getLocalStorageAuthItems();

    syncI18nWithUser(i18n, storedAuthInfo.user ?? undefined);

    if (!storedAuthInfo.isAuthenticated || storedAuthInfo.user === null) {
      handleSetAuthInfo(getApplicationInitialState().auth);
      store.handleIsFetchingUserInfo(false);
      return;
    }

    const userId = storedAuthInfo.user?._id;
    if (userId) {
      const fetchedUser = await handleFetchUserInfo(userId);
      if (fetchedUser) {
        handleSetAuthInfo({
          ...store.state.auth,
          isAuthenticated: true,
          user: fetchedUser,
        });

        localStorage.setItem(
          APP_CONSTANTS.LOCAL_STORAGE.USER,
          JSON.stringify(fetchedUser),
        );
      } else {
        localStorage.setItem(
          APP_CONSTANTS.LOCAL_STORAGE.AUTHENTICATED,
          "false",
        );
        localStorage.setItem(APP_CONSTANTS.LOCAL_STORAGE.USER, "null");
        handleSetAuthInfo(getApplicationInitialState().auth);
      }
    }

    store.handleIsFetchingUserInfo(false);

    const gaClientId = getClientIdFromGoogleAnalyticsCookie();
    if (gaClientId) {
      store.setTrackingInfo({
        clientId: gaClientId,
      });
    }
  };

  const handleUpdateUserInfoInApplication = async (
    userInfoToUpdate: Partial<User>,
  ) => {
    if (!store.state.auth.user) return;

    try {
      const updatedUser: AxiosResponse<User, any> = await axios.post(
        END_POINTS.AUTH.UPDATE_USER_INFO,
        {
          userId: store.state.auth.user._id,
          userInfoToUpdate,
          headers: {
            "Content-Type": "application/json",
            "X-Custom-Header": new Date().toISOString(),
          },
        },
        {
          withCredentials: true,
        },
      );

      store.updateAuthInfo({
        isAuthenticated: true,
        user: updatedUser.data,
      });
    } catch (error) {
      console.error("Error:", error);
    }
  };

  return {
    handleIsFetching,
    handleThemePreferenceChange,
    handleSetAuthInfo,
    handleFetchUserInfo,
    handleInitialAuthentication,
    handleUpdateUserInfoInApplication,
  };
};
