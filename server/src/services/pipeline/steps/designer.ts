import { PipelineStep } from "../types";

/** Designer: implemented in a following PR (see PLAN.md). */
export const designerStep: PipelineStep = {
  name: "designer",
  run: async () => ({ outcome: "blocked", reason: "Designer step not implemented yet" }),
};
