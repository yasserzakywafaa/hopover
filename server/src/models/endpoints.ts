const END_POINTS = {
  HEALTH: "/health",
  CONTACT: {
    SUPPORT: "/api/v1/contact-support",
  },
  MOVES: {
    CREATE: "/api/v1/moves",
    STATUS: "/api/v1/moves/:token",
    SCREEN: "/api/v1/moves/:token/screens/:role/:device",
    CHECKOUT: "/api/v1/moves/:token/checkout",
    SOURCE: "/api/v1/moves/:token/source",
    SOURCE_CSV: "/api/v1/moves/:token/source/csv",
    THEME_ACCESS: "/api/v1/moves/:token/theme-access",
    FULL: "/api/v1/moves/:token/full",
    REBUILD_PREVIEW: "/api/v1/moves/:token/preview/rebuild",
    CLAIM_FREE: "/api/v1/moves/:token/claim-free",
  },
  ADMIN: {
    MOVES: "/api/v1/admin/moves",
    PREVIEW_STORES: "/api/v1/admin/preview-stores",
    MARK_PAID: "/api/v1/admin/moves/:id/mark-paid",
    CONNECT_DEV_STORE: "/api/v1/admin/moves/:id/connect-dev-store",
  },
  PROMO: {
    LAUNCH: "/api/v1/promo/launch",
  },
  PAYMENTS: {
    CONFIG: `/api/v1/payments/config`,
    WEBHOOK: `/api/v1/payments/webhook`,
  },
  SHOPIFY: {
    INSTALL: "/api/v1/shopify/install",
    CALLBACK: "/api/v1/shopify/callback",
  },
};

export default END_POINTS;
