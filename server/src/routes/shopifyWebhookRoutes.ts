import express, { Router } from "express";

import END_POINTS from "../models/endpoints";
import { shopifyWebhookHandler } from "../controllers/ShopifyWebhookController";

const shopifyWebhookRouter = Router();

// Mounted before express.json(): the signature is over the raw body.
shopifyWebhookRouter.post(END_POINTS.SHOPIFY.WEBHOOKS, express.raw({ type: () => true, limit: "1mb" }), shopifyWebhookHandler);

export default shopifyWebhookRouter;
