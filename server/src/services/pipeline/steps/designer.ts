import { designFromSnapshot, loadSnapshot } from "../designer/designer";

import { PipelineStep } from "../types";
import { addModelCost } from "../../moves/moveService";

/** Designer (brief §4): screenshots + HTML of the old site → Dawn theme configuration. */
export const designerStep: PipelineStep = {
  name: "designer",
  run: async ({ move, log }) => {
    if (!move.snapshotKey) return { outcome: "blocked", reason: "No snapshot from the Reader" };
    const snapshot = await loadSnapshot(move.snapshotKey);
    const prefix = `moves/${move._id.toHexString()}`;
    const result = await designFromSnapshot(snapshot, prefix, log);
    if (result.aiCostUsd) await addModelCost(move._id, result.aiCostUsd);

    return {
      outcome: "done",
      set: {
        designKey: `${prefix}/design.json`,
        themeKey: `${prefix}/theme/manifest.json`,
        designNotes: result.notes,
      },
    };
  },
};
