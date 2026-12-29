import { LOW_SCORE } from "../checker/fidelity";
import { captureAfterScreens, shopifyPathsFor } from "../checker/afterScreens";

import { DesignCapture } from "../designer/types";
import { PipelineStep } from "../types";
import { getJson } from "../../storage/objectStore";
import { loadSnapshot } from "../designer/designer";
import { scoreFidelity } from "../checker/score";
import { moveToken, setSummary } from "../../moves/moveService";
import { sendPreviewReadyEmail, sendStoreMovedEmail } from "../../moves/moveEmails";
import { buildStoreReport } from "../checker/storeReport";
import { merchantToken } from "../../shopify/merchantTokens";
import { getAccessToken, useTokenSource } from "../../shopify/shopifyClient";
import { holdPreviewStore, releasePreviewStore } from "../../shopify/previewPool";

/**
 * Checker (brief §4): the judge. Screenshots the Shopify preview at the same
 * pages and widths as the Designer (before/after for the merchant), then
 * scores how closely it matches: visual similarity of each page plus
 * storefront checks (logo, colours, fonts, menu, …). A low score never
 * blocks the preview; it adds a note so a person takes a look.
 */
export const checkerStep: PipelineStep = {
  name: "checker",
  run: async ({ move, log, progress }) => {
    if (move.phase === "full") return checkFullMove({ move, log, progress });
    if (!move.shopify) return { outcome: "blocked", reason: "No Shopify preview store to check" };
    if (!move.snapshotKey) return { outcome: "blocked", reason: "No snapshot from the Reader" };
    const shop = move.shopify.storeDomain;
    // Rare: the store went to another move between Mover and Checker. The merchant can rebuild the preview.
    if (!(await holdPreviewStore(shop, move._id))) {
      log("preview store taken over before the check", { shop });
      return { outcome: "done", set: { status: "preview_ready", previewReplacedAt: new Date() } };
    }

    const snapshot = await loadSnapshot(move.snapshotKey);
    const prefix = `moves/${move._id.toHexString()}`;
    const roles = move.summary?.design?.screens ?? [];
    const paths = shopifyPathsFor(snapshot, roles);
    const total = Object.keys(paths).length + 1;
    await progress(0, total, "after");
    const captured = await captureAfterScreens(
      move.shopify.storeDomain,
      move.shopify.previewPassword,
      paths,
      prefix,
      log,
      (done) => progress(done, total, "after"),
    );
    await setSummary(move._id, { compare: { roles: captured.roles } });

    await progress(total - 1, total, "score");
    const design = move.designKey ? await getJson<DesignCapture>(move.designKey).catch(() => undefined) : undefined;
    const fidelity = await scoreFidelity({
      prefix,
      roles: captured.roles,
      facts: captured.facts,
      design: design?.pages ?? [],
      snapshot,
      log,
    });
    log("fidelity", { score: fidelity.score, failed: fidelity.checks.filter((c) => !c.ok).map((c) => c.key) });

    // Low score: still ready, with a note (replaced or dropped on a re-run).
    const summary: Parameters<typeof setSummary>[1] = { fidelity };
    const notes = move.summary?.notes ?? [];
    const others = notes.filter((n) => n.code !== "low_fidelity");
    if (fidelity.score < LOW_SCORE) {
      const failed = fidelity.checks.filter((c) => !c.ok).map((c) => c.key);
      summary.notes = [
        ...others,
        {
          code: "low_fidelity",
          detail: `The preview matches your current site at ${fidelity.score}/100${failed.length ? ` (to fix: ${failed.join(", ")})` : ""}. A person on our team will fine-tune it.`,
        },
      ];
    } else if (others.length !== notes.length) {
      summary.notes = others;
    }
    await setSummary(move._id, summary);

    // Built and checked: from now on another move may take this store over.
    await releasePreviewStore(shop, move._id);
    const token = moveToken(move);
    if (token) await sendPreviewReadyEmail(move, token).catch((error) => log("preview email failed", { error: String(error) }));
    return { outcome: "done", set: { status: "preview_ready" } };
  },
};

/** Full move: re-read the merchant's store, write the handover report, mark the move as moved. */
const checkFullMove: PipelineStep["run"] = async ({ move, log, progress }) => {
  if (!move.target?.shop) return { outcome: "blocked", reason: "The merchant's Shopify store is not connected" };
  if (!move.snapshotKey) return { outcome: "blocked", reason: "No snapshot from the Reader" };
  if (move.target.via === "oauth") {
    useTokenSource(move.target.shop, merchantToken);
    // As in the Mover: lost access stops the move for a reconnect (see the orchestrator), it does not fail the step.
    await getAccessToken(move.target.shop);
  }
  await progress(0, 1, "report");
  const snapshot = await loadSnapshot(move.snapshotKey);
  const fullReport = await buildStoreReport(move.target.shop, snapshot, move.target.themeId, move.productSource?.productsInSource, log);
  log("store report", { moved: fullReport.products.moved, mismatches: fullReport.mismatches.length });
  await setSummary(move._id, { fullReport });

  const token = moveToken(move);
  if (token) {
    const updated = { ...move, summary: { ...move.summary, fullReport } };
    await sendStoreMovedEmail(updated, token).catch((error) => log("moved email failed", { error: String(error) }));
  }
  return { outcome: "done", set: { status: "moved", fullFinishedAt: new Date() } };
};
