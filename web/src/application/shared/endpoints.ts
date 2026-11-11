import APP_CONSTANTS from "./app_constants";

const getPublicURL = (): string => {
  const { IS_LOCAL, IS_DEV, IS_PROD, DEV_SERVER_PORT, DEV_API_URL, PROD_API_URL } =
    APP_CONSTANTS;

  if (!IS_LOCAL && IS_DEV && !IS_PROD && DEV_API_URL) return DEV_API_URL;
  // Production API: REACT_APP_PROD_API_URL if set, else our own domain.
  if (!IS_LOCAL && !IS_DEV && IS_PROD) return PROD_API_URL || "https://api.hopover.net";

  return `http://localhost:${DEV_SERVER_PORT || "16000"}`;
};

export const publicApiUrl = getPublicURL();

const END_POINTS = {
  CONTACT: {
    SUPPORT: `${publicApiUrl}/api/v1/contact-support`,
  },
  PROMO: {
    LAUNCH: `${publicApiUrl}/api/v1/promo/launch`,
  },
  PAYMENTS: {
    CONFIG: `${publicApiUrl}/api/v1/payments/config`,
  },
  MOVES: {
    CREATE: `${publicApiUrl}/api/v1/moves`,
    STATUS: (token: string) =>
      `${publicApiUrl}/api/v1/moves/${encodeURIComponent(token)}`,
    SCREEN: (token: string, role: string, device: "desktop" | "mobile", after = false) =>
      `${publicApiUrl}/api/v1/moves/${encodeURIComponent(token)}/screens/${role}/${device}${after ? "?version=after" : ""}`,
    CHECKOUT: (token: string) => `${publicApiUrl}/api/v1/moves/${encodeURIComponent(token)}/checkout`,
    SOURCE: (token: string) => `${publicApiUrl}/api/v1/moves/${encodeURIComponent(token)}/source`,
    SOURCE_CSV: (token: string) => `${publicApiUrl}/api/v1/moves/${encodeURIComponent(token)}/source/csv`,
    THEME_ACCESS: (token: string) => `${publicApiUrl}/api/v1/moves/${encodeURIComponent(token)}/theme-access`,
    FULL: (token: string) => `${publicApiUrl}/api/v1/moves/${encodeURIComponent(token)}/full`,
    CLAIM_FREE: (token: string) => `${publicApiUrl}/api/v1/moves/${encodeURIComponent(token)}/claim-free`,
    REBUILD_PREVIEW: (token: string) => `${publicApiUrl}/api/v1/moves/${encodeURIComponent(token)}/preview/rebuild`,
  },
  AUTH: {
    GOOGLE: `${publicApiUrl}/api/v1/auth/google`,
    LINKEDIN: `${publicApiUrl}/api/v1/auth/linkedin`,
    PHONE_REGISTER_SEND_OTP: `${publicApiUrl}/api/v1/auth/phone/register/send-otp`,
    PHONE_REGISTER_VERIFY_OTP: `${publicApiUrl}/api/v1/auth/phone/register/verify-otp`,
    PHONE_LOGIN_SEND_OTP: `${publicApiUrl}/api/v1/auth/phone/login/send-otp`,
    PHONE_LOGIN_VERIFY_OTP: `${publicApiUrl}/api/v1/auth/phone/login/verify-otp`,
    REFRESH_TOKEN: `${publicApiUrl}/api/v1/auth/refresh-token`,
    LOGOUT: `${publicApiUrl}/api/v1/auth/logout`,
    USER_INFO: `${publicApiUrl}/api/v1/auth/user-info`,
  },
  ADMIN: {
    MOVES: `${publicApiUrl}/api/v1/admin/moves`,
    MOVE: (id: string) => `${publicApiUrl}/api/v1/admin/moves/${id}`,
    SCREEN: (id: string, role: string, device: "desktop" | "mobile", after = false) =>
      `${publicApiUrl}/api/v1/admin/moves/${id}/screens/${role}/${device}${after ? "?version=after" : ""}`,
    RETRY_STEP: (id: string, step: string) => `${publicApiUrl}/api/v1/admin/moves/${id}/steps/${step}/retry`,
    REBUILD: (id: string) => `${publicApiUrl}/api/v1/admin/moves/${id}/preview/rebuild`,
    MARK_PAID: (id: string) => `${publicApiUrl}/api/v1/admin/moves/${id}/mark-paid`,
    CONNECT_DEV_STORE: (id: string) => `${publicApiUrl}/api/v1/admin/moves/${id}/connect-dev-store`,
    CUSTOMERS: `${publicApiUrl}/api/v1/admin/customers`,
    CUSTOMER: (email: string) => `${publicApiUrl}/api/v1/admin/customers/${encodeURIComponent(email)}`,
    STORES: `${publicApiUrl}/api/v1/admin/preview-stores`,
    JOBS: `${publicApiUrl}/api/v1/admin/jobs`,
    USERS: `${publicApiUrl}/api/v1/admin/users`,
    USER_ROLE: (id: string) => `${publicApiUrl}/api/v1/admin/users/${id}/role`,
    USER_BLOCK: (id: string) => `${publicApiUrl}/api/v1/admin/users/${id}/block`,
    USER_UNBLOCK: (id: string) => `${publicApiUrl}/api/v1/admin/users/${id}/unblock`,
    USER_DELETE: (id: string) => `${publicApiUrl}/api/v1/admin/users/${id}`,
  },
  SHOPIFY: {
    /** Browser navigation (not XHR): the server redirects to Shopify's install screen. */
    INSTALL: (token: string, shop: string) =>
      `${publicApiUrl}/api/v1/shopify/install?token=${encodeURIComponent(token)}&shop=${encodeURIComponent(shop)}`,
  },
};

export default END_POINTS;
