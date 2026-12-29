import { CommerceApiError, checkApiKey } from "../services/pipeline/sources/squarespace/commerceApi";
import { CsvError, parseProductCsv } from "../services/pipeline/sources/squarespace/productCsv";
import { FullMoveError, applyStripeEvent, connectDevStore, connectStore, markPaid, setProductSource, setThemeAccessPassword, startFullMove } from "../services/moves/fullMove";
import { getJson, putObject } from "../services/storage/objectStore";
import multer from "multer";
import { NextFunction, Request, Response } from "express";
import { PAID_TIERS, PaidTier } from "../models/types";
import { PaymentError, createCheckout, parseWebhook } from "../services/payments/checkout";
import { exchangeCode, saveMerchantToken } from "../services/shopify/merchantTokens";
import { authorizeUrl, normaliseShop, verifyShopifyHmac } from "../services/shopify/oauth";
import { devStores, isShopifyConfigured } from "../services/shopify/shopifyClient";
import { disconnectedStep, getMoveById, getMoveByToken, toPublicMove, updateMove } from "../services/moves/moveService";
import { decryptSecret, encryptSecret, signPayload, verifyPayload } from "../services/security/secretBox";

import CONFIG from "../config";
import { FreeLaunchError, LaunchOfferStatus, claimFreeMove, getOfferStatus } from "../services/promo/freeLaunch";
import { ObjectId } from "mongodb";
import { enqueueMoveStep } from "../services/pipeline/orchestrator";
import { isWellFormedToken } from "../services/moves/moveToken";

/** Loads the move from the private link token, or answers 404. */
const moveFromToken = async (request: Request, response: Response) => {
  const token = String(request.params.token ?? request.query.token ?? "");
  if (!isWellFormedToken(token)) {
    response.status(404).json({ error: "not_found" });
    return null;
  }
  const move = await getMoveByToken(token);
  if (!move) {
    response.status(404).json({ error: "not_found" });
    return null;
  }
  return { move, token };
};

const sendError = (response: Response, error: unknown, next: NextFunction) => {
  if (error instanceof PaymentError || error instanceof FullMoveError) return void response.status(error.status).json({ error: error.code });
  next(error);
};

/** POST /api/v1/moves/:token/checkout → { url } (Stripe Checkout). */
export const checkoutHandler = async (request: Request, response: Response, next: NextFunction) => {
  try {
    const found = await moveFromToken(request, response);
    if (!found) return;
    const checkout = await createCheckout(found.move, found.token);
    await updateMove(found.move._id, {
      payment: { status: "pending", tier: checkout.tier, amountTotal: checkout.amountTotal, currency: "usd", via: "stripe", sessionId: checkout.sessionId },
    });
    response.json({ url: checkout.url });
  } catch (error) {
    sendError(response, error, next);
  }
};

/** POST /api/v1/payments/webhook (raw body, Stripe signature). */
export const stripeWebhookHandler = async (request: Request, response: Response) => {
  let event;
  try {
    event = parseWebhook(request.body as Buffer, request.header("stripe-signature"));
  } catch (error) {
    const status = error instanceof PaymentError ? error.status : 400;
    return void response.status(status).json({ error: status === 503 ? "payments_not_configured" : "invalid_signature" });
  }
  try {
    const result = await applyStripeEvent(event);
    console.log(`💳 Stripe ${event.type}: ${result}`);
    response.json({ received: true });
  } catch (error) {
    // 500 makes Stripe retry later.
    console.error("Stripe webhook failed", error);
    response.status(500).json({ error: "webhook_failed" });
  }
};

/** GET /api/v1/shopify/install?token=…&shop=… → Shopify's install screen. */
export const shopifyInstallHandler = async (request: Request, response: Response, next: NextFunction) => {
  try {
    const found = await moveFromToken(request, response);
    if (!found) return;
    const back = (code: string) => response.redirect(`${CONFIG.APP_URL}/m/${found.token}?shop_error=${code}`);
    if (!isShopifyConfigured()) return back("not_configured");
    if (found.move.payment?.status !== "paid") return back("not_paid");
    const shop = normaliseShop(String(request.query.shop ?? ""));
    if (!shop) return back("invalid_shop");
    // The state carries the move and the private token (encrypted inside a signed payload), valid 30 minutes.
    const state = signPayload({ moveId: found.move._id.toHexString(), t: encryptSecret(found.token), shop }, 30 * 60_000);
    response.redirect(authorizeUrl(shop, state));
  } catch (error) {
    next(error);
  }
};

