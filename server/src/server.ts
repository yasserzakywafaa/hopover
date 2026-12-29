import { logPoolReadiness } from "./services/shopify/poolHealth";
import { migrateLegacyTokens } from "./services/shopify/merchantTokens";
import { closeDatabase, database, databaseInit } from "./models/mongoDb";
import { createBlogMcp } from "@yasserzakywafaa/server-core";
import { checkStripeTierPrices } from "./services/payments/tierPrices";
import express, { NextFunction, Request, Response } from "express";

import CONFIG from "./config";
import { agendaInit, stopAgenda } from "./services/agenda/agendaService";
import { requeueRunningJobs } from "./services/pipeline/orchestrator";
import compression from "compression";
import adminRoutes from "./routes/adminRoutes";
import assetsRoutes from "./routes/assetsRoutes";
import authRoutes from "./routes/authRoutes";
import contactRoutes from "./routes/contactRoutes";
import cookieParser from "cookie-parser";
import handleCorsConfig from "./cors-config";
import helmet from "helmet";
import movesRoutes from "./routes/movesRoutes";
import paymentsRoutes from "./routes/paymentsRoutes";
import shopifyWebhookRoutes from "./routes/shopifyWebhookRoutes";
import END_POINTS from "./models/endpoints";
import { stripeWebhookHandler } from "./controllers/PaidMoveController";
import { initializePassport } from "./services/passportService";
import rateLimit from "express-rate-limit";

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

// Security middleware
expressApp.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        ...helmet.contentSecurityPolicy.getDefaultDirectives(),
        "img-src": ["'self'", CONFIG.APP_URL, "https://*.googleusercontent.com", "https://media.licdn.com"],
      },
    },
  }),
);
expressApp.disable("x-powered-by");

// Middleware
// Stripe signs the raw body: the webhook must be parsed before express.json().
expressApp.post(END_POINTS.PAYMENTS.WEBHOOK, express.raw({ type: "application/json", limit: "1mb" }), stripeWebhookHandler);
// Shopify too.
expressApp.use(shopifyWebhookRoutes);
expressApp.use(express.json({ limit: "5mb" }));
expressApp.use(cookieParser());
// Configure compression to skip SSE streams
expressApp.use(
  compression({
    filter: (req: Request, res: Response) => {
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
expressApp.use(assetsRoutes);
expressApp.use(authRoutes);
expressApp.use(contactRoutes);
expressApp.use(paymentsRoutes);
expressApp.use(movesRoutes);
expressApp.use(adminRoutes);
// Blog: MCP connector for AI tools (Claude, ChatGPT…) + public read API, from server-core.
// Settings from env: MCP_KEYS, MCP_SITE_NAME, MCP_SITE_ABOUT, BLOG_LANGUAGES (see MCP.md).
expressApp.use(createBlogMcp({ getDb: () => database, siteUrl: CONFIG.APP_URL }));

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
    initializePassport();
    // Listen first so /health answers even when a dependency is down.
    const server = expressApp.listen(PORT, (): void => {
      console.log("🎯 Server running on:>>>", {
        PORT,
        ENVIRONMENT: CONFIG.NODE_ENV,
      });
    });
    // Warm the tier price cache and say in the logs if a Stripe price doesn't match the page.
    void checkStripeTierPrices().catch(() => undefined);

    // Graceful shutdown
    const shutdown = async (signal: string) => {
      console.log(`Received ${signal}, shutting down...`);
      // Hand half-done steps to the next container right away instead of
      // waiting for their lock to expire.
      try {
        await stopAgenda();
        const requeued = await requeueRunningJobs();
        if (requeued) console.log(`↩️  Re-queued ${requeued} running job(s) for the next container`);
      } catch (error) {
        console.error("❌ Agenda stop failed:", error);
      }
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
      // Not awaited: a slow Shopify answer must not hold up the start.
      void migrateLegacyTokens().catch((error) => console.error("🔑 Token migration failed:", (error as Error).message));
      void logPoolReadiness();
    } catch (error) {
      console.error("❌ Database/Agenda init failed:", error);
    }
  } catch (error) {
    console.error("🤓  Server startup error:", error);
  }
};

startServer(); // Call the async function to start the server

module.exports = expressApp;
