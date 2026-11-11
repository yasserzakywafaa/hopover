import Agenda from "agenda";
import { getMongoDbUri } from "../../models/mongoDb";

/**
 * Agenda (MongoDB-backed) runs the pipeline jobs for week 1.
 * See DECISIONS.md: no Redis/BullMQ until paid launch.
 */
let agenda: Agenda | undefined;

const agendaInit = async (): Promise<void> => {
  if (agenda) return;
  if (!getMongoDbUri()) {
    console.warn("⚠️ No MongoDB URI: background jobs disabled");
    return;
  }
  try {
    agenda = new Agenda({
      db: { address: getMongoDbUri(), collection: "agenda_jobs" },
      processEvery: "5 seconds",
      maxConcurrency: 4,
    });
    // Imported here to avoid a require cycle (orchestrator uses getAgenda()).
    const { registerPipelineJobs } = await import("../pipeline/orchestrator");
    registerPipelineJobs();
    // Launch offer: keep started free moves, give back spots held 7 days without a start.
    const { sweepFreeClaims } = await import("../promo/freeLaunch");
    agenda.define("free-launch-sweep", async () => {
      const { started, released } = await sweepFreeClaims();
      if (started || released) console.log(`🎁 Free launch sweep: ${started} started, ${released} released`);
    });
    if (process.env.RUN_JOBS !== "false") {
      await agenda.start();
      await agenda.every("1 hour", "free-launch-sweep");
    }
    console.log("✅  Agenda has been initialized!");
  } catch (error) {
    console.error("❌  Error initializing Agenda:", error);
  }
};

const getAgenda = (): Agenda => {
  if (!agenda) {
    throw new Error("❌ Agenda is not initialized. Call agendaInit() first.");
  }
  return agenda;
};

const stopAgenda = async (): Promise<void> => {
  if (agenda) await agenda.stop();
};

export { agenda, agendaInit, getAgenda, stopAgenda };
