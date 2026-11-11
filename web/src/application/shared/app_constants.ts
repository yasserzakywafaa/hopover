import { normalizeMeasurementId } from "src/shared/utils/measurementId";
const APP_CONSTANTS = {
  DESIGN: {
    LOCAL_STORAGE_APP_THEME: "appTheme",
  },
  // Variables
  DEV_CLIENT_PORT: import.meta.env.REACT_APP_PORT,
  DEV_SERVER_PORT: import.meta.env.REACT_APP_SERVER_PORT,
  DEV_API_URL: import.meta.env.REACT_APP_DEV_API_URL,
  PROD_API_URL: import.meta.env.REACT_APP_PROD_API_URL,

  // Environment
  IS_LOCAL: import.meta.env.REACT_APP_ENV === "local",
  IS_DEV: import.meta.env.REACT_APP_ENV === "development",
  IS_PROD: import.meta.env.REACT_APP_ENV === "production",

  // Tracking
  GOOGLE_ANALYTICS_ID: normalizeMeasurementId(import.meta.env.REACT_APP_GOOGLE_ANALYTICS_ID),

  // Others
  LOCAL_STORAGE: {
    COOKIE_CONSENT: "cookieConsent",
    SW_RELOAD_ONCE: "SW_RELOAD_ONCE",
    LANGUAGE: "appLanguage",
    AUTHENTICATED: "authenticated",
    USER: "user",
    TOKEN: "token",
  },
  APP_THEME_CLASS: {
    DARK: "dark",
    LIGHT: "light",
  },
  // Swissli main website (parent brand). Swap the default when swissli gets its domain.
  SWISSLI_URL: import.meta.env.REACT_APP_SWISSLI_URL || "https://swissli.vercel.app",

  // App Main URL (no custom domain yet)
  APP_URL:
    import.meta.env.REACT_APP_APP_URL ||
    (import.meta.env.REACT_APP_ENV === "local"
      ? "http://localhost:1600"
      : "https://www.hopover.net"),
};

export default APP_CONSTANTS;
