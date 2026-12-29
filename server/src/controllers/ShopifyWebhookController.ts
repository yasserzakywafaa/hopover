import { PRIVACY_TOPICS, PrivacyTopic, handlePrivacyWebhook, verifyWebhookHmac } from "../services/shopify/privacy";
import { Request, Response } from "express";

/** POST /api/v1/shopify/webhooks: every topic in shopify.app.toml. The body is raw (it is what Shopify signs). */
export const shopifyWebhookHandler = async (request: Request, response: Response) => {
  // Our setup is wrong, not the request: 500 makes Shopify send it again.
  if (!process.env.SHOPIFY_CLIENT_SECRET) return void response.status(500).json({ error: "shopify_not_configured" });
  if (!verifyWebhookHmac(request.body, request.header("x-shopify-hmac-sha256"))) return void response.status(401).json({ error: "invalid_signature" });
  const topic = request.header("x-shopify-topic") as PrivacyTopic;
  if (!PRIVACY_TOPICS.includes(topic)) return void response.status(400).json({ error: "unknown_topic" });
  try {
    const payload = JSON.parse((request.body as Buffer).toString("utf8")) ?? {};
    if (!(await handlePrivacyWebhook(topic, payload))) return void response.status(400).json({ error: "invalid_payload" });
    response.json({ received: true });
  } catch (error) {
    if (error instanceof SyntaxError) return void response.status(400).json({ error: "invalid_payload" });
    console.error(`Shopify webhook ${topic} failed`, error);
    response.status(500).json({ error: "webhook_failed" });
  }
};
