import { PipelineStep } from "../types";

/** Checker: implemented in a following PR (see PLAN.md). */
export const checkerStep: PipelineStep = {
  name: "checker",
  run: async () => ({ outcome: "blocked", reason: "Checker step not implemented yet" }),
};
