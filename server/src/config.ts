import dotenv from "dotenv";
import path from "path";

dotenv.config();

const CONFIG = {
  DEV_PORT: process.env.DEV_PORT,
  PROD_PORT: process.env.PROD_PORT,

  // Environment
  NODE_ENV: process.env.NODE_ENV,
  IS_LOCAL: process.env.NODE_ENV === "local",
  IS_DEV: process.env.NODE_ENV === "development",
  IS_PROD: process.env.NODE_ENV === "production",
  LOCAL_CLIENT_URL: process.env.LOCAL_CLIENT_URL,
  LOCAL_SERVER_URL: process.env.LOCAL_SERVER_URL,

  // Public URLs
  PUBLIC_URLS_SERVER_DEV: process.env.PUBLIC_URLS_SERVER_DEV,
  PUBLIC_URLS_SERVER_PROD: process.env.PUBLIC_URLS_SERVER_PROD,
  PUBLIC_URLS_CLIENT_DEV: process.env.PUBLIC_URLS_CLIENT_DEV,
  PUBLIC_URLS_CLIENT_PROD: process.env.PUBLIC_URLS_CLIENT_PROD,

  //  Encryption
  ENCRYPTION_PASSWORD: process.env.ENCRYPTION_PASSWORD,
  ENCRYPTION_SALT: process.env.ENCRYPTION_SALT,

  // Paths
  FRONTEND_DEV_PATH: path.resolve("../web/public"),
  FRONTEND_BUILD_PATH: path.resolve("../web/dist"),
  SERVE_STATIC_CONTENT: process.env.SERVE_STATIC_CONTENT,


  // OpenRouter (primary AI provider)
  OPENROUTER_API_KEY:
    process.env.NODE_ENV === "development"
      ? process.env.OPENROUTER_API_KEY_DEV
      : process.env.OPENROUTER_API_KEY_PROD,
  OPENROUTER_MODEL_NAME: "mistralai/devstral-2512:free",
  // OPENROUTER_MODEL_NAME: "xiaomi/mimo-v2-flash:free",
  OPENROUTER_DEFAULT_MODEL_NAME: "openai/gpt-5-mini",
  OPENROUTER_WEB_BROWSE_MODEL:
    process.env.OPENROUTER_WEB_BROWSE_MODEL || "openai/gpt-5-mini:online",

  // Database
  MONGODB_URI: process.env.MONGODB_URI,
  MONGODB_URI_DEV: process.env.MONGODB_URI_DEV,
  MONGODB_URI_PROD: process.env.MONGODB_URI_PROD,

  // Hosting
  HOST_AWS_S3_BUCKET_NAME: process.env.HOST_AWS_S3_BUCKET_NAME,
  HOST_AWS_S3_KEY_PREFIX_DEV: process.env.HOST_AWS_S3_KEY_PREFIX_DEV,
  HOST_AWS_S3_KEY_PREFIX_PROD: process.env.HOST_AWS_S3_KEY_PREFIX_PROD,
  HOST_AWS_ACCESS_KEY: process.env.HOST_AWS_ACCESS_KEY,
  HOST_AWS_SECRET_KEY: process.env.HOST_AWS_SECRET_KEY,
  HOST_AWS_REGION: process.env.HOST_AWS_REGION,

  // --- Email Service ---
  SMTP: process.env.SMTP,
  SMTP_PORT: process.env.SMTP_PORT,
  EMAIL: process.env.EMAIL,

  // Contact form anti-spam (Cloudflare Turnstile secret; the site key is REACT_APP_TURNSTILE_SITE_KEY on the web app)
  TURNSTILE_SECRET_KEY: process.env.TURNSTILE_SECRET_KEY ?? "",
  CONTACT_RATE_LIMIT_MAX: Number(process.env.CONTACT_RATE_LIMIT_MAX) || 5,
  CONTACT_RATE_LIMIT_WINDOW_MS: Number(process.env.CONTACT_RATE_LIMIT_WINDOW_MS) || 10 * 60_000,
  EMAIL_PASSWORD: process.env.EMAIL_PASSWORD,
  // Gmail OAuth2 for Google
  GMAIL_SENDER: process.env.GMAIL_SENDER,
  GMAIL_FORWARD_TO: process.env.GMAIL_FORWARD_TO,
  GMAIL_CLIENT_ID: process.env.GMAIL_CLIENT_ID,
  GMAIL_CLIENT_SECRET: process.env.GMAIL_CLIENT_SECRET,
  GMAIL_REFRESH_TOKEN: process.env.GMAIL_REFRESH_TOKEN,

  // Analytics
  GOOGLE_ANALYTICS_MEASUREMENT_ID: process.env.GOOGLE_ANALYTICS_MEASUREMENT_ID,
  GOOGLE_ANALYTICS_API_SECRET: process.env.GOOGLE_ANALYTICS_API_SECRET,
  GOOGLE_ANALYTICS_TRACKING_URL: (MEASUREMENT_ID: string, API_SECRET: string) =>
    `https://www.google-analytics.com/mp/collect?measurement_id=${MEASUREMENT_ID}&api_secret=${API_SECRET}`,

  // Stripe [TEST]
  STRIPE_TEST_PUB_KEY: process.env.STRIPE_TEST_PUB_KEY,
  STRIPE_TEST_SECRET_KEY: process.env.STRIPE_TEST_SECRET_KEY,
  STRIPE_TEST_WEBHOOK_SECRET: process.env.STRIPE_TEST_WEBHOOK_SECRET,

  // Stripe [LIVE]
  STRIPE_LIVE_PUB_KEY: process.env.STRIPE_LIVE_PUB_KEY,
  STRIPE_LIVE_SECRET_KEY: process.env.STRIPE_LIVE_SECRET_KEY,
  STRIPE_LIVE_WEBHOOK_SECRET: process.env.STRIPE_LIVE_WEBHOOK_SECRET,

  // Internal admin endpoints (scripts). The dashboard uses a signed-in admin instead.
  ADMIN_API_KEY: process.env.ADMIN_API_KEY,

  // Staff login (optional until the keys are set)
  JWT_SECRET: process.env.JWT_SECRET,
  GOOGLE_OAUTH_CLIENT_ID: process.env.GOOGLE_OAUTH_CLIENT_ID,
  GOOGLE_OAUTH_CLIENT_SECRET: process.env.GOOGLE_OAUTH_CLIENT_SECRET,
  LINKEDIN_CLIENT_ID: process.env.LINKEDIN_CLIENT_ID,
  LINKEDIN_CLIENT_SECRET: process.env.LINKEDIN_CLIENT_SECRET,
  OAUTH_CALLBACK_URL: (baseURL: string, userId: string, provider: string) =>
    `${baseURL}/login?authStatus=success&provider=${provider}&userId=${userId}`,
  TWILIO_ACCOUNT_SID: process.env.TWILIO_ACCOUNT_SID,
  TWILIO_AUTH_TOKEN: process.env.TWILIO_AUTH_TOKEN,
  TWILIO_VERIFY_SERVICE_SID: process.env.TWILIO_VERIFY_SERVICE_SID,
  PHONE_OTP_EXPIRY_SECONDS: Number(process.env.PHONE_OTP_EXPIRY_SECONDS) || 300,
  PHONE_OTP_MAX_ATTEMPTS: Number(process.env.PHONE_OTP_MAX_ATTEMPTS) || 5,
  // Optional static login code for a short list of admin numbers (see
  // services/otpBypass.ts). Off unless both are set.
  OTP_BYPASS_PHONES: process.env.OTP_BYPASS_PHONES,
  OTP_BYPASS_CODE: process.env.OTP_BYPASS_CODE,

  // AI Token Limits (1 token ≈ 0.75 words, 1 word ≈ 1.33 tokens)
  AI_MAX_TOKENS: {
    URL_FETCH: 2000, // URL data fetching
    DEFAULT: 4000, // Default for general content
  },
  // App Main URL (emails, Stripe/Shopify return links)
  APP_URL: process.env.LOCAL_CLIENT_URL || process.env.APP_URL || "https://www.hopover.net",
  /** This API's public URL (Shopify downloads the theme ZIP and logo from it). */
  SERVER_URL:
    process.env.LOCAL_SERVER_URL ||
    process.env.SERVER_URL ||
    (process.env.PUBLIC_URLS_SERVER_PROD ?? "").split(",")[0].trim() ||
    (process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : ""),

  // Rate limiting (see server.ts)
  RATE_LIMIT_WINDOW_MS: Number(process.env.RATE_LIMIT_WINDOW_MS ?? 15 * 60 * 1000),
  RATE_LIMIT_MAX: Number(process.env.RATE_LIMIT_MAX ?? 500),

};

export default CONFIG;
