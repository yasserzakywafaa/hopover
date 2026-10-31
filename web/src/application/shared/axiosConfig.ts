import axios from "axios";

/**
 * No login in v1, so no auth interceptors. Vercel preview deployments
 * (*.vercel.app other than production) send the preview secret so the API's
 * CORS rule accepts them.
 */
const previewSecret = import.meta.env.REACT_APP_PREVIEW_SECRET as
  | string
  | undefined;

axios.interceptors.request.use((config) => {
  if (previewSecret && typeof window !== "undefined") {
    const host = window.location.hostname;
    if (host.endsWith(".vercel.app") && host !== "hopover.vercel.app") {
      config.headers.set("x-preview-secret", previewSecret);
    }
  }
  return config;
});

export default axios;
