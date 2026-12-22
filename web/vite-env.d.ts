/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly REACT_APP_PORT: string;
  readonly REACT_APP_SERVER_PORT: string;
  readonly REACT_APP_ENV: "local" | "development" | "production";
  readonly REACT_APP_DEV_API_URL: string;
  readonly REACT_APP_PROD_API_URL: string;
  readonly REACT_APP_GOOGLE_ANALYTICS_ID: string;
  readonly REACT_APP_PREVIEW_SECRET: string;
  readonly REACT_APP_APP_URL?: string;
  readonly REACT_APP_BLOG_BUILD_API_URL?: string;
  readonly REACT_APP_GOOGLE_SITE_VERIFICATION?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

/** Build time (ISO), for date-dependent markup until hydration (useNow). */
declare const __BUILD_DATE__: string;
