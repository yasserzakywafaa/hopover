import { Document, Filter, ObjectId } from "mongodb";
import { Move } from "../../models/types";
import { DBCollectionsEnum, getCollection } from "../../models/mongoDb";

export type AdminJobState = "running" | "failed" | "scheduled" | "completed";

export interface JobClock {
  lockedAt?: Date | null;
  failedAt?: Date | null;
  lastFinishedAt?: Date | null;
  nextRunAt?: Date | null;
}

/** running wins, then a failure newer than the last success, then a future run, else completed. */
export const jobState = (job: JobClock, now = Date.now()): AdminJobState => {
  if (job.lockedAt) return "running";
  if (job.failedAt && (!job.lastFinishedAt || new Date(job.failedAt).getTime() > new Date(job.lastFinishedAt).getTime())) {
    return "failed";
  }
  if (job.nextRunAt && new Date(job.nextRunAt).getTime() >= now - 1000) return "scheduled";
  return "completed";
};

const notRunning: Filter<Document> = { lockedAt: { $not: { $type: "date" } } };
const failedExpr: Filter<Document> = {
  failedAt: { $type: "date" },
  $expr: { $gt: ["$failedAt", { $ifNull: ["$lastFinishedAt", new Date(0)] }] },
};

export const jobStateFilter = (state: AdminJobState, now = new Date()): Filter<Document> => {
  if (state === "running") return { lockedAt: { $type: "date" } };
  if (state === "failed") return { ...notRunning, ...failedExpr };
  if (state === "scheduled") return { ...notRunning, nextRunAt: { $gte: now }, $nor: [failedExpr] };
  return { ...notRunning, $nor: [failedExpr, { nextRunAt: { $gte: now } }] };
};

export const listAdminJobs = async (options: { name?: string; state?: string; pageNumber: number; pageSize: number }) => {
  const query: Filter<Document> = {};
  if (options.name?.trim()) query.name = options.name.trim();
  if (options.state && ["running", "failed", "scheduled", "completed"].includes(options.state)) {
    Object.assign(query, jobStateFilter(options.state as AdminJobState));
  }
  const collection = getCollection<Document>(DBCollectionsEnum.agendaJobs);
  const totalCount = await collection.countDocuments(query);
  const jobs = await collection
    .find(query, { projection: { name: 1, data: 1, nextRunAt: 1, lastRunAt: 1, lastFinishedAt: 1, failedAt: 1, failCount: 1, failReason: 1, lockedAt: 1 } })
    .sort({ nextRunAt: -1, lastFinishedAt: -1 })
    .skip((options.pageNumber - 1) * options.pageSize)
    .limit(options.pageSize)
    .toArray();

  const moveIds = jobs
    .map((job) => (job.data as { moveId?: string } | undefined)?.moveId)
    .filter((id): id is string => typeof id === "string" && ObjectId.isValid(id))
    .map((id) => new ObjectId(id));
  const related = moveIds.length
    ? await getCollection<Move>(DBCollectionsEnum.moves)
        .find({ _id: { $in: moveIds } }, { projection: { email: 1, sourceUrl: 1 } })
        .toArray()
    : [];
  const byId = new Map(related.map((move) => [move._id!.toHexString(), move]));

  return {
    results: jobs.map((job) => {
      const moveId = (job.data as { moveId?: string } | undefined)?.moveId;
      const move = moveId ? byId.get(moveId) : undefined;
      return {
        _id: job._id,
        name: job.name,
        moveId,
        email: move?.email,
        sourceUrl: move?.sourceUrl,
        state: jobState(job as JobClock),
        nextRunAt: job.nextRunAt,
        lastRunAt: job.lastRunAt,
        lastFinishedAt: job.lastFinishedAt,
        failCount: job.failCount ?? 0,
        failReason: job.failReason,
        lockedAt: job.lockedAt,
      };
    }),
    paging: {
      pageNumber: options.pageNumber,
      pageSize: options.pageSize,
      totalCount,
      totalPagesCount: Math.ceil(totalCount / options.pageSize),
    },
  };
};
