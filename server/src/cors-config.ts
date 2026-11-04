import CONFIG from "./config";
import { Express, RequestHandler } from "express";
import { createCors } from "@yasserzakywafaa/server-core";

const getAllowedOrigins = (): string[] => {
  const {
    IS_LOCAL,
    IS_DEV,
    PUBLIC_URLS_CLIENT_DEV,
    IS_PROD,
    PUBLIC_URLS_CLIENT_PROD,
  } = CONFIG;
  const parse = (value: string) =>
    value.split(",").map((origin) => origin.trim()).filter(Boolean);

  if (IS_LOCAL) {
    return [...new Set([CONFIG.LOCAL_CLIENT_URL ?? "http://localhost:1600", ...parse(PUBLIC_URLS_CLIENT_DEV ?? "")])];
  }
  if (IS_DEV && PUBLIC_URLS_CLIENT_DEV) {
    return parse(PUBLIC_URLS_CLIENT_DEV);
  }
  if (IS_PROD && PUBLIC_URLS_CLIENT_PROD) {
    return parse(PUBLIC_URLS_CLIENT_PROD);
  }

  return ["https://www.hopover.net", "https://hopover.net", "https://hopover.vercel.app"];
};

const allowedOrigins = getAllowedOrigins();

const corsConfig = createCors({
  allowedOrigins,
  allowRequestsWithoutOrigin: true,
  vercelPreview: {
    enabled: true,
    hostnameSuffix: ".vercel.app",
    secret: process.env.PREVIEW_SECRET,
    secretHeader: "x-preview-secret",
    requireSecret: true,
  },
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: [
    "Content-Type",
    "Authorization",
    "X-Custom-Header",
    "X-Preview-Secret",
  ],
  credentials: true,
  optionsSuccessStatus: 204,
  onDeniedOrigin: (origin) => {
    console.error(`❌ Not allowed by CORS: ${origin}`);
  },
});

/**
 * server-core treats every *.vercel.app origin as a preview, including our
 * old production host (hopover.vercel.app). Explicitly allowed origins skip the
 * preview-secret check; only unlisted preview hosts must send the secret.
 */
export const verifyPreviewSecret: RequestHandler = (request, response, next) => {
  const origin = request.headers.origin;
  if (typeof origin === "string" && allowedOrigins.includes(origin)) {
    next();
    return;
  }
  corsConfig.verifyPreviewSecret(request, response, next);
};

const handleCorsConfig = (expressApp: Express): void => {
  expressApp.use(corsConfig.middleware);
  expressApp.options("*", corsConfig.preflightMiddleware);
  expressApp.use(verifyPreviewSecret);
};

export default handleCorsConfig;
