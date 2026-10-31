import { PipelineStep } from "../types";

/**
 * Mover: writes the snapshot and the Dawn theme into a Shopify development
 * store. Waits for Swissli's Shopify Partner access (Admin API app + dev stores).
 */
export const moverStep: PipelineStep = {
  name: "mover",
  run: async () => ({ outcome: "blocked", reason: "Mover waiting for Shopify Partner access (Admin API app and development stores)" }),
};
