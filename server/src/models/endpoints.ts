const END_POINTS = {
  HEALTH: "/health",
  CONTACT: {
    SUPPORT: "/api/v1/contact-support",
  },
  MOVES: {
    CREATE: "/api/v1/moves",
    STATUS: "/api/v1/moves/:token",
  },
  ADMIN: {
    MOVES: "/api/v1/admin/moves",
  },
  PAYMENTS: {
    CONFIG: `/api/v1/payments/config`,
  },
};

export default END_POINTS;
