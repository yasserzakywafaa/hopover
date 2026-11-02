import { captureAfterScreens, shopifyPathsFor } from "../checker/afterScreens";

import { PipelineStep } from "../types";
import { loadSnapshot } from "../designer/designer";
import { setSummary } from "../../moves/moveService";

/**
 * Checker (brief §4). First part: screenshot the Shopify preview at the same
 * pages and widths as the Designer, so the merchant gets a before/after.
 * Similarity scoring and the data checks come next.
 */
export const checkerStep: PipelineStep = {
  name: "checker",
  run: async ({ move, log, progress }) => {
    if (!move.shopify) return { outcome: "blocked", reason: "No Shopify preview store to check" };
    if (!move.snapshotKey) return { outcome: "blocked", reason: "No snapshot from the Reader" };

    const snapshot = await loadSnapshot(move.snapshotKey);
    const roles = move.summary?.design?.screens ?? [];
    const paths = shopifyPathsFor(snapshot, roles);
    await progress(0, Object.keys(paths).length + 1, "after");
    const captured = await captureAfterScreens(
      move.shopify.storeDomain,
      move.shopify.previewPassword,
      paths,
      `moves/${move._id.toHexString()}`,
      log,
    );
    await setSummary(move._id, { compare: { roles: captured } });

    return { outcome: "done", set: { status: "preview_ready" } };
  },
};
