import { PipelineStep } from "../types";

/** Mover: implemented in a following PR (see PLAN.md). */
export const moverStep: PipelineStep = {
  name: "mover",
  run: async () => ({ outcome: "blocked", reason: "Mover step not implemented yet" }),
};
