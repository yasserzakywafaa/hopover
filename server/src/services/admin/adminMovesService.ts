import { Filter, ObjectId } from "mongodb";
import {
  MOVE_STEPS,
  Move,
  MovePhase,
  MoveStatus,
  MoveStepName,
  MoveTier,
} from "../../models/types";
import { DBCollectionsEnum, getCollection, getPaginatedDocuments } from "../../models/mongoDb";
import CONFIG from "../../config";
import { enqueueMoveStep, resumeStep } from "../pipeline/orchestrator";
import { getMoveById, moveToken, rebuildPreview } from "../moves/moveService";
import { getObject } from "../storage/objectStore";

export const MOVE_STATUSES: MoveStatus[] = ["running", "preview_ready", "needs_person", "failed", "moving", "moved"];
export const MOVE_TIERS: MoveTier[] = ["preview", "starter", "growth", "scale", "switch", "standard"];

export const escapeRegex = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export interface MovesListFilters {
  status?: string;
  phase?: string;
  tier?: string;
  paid?: string;
  from?: string;
  to?: string;
  search?: string;
  /** "true" lists the archived billing records together with the moves. */
  archived?: string;
}

export const buildMovesQuery = (filters: MovesListFilters): Filter<Move> => {
  const query: Filter<Move> = filters.archived === "true" ? {} : { archivedAt: { $exists: false } };
  if (filters.status && MOVE_STATUSES.includes(filters.status as MoveStatus)) {
    query.status = filters.status as MoveStatus;
  }
  if (filters.phase === "preview") {
    query.phase = { $ne: "full" } as Filter<MovePhase>;
    // A billing record has no phase: it must not pass for a preview.
    query.archivedAt = { $exists: false };
  }
  else if (filters.phase === "full") query.phase = "full";
  if (filters.tier && MOVE_TIERS.includes(filters.tier as MoveTier)) query.tier = filters.tier as MoveTier;
  if (filters.paid === "true" || filters.paid === "1") query["payment.status"] = "paid";

  const createdAt: { $gte?: Date; $lte?: Date } = {};
  if (filters.from && !Number.isNaN(Date.parse(filters.from))) createdAt.$gte = new Date(filters.from);
  if (filters.to && !Number.isNaN(Date.parse(filters.to))) createdAt.$lte = new Date(filters.to);
  if (createdAt.$gte || createdAt.$lte) query.createdAt = createdAt;

  const search = filters.search?.trim();
  if (search) {
    const pattern = new RegExp(`^${escapeRegex(search)}`, "i");
    query.$or = [{ email: pattern }, { sourceUrl: pattern }, { "target.shop": pattern }];
  }
  return query;
};

/** List projection: secrets and the live feed stay off the wire. */
export const ADMIN_MOVE_PROJECTION = {
  tokenHash: 0,
  tokenEnc: 0,
  "target.accessTokenEnc": 0,
  "target.themeAccessPasswordEnc": 0,
  "productSource.squarespaceApiKeyEnc": 0,
  "summary.live": 0,
};

export const stripMoveSecrets = (move: Move) => {
  const { tokenHash: _tokenHash, tokenEnc: _tokenEnc, target, productSource, ...rest } = move;
  const safeTarget = target
    ? (({ accessTokenEnc: _access, themeAccessPasswordEnc: _theme, ...kept }) => kept)(target)
    : undefined;
  const safeSource = productSource
    ? (({ squarespaceApiKeyEnc: _key, ...kept }) => kept)(productSource)
    : undefined;
  return {
    ...rest,
    ...(safeTarget ? { target: safeTarget } : {}),
    ...(safeSource ? { productSource: safeSource } : {}),
  };
};

const moves = () => getCollection<Move>(DBCollectionsEnum.moves);

export const countMovesByStatus = async (filters: MovesListFilters): Promise<Record<MoveStatus, number>> => {
  const { status: _status, ...rest } = filters;
  const rows = await moves()
    .aggregate<{ _id: MoveStatus; count: number }>([{ $match: buildMovesQuery(rest) }, { $group: { _id: "$status", count: { $sum: 1 } } }])
    .toArray();
  const counts = Object.fromEntries(MOVE_STATUSES.map((status) => [status, 0])) as Record<MoveStatus, number>;
  for (const row of rows) if (row._id in counts) counts[row._id] = row.count;
  return counts;
};

export const listAdminMoves = async (filters: MovesListFilters, pageNumber: number, pageSize: number) => {
  const result = await getPaginatedDocuments<Move>(buildMovesQuery(filters), DBCollectionsEnum.moves, { pageNumber, pageSize }, {
    customPipelineStages: [{ $project: ADMIN_MOVE_PROJECTION }],
    sort: { createdAt: -1 },
  });
  const totalCount = result.paging?.totalCount ?? result.metadata?.[0]?.totalCount ?? 0;
  return {
    results: result.results,
    paging: {
      pageNumber,
      pageSize,
      totalCount,
      totalPagesCount: result.paging?.totalPagesCount ?? Math.ceil(totalCount / pageSize),
    },
    counts: await countMovesByStatus(filters),
    archivedCount: await moves().countDocuments({ archivedAt: { $exists: true } }),
  };
};

export const getAdminMove = async (id: string) => {
  if (!ObjectId.isValid(id)) return null;
  const move = await getMoveById(id);
  if (!move) return null;
  const token = moveToken(move);
  return {
    move: stripMoveSecrets(move),
    statusUrl: token ? `${CONFIG.APP_URL}/m/${token}` : undefined,
  };
};

export const readAdminScreen = async (id: string, role: string, device: string, after: boolean) => {
  if (!ObjectId.isValid(id) || !["desktop", "mobile"].includes(device)) return null;
  const move = await getMoveById(id);
  const roles = after ? move?.summary?.compare?.roles : move?.summary?.design?.screens;
  if (!move?._id || !roles?.includes(role)) return null;
  const image = await getObject(`moves/${move._id.toHexString()}/screens/${role}-${device}${after ? "-after" : ""}.jpg`);
  return image;
};

export const retryMoveStep = async (id: string, step: string) => {
  if (!ObjectId.isValid(id) || !(MOVE_STEPS as readonly string[]).includes(step)) return { error: "invalid_step" as const };
  const move = await getMoveById(id);
  if (!move?._id) return { error: "not_found" as const };
  if (move.archivedAt) return { error: "not_retryable" as const };
  const current = move.steps[step as MoveStepName];
  if (!current || (current.status !== "failed" && current.status !== "blocked")) return { error: "not_retryable" as const };
  await resumeStep(move, step as MoveStepName);
  return { ok: true as const };
};

export const rebuildAdminPreview = async (id: string) => {
  if (!ObjectId.isValid(id)) return { error: "not_found" as const };
  const moveId = new ObjectId(id);
  if (!(await rebuildPreview(moveId))) return { error: "nothing_to_rebuild" as const };
  await enqueueMoveStep(moveId, "mover");
  return { ok: true as const };
};