/** GET /api/v1/shopify/callback: verify Shopify's HMAC and our state, keep the offline token. */
export const shopifyCallbackHandler = async (request: Request, response: Response, next: NextFunction) => {
  try {
    const query = request.query as Record<string, string>;
    const state = verifyPayload<{ moveId: string; t: string; shop: string }>(String(query.state ?? ""));
    if (!state) return void response.status(400).send("This install link expired. Go back to your Hopover page and press Connect again.");
    const moveLink = decryptSecret(state.t);
    const back = (params: string) => response.redirect(`${CONFIG.APP_URL}/m/${moveLink}?${params}`);
    const shop = normaliseShop(String(query.shop ?? ""));
    if (!shop || shop !== state.shop || !verifyShopifyHmac(query)) return back("shop_error=invalid_request");
    if (!query.code) return back("shop_error=denied");
    const grant = await exchangeCode(shop, String(query.code));
    await saveMerchantToken(shop, grant);
    await connectStore(new ObjectId(state.moveId), shop, grant.scopes);
    back("connected=1");
  } catch (error) {
    next(error);
  }
};

/** POST /api/v1/moves/:token/theme-access { password } — also resumes a move that stopped at the theme. */
export const themeAccessHandler = async (request: Request, response: Response, next: NextFunction) => {
  try {
    const found = await moveFromToken(request, response);
    if (!found) return;
    const password = String(request.body?.password ?? "").trim();
    if (!/^shptka_[A-Za-z0-9]{16,}$/.test(password)) return void response.status(400).json({ error: "invalid_password" });
    await setThemeAccessPassword(found.move, password);
    const { move } = found;
    // A disconnected store needs reconnecting first: the password alone would only stop the move again.
    if (move.phase === "full" && move.status === "needs_person" && move.steps.mover.status === "blocked" && !disconnectedStep(move)) {
      await updateMove(move._id, { status: "moving", steps: { ...move.steps, mover: { ...move.steps.mover, status: "queued", error: undefined } } });
      await enqueueMoveStep(move._id, "mover");
    }
    response.json(toPublicMove((await getMoveById(move._id))!));
  } catch (error) {
    sendError(response, error, next);
  }
};

/** POST /api/v1/moves/:token/full → 202. */
export const startFullHandler = async (request: Request, response: Response, next: NextFunction) => {
  try {
    const found = await moveFromToken(request, response);
    if (!found) return;
    await startFullMove(found.move);
    response.status(202).json(toPublicMove((await getMoveById(found.move._id))!));
  } catch (error) {
    sendError(response, error, next);
  }
};

/** POST /api/v1/admin/moves/:id/mark-paid { tier? } — comps and tests. */
export const adminMarkPaidHandler = async (request: Request, response: Response, next: NextFunction) => {
  try {
    if (!ObjectId.isValid(String(request.params.id))) return void response.status(404).json({ error: "not_found" });
    const tier = (request.body?.tier as PaidTier) ?? "starter";
    if (!PAID_TIERS[tier]) return void response.status(400).json({ error: "invalid_tier" });
    await markPaid(new ObjectId(String(request.params.id)), { tier, amountTotal: 0, currency: "usd", via: "admin" });
    response.json({ ok: true });
  } catch (error) {
    next(error);
  }
};

/** POST /api/v1/admin/moves/:id/connect-dev-store { shop? } — tests: a pool dev store stands in for the merchant's. */
export const adminConnectDevStoreHandler = async (request: Request, response: Response, next: NextFunction) => {
  try {
    if (!ObjectId.isValid(String(request.params.id))) return void response.status(404).json({ error: "not_found" });
    const shop = normaliseShop(String(request.body?.shop ?? devStores()[0] ?? ""));
    if (!shop || !devStores().includes(shop)) return void response.status(400).json({ error: "not_a_pool_store" });
    await connectDevStore(new ObjectId(String(request.params.id)), shop);
    response.json({ ok: true, shop });
  } catch (error) {
    next(error);
  }
};

const csvUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024, files: 1 } });

