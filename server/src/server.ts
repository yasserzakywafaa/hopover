import { closeDatabase, databaseInit } from "./models/mongoDb";
import express, { NextFunction, Request, Response } from "express";

import CONFIG from "./config";
import { agendaInit } from "./services/agenda/agendaService";
import authRoutes from "./routes/authRoutes";
import compression from "compression";
import contactRoutes from "./routes/contactRoutes";
import cookieParser from "cookie-parser";
import dashboardRoutes from "./routes/dashboardRoutes";
import handleCorsConfig from "./cors-config";
import helmet from "helmet";
import { initializePassport } from "./services/passportService";
import openaiRoutes from "./routes/openaiRoutes";
import paymentWebhooksRouter from "./routes/paymentsWebhooksRoutes";
import paymentsRoutes from "./routes/paymentsRoutes";
import rateLimit from "express-rate-limit";
import scheduleRoutes from "./routes/scheduleRoutes";
import testRoutes from "./routes/testRoutes";

const expressApp = express();

const getPort = (): string | undefined => {
  // If process.env.PORT is set, use it.
  if (process.env.PORT) return process.env.PORT;

  switch (true) {
    case CONFIG.IS_DEV:
      return CONFIG.DEV_PORT;
    case CONFIG.IS_PROD:
      return CONFIG.PROD_PORT;
    default:
      return "16002";
  }
};
const PORT = getPort();

// CORS configuration
handleCorsConfig(expressApp);

// Place here because Stripe gateway need the request raw body
// which is manipulated but the "express.json()" middleware
expressApp.use(paymentWebhooksRouter);

// Security middleware
expressApp.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        ...helmet.contentSecurityPolicy.getDefaultDirectives(),
        "img-src": ["'self'", CONFIG.APP_URL],
      },
    },
  }),
);
expressApp.disable("x-powered-by");

// Middleware
expressApp.use(express.json({ limit: "5mb" }));
expressApp.use(cookieParser());
// Configure compression to skip SSE streams
expressApp.use(
  compression({
    filter: (req: Request, res: Response) => {
      // Don't compress SSE streams - check the request path
      if (req.path.includes("/project-stream")) {
        return false;
      }
      // Use default compression filter for other responses
      return compression.filter(req, res);
    },
  }),
);
expressApp.use(express.urlencoded({ extended: true, limit: "5mb" }));
// Trusts the first proxy in the X-Forwarded-For header
expressApp.set("trust proxy", 1);

const resolveRateLimitMax = (): number => {
  if (CONFIG.IS_LOCAL || CONFIG.IS_DEV) {
    const devMax = Number(process.env.RATE_LIMIT_MAX ?? 0);
    return devMax > 0 ? devMax : 10_000;
  }
  return CONFIG.RATE_LIMIT_MAX;
};

const rateLimitMax = resolveRateLimitMax();
if (rateLimitMax > 0) {
  const limiter = rateLimit({
    windowMs: CONFIG.RATE_LIMIT_WINDOW_MS,
    max: rateLimitMax,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: "Too many requests, please try again later." },
  });
  expressApp.use(limiter);
}

// OAuth strategies throw without client IDs, so only start Passport when configured.
if (CONFIG.GOOGLE_OAUTH_CLIENT_ID || CONFIG.LINKEDIN_CLIENT_ID) {
  initializePassport();
}

// Health check (Railway healthcheck path)
let isDatabaseUp = false;
expressApp.get("/health", (_req: Request, res: Response) => {
  res.status(200).json({
    ok: true,
    db: isDatabaseUp ? "up" : "down",
    env: CONFIG.NODE_ENV,
  });
});

// Mount API routes
expressApp.use(testRoutes);
expressApp.use(authRoutes);
expressApp.use(openaiRoutes);
expressApp.use(contactRoutes);
expressApp.use(paymentsRoutes);
expressApp.use(scheduleRoutes);
expressApp.use(dashboardRoutes);

// 404 Handler
expressApp.use((req: Request, res: Response) => {
  res.status(404).json({ error: "🙁 Endpoint not found" });
});

// Central error handler
expressApp.use(
  (err: Error, req: Request, res: Response, next: NextFunction) => {
    console.error(`❌ [${new Date().toISOString()}] Error: ${err.stack}`);
    res.status(500).json({
      error: CONFIG.IS_PROD ? "❌ Internal server error" : err.message,
      stack: CONFIG.IS_DEV ? err.stack : undefined,
    });
  },
);

const startServer = async () => {
  try {
    // Listen first so /health answers even when a dependency is down.
    const server = expressApp.listen(PORT, (): void => {
      console.log("🎯 Server running on:>>>", {
        PORT,
        ENVIRONMENT: CONFIG.NODE_ENV,
      });
    });

    // Graceful shutdown
    const shutdown = async (signal: string) => {
      console.log(`Received ${signal}, shutting down...`);
      server.close(async () => {
        // Add any cleanup tasks here
        await closeDatabase();
        console.log("🚪 HTTP server closed!");
        process.exit(0);
      });
    };

    // Handle graceful shutdown
    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);

    try {
      await databaseInit();
      isDatabaseUp = true;
      await agendaInit();
    } catch (error) {
      console.error("❌ Database/Agenda init failed:", error);
    }
  } catch (error) {
    console.error("🤓  Server startup error:", error);
  }
};

startServer(); // Call the async function to start the server

module.exports = expressApp;
