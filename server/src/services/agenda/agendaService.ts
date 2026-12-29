import { Agenda, InMemoryNotificationChannel, exponential } from "agenda";
import { MongoBackend } from "@agendajs/mongo-backend";
import { MongoClient } from "mongodb";
import { getDatabaseName, getMongoDbUri } from "../../models/mongoDb";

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
    // A connection of our own: Agenda would close one it opened itself when it stops, and a
    // failed one would crash the server instead of landing in the catch below.
    const client = await MongoClient.connect(getMongoDbUri());
    // By name: the connection string has none, and the driver would then use "test", which
    // development and production on the same cluster would share.
    const backend = new MongoBackend({ mongo: client.db(getDatabaseName()), collection: "agenda_jobs" });
    await backend.connect();
    agenda = new Agenda({
      backend,
      // Runs a job saved here right away instead of at the next check.
      notificationChannel: new InMemoryNotificationChannel(),
      processEvery: "5 seconds",
      maxConcurrency: 4,
    });
    agenda.on("error", (error) => console.error("❌  Agenda error:", error));
    // Imported here to avoid a require cycle (orchestrator uses getAgenda()).
    const { registerPipelineJobs } = await import("../pipeline/orchestrator");
    registerPipelineJobs();
    // Launch offer: keep started free moves, give back spots held 7 days without a start.
    const { sweepFreeClaims } = await import("../promo/freeLaunch");
    agenda.define("free-launch-sweep", async () => {
      const { started, released } = await sweepFreeClaims();
      if (started || released) console.log(`🎁 Free launch sweep: ${started} started, ${released} released`);
    });
    // Shopify's shop/redact. Kept trying for about 25 days (30 are allowed); a finished job leaves no shop name behind.
    const { REDACT_JOB, redactShop } = await import("../shopify/privacy");
    agenda.define<{ shop: string; requestedAt: Date }>(REDACT_JOB, (job) => redactShop(job.attrs.data.shop, new Date(job.attrs.data.requestedAt)), {
      concurrency: 1,
      lockLifetime: 45 * 60 * 1000,
      backoff: exponential({ delay: 60_000, factor: 2, maxDelay: 6 * 3_600_000, maxRetries: 105 }),
      removeOnComplete: true,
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
