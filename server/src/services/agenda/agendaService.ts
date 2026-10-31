import Agenda from "agenda";
import { getMongoDbUri } from "../../models/mongoDb";

/**
 * Agenda (MongoDB-backed) runs the pipeline jobs for week 1.
 * See DECISIONS.md: no Redis/BullMQ until paid launch.
 */
let agenda: Agenda | undefined;

const agendaInit = async (): Promise<void> => {
  if (agenda) return;
  try {
    agenda = new Agenda({
      db: { address: getMongoDbUri(), collection: "agenda_jobs" },
      processEvery: "5 seconds",
    });
    await agenda.start();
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
