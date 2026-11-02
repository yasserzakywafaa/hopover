const END_POINTS = {
  HEALTH: "/health",
  CONTACT: {
    SUPPORT: "/api/v1/contact-support",
  },
  MOVES: {
    CREATE: "/api/v1/moves",
    STATUS: "/api/v1/moves/:token",
    SCREEN: "/api/v1/moves/:token/screens/:role/:device",
  },
  ADMIN: {
    MOVES: "/api/v1/admin/moves",
  },
  PAYMENTS: {
    CONFIG: `/api/v1/payments/config`,
  },
};

export default END_POINTS;