/** The currency the preview read on the site (the CSV export has none). */
const siteCurrency = async (snapshotKey?: string) => {
  if (!snapshotKey) return undefined;
  const snapshot = await getJson<{ site?: { currency?: string } }>(snapshotKey).catch(() => undefined);
  return snapshot?.site?.currency;
};

/** POST /api/v1/moves/:token/source { kind: "api", apiKey } | { kind: "public" } */
export const sourceHandler = async (request: Request, response: Response, next: NextFunction) => {
  try {
    const found = await moveFromToken(request, response);
    if (!found) return;
    const { move } = found;
    if (move.phase === "full") return void response.status(409).json({ error: "already_running" });
    const kind = request.body?.kind;
    if (kind === "public") {
      await setProductSource(move._id, { kind: "public" });
    } else if (kind === "api") {
      const apiKey = String(request.body?.apiKey ?? "").trim();
      if (apiKey.length < 16 || apiKey.length > 200) return void response.status(422).json({ error: "invalid_api_key" });
      const checked = await checkApiKey(apiKey).catch((error) => {
        if (error instanceof CommerceApiError) return { ok: false as const, error: error.code };
        throw error;
      });
      if (!checked.ok) return void response.status(checked.error === "rate_limited" || checked.error === "upstream_error" ? 503 : 422).json({ error: checked.error });
      await setProductSource(move._id, {
        kind: "api",
        squarespaceApiKeyEnc: encryptSecret(apiKey),
        productsInSource: checked.productsInSource,
        hiddenProducts: checked.hiddenProducts,
      });
    } else {
      return void response.status(400).json({ error: "invalid_kind" });
    }
    response.json(toPublicMove((await getMoveById(move._id))!));
  } catch (error) {
    next(error);
  }
};

/** POST /api/v1/moves/:token/source/csv (multipart, field "file"): Squarespace product export. */
export const sourceCsvHandler = [
  csvUpload.single("file"),
  async (request: Request, response: Response, next: NextFunction) => {
    try {
      const found = await moveFromToken(request, response);
      if (!found) return;
      const { move } = found;
      if (move.phase === "full") return void response.status(409).json({ error: "already_running" });
      const file = (request as Request & { file?: Express.Multer.File }).file;
      if (!file?.buffer?.length) return void response.status(422).json({ error: "invalid_csv" });
      const text = file.buffer.toString("utf8");
      let parsed;
      try {
        parsed = parseProductCsv(text, { currency: await siteCurrency(move.snapshotKey), siteUrl: move.sourceUrl });
      } catch (error) {
        if (error instanceof CsvError) return void response.status(422).json({ error: "invalid_csv", detail: error.message });
        throw error;
      }
      if (!parsed.products.length) return void response.status(422).json({ error: "invalid_csv", detail: "No products in the file" });
      const csvKey = `moves/${move._id.toHexString()}/products.csv`;
      await putObject(csvKey, text, "text/csv");
      await setProductSource(move._id, { kind: "csv", csvKey, productsInSource: parsed.products.length, hiddenProducts: parsed.hidden });
      response.json(toPublicMove((await getMoveById(move._id))!));
    } catch (error) {
      next(error);
    }
  },
];

/** GET /api/v1/promo/launch → spots left in the launch offer (cached 60 s). */
let offerCache: { at: number; body: LaunchOfferStatus } | undefined;
export const launchOfferHandler = async (_request: Request, response: Response, next: NextFunction) => {
  try {
    if (!offerCache || Date.now() - offerCache.at > 60_000) offerCache = { at: Date.now(), body: await getOfferStatus() };
    response.set("Cache-Control", "public, max-age=60").json(offerCache.body);
  } catch (error) {
    next(error);
  }
};

/** POST /api/v1/moves/:token/claim-free { testimonialOk: true } → the move, paid at $0. */
export const claimFreeHandler = async (request: Request, response: Response, next: NextFunction) => {
  try {
    const found = await moveFromToken(request, response);
    if (!found) return;
    const claim = await claimFreeMove(found.move, request.body?.testimonialOk === true);
    offerCache = undefined;
    response.status(201).json({ ...toPublicMove((await getMoveById(found.move._id))!), freeClaim: { holdUntil: claim.holdUntil } });
  } catch (error) {
    if (error instanceof FreeLaunchError) return void response.status(error.status).json({ error: error.code });
    next(error);
  }
};
