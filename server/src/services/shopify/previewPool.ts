import { DBCollectionsEnum, getCollection } from "../../models/mongoDb";

import { ObjectId } from "mongodb";
import { devStores, getAccessToken } from "./shopifyClient";
import { markPreviewsReplaced } from "../moves/moveService";
import { storefrontPassword } from "./storefrontPassword";
import { themeAccessPassword } from "./themeCli";

/**
 * Preview store pool. Each dev store in SHOPIFY_DEV_STORES holds one preview
 * at a time:
 * - a move leases a free store, or takes over the store whose preview was
 *   looked at least recently (that older preview is marked as replaced);
 * - while the Mover and Checker work on a store it is busy, so two moves
 *   never write into the same store;
 * - a store that last held another move's data is wiped before the new move.
 * One document per store in `previewStores`, keyed by its domain.
 */
export interface PreviewStore {
  _id: string;
  /** The move whose preview this store shows (or is building). */
  moveId?: ObjectId | null;
  leasedAt?: Date;
  /** Mover/Checker at work: nobody may take the store before this. */
  busyUntil?: Date | null;
  /** Whose data is in the store; anything else means wipe first. Missing = unknown (wipe). */
  contentOf?: ObjectId | null;
  /** No longer in SHOPIFY_DEV_STORES. */
  retired?: boolean;
  /** Holds data of a store Shopify asked us to forget: wipe it now, not at the next lease. */
  wipe?: boolean;
}

/** How long a lease stays busy without a heartbeat (Mover/Checker extend it as they go). */
export const BUSY_MS = 45 * 60 * 1000;

const stores = () => getCollection<PreviewStore>(DBCollectionsEnum.previewStores);

export type PoolChoice =
  | { kind: "own"; store: PreviewStore }
  | { kind: "free"; store: PreviewStore }
  | { kind: "evict"; store: PreviewStore; evicted: ObjectId }
  | { kind: "wait" };

/**
 * Pure: which store a move should get. Its own lease first (a retry), then a
 * free store, then the idle store leased longest ago. Busy stores are never
 * taken; when every store is busy the move waits.
 */
export const chooseStore = (pool: PreviewStore[], moveId: ObjectId, now: Date): PoolChoice => {
  const active = pool.filter((s) => !s.retired);
  const own = active.find((s) => s.moveId?.equals(moveId));
  if (own) return { kind: "own", store: own };
  const idle = (s: PreviewStore) => !s.busyUntil || s.busyUntil.getTime() <= now.getTime();
  const free = active.find((s) => !s.moveId && idle(s));
  if (free) return { kind: "free", store: free };
  const oldest = active
    .filter((s) => s.moveId && idle(s))
    .sort((a, b) => (a.leasedAt?.getTime() ?? 0) - (b.leasedAt?.getTime() ?? 0))[0];
  if (oldest) return { kind: "evict", store: oldest, evicted: oldest.moveId! };
  return { kind: "wait" };
};

/** Adds stores from SHOPIFY_DEV_STORES and retires the ones no longer listed. */
export const syncPool = async (domains = devStores()) => {
  for (const domain of domains) {
    await stores().updateOne({ _id: domain }, { $setOnInsert: { moveId: null }, $set: { retired: false } }, { upsert: true });
  }
  // A store taken out of the list (e.g. deleted in Shopify): its previews are gone, so offer a rebuild.
  const leaving = await stores().find({ _id: { $nin: domains }, retired: { $ne: true } }).toArray();
  if (!leaving.length) return;
  await stores().updateMany({ _id: { $in: leaving.map((s) => s._id) } }, { $set: { retired: true, moveId: null, busyUntil: null } });
  for (const store of leaving) await markPreviewsReplaced(store._id, new ObjectId());
};

/**
 * A store is usable once the Hopover app is installed (client-credentials token
 * works) and its Theme Access and storefront passwords are set. New stores can sit in
 * SHOPIFY_DEV_STORES before that: they are skipped until ready. Cached 10 min.
 */
const usable = new Map<string, { ok: boolean; at: number }>();
export const isStoreUsable = async (shop: string, now = Date.now()) => {
  const cached = usable.get(shop);
  if (cached && now - cached.at < 10 * 60_000) return cached.ok;
  // The merchant needs the storefront password to open the preview, so it counts too.
  const ok =
    Boolean(themeAccessPassword(shop)) && Boolean(storefrontPassword(shop)) && (await getAccessToken(shop).then(() => true, () => false));
  usable.set(shop, { ok, at: now });
  return ok;
};

export type Lease =
  | { shop: string; needsWipe: boolean; evicted?: ObjectId }
  | { wait: true };

/**
 * Leases a store for this move and marks it busy. Atomic: the update only
 * applies if the store is still in the state we chose from, so two workers
 * cannot take the same store; on a lost race we choose again.
 */
export const leasePreviewStore = async (moveId: ObjectId, now = new Date()): Promise<Lease> => {
  await syncPool();
  for (let attempt = 0; attempt < 5; attempt++) {
    const pool = await stores().find({}).toArray();
    // Keep our own lease; otherwise only stores that are set up.
    const ready: PreviewStore[] = [];
    for (const store of pool) if (store.moveId?.equals(moveId) || (!store.retired && (await isStoreUsable(store._id)))) ready.push(store);
    const choice = chooseStore(ready, moveId, now);
    if (choice.kind === "wait") return { wait: true };
    const { store } = choice;
    const busyUntil = new Date(now.getTime() + BUSY_MS);
    const guard =
      choice.kind === "own"
        ? { _id: store._id, moveId }
        : {
            _id: store._id,
            moveId: store.moveId ?? null,
            $or: [{ busyUntil: null }, { busyUntil: { $exists: false } }, { busyUntil: { $lte: now } }],
          };
    const set = choice.kind === "own" ? { busyUntil } : { moveId, leasedAt: now, busyUntil };
    const updated = await stores().findOneAndUpdate(guard, { $set: set }, { returnDocument: "after" });
    if (!updated) continue;
    return {
      shop: store._id,
      needsWipe: !updated.contentOf?.equals(moveId),
      evicted: choice.kind === "evict" ? choice.evicted : undefined,
    };
  }
  return { wait: true };
};

/** Heartbeat: keeps the store busy while a step works on it. False if the move lost the store. */
export const holdPreviewStore = async (shop: string, moveId: ObjectId, now = new Date()) => {
  const result = await stores().updateOne({ _id: shop, moveId }, { $set: { busyUntil: new Date(now.getTime() + BUSY_MS) } });
  return result.matchedCount === 1;
};

/** The store now holds only this move's data. */
export const markStoreWiped = (shop: string, moveId: ObjectId) => stores().updateOne({ _id: shop, moveId }, { $set: { contentOf: moveId }, $unset: { wipe: "" } });

/** Preview built and checked: the store stays this move's, but another move may take it over from now on. */
export const releasePreviewStore = (shop: string, moveId: ObjectId) => stores().updateOne({ _id: shop, moveId }, { $set: { busyUntil: null } });

/** The move stopped (failed or needs a person): free its store for others right away. */
export const releasePreviewStoresOf = (moveId: ObjectId) => stores().updateMany({ moveId }, { $set: { busyUntil: null } });

/** The move's data must go: takes its pool store back and marks it for wiping. */
export const reclaimPreviewStores = (moveId: ObjectId) =>
  stores().updateMany({ $or: [{ moveId }, { moveId: null, contentOf: moveId }] }, { $set: { moveId: null, busyUntil: null, wipe: true } });

/** Wipes the marked stores nobody leased meanwhile (a new lease wipes the store itself). Throws when one fails, to be tried again. */
export const wipeReclaimedStores = async (wipe: (shop: string) => Promise<unknown>) => {
  for (;;) {
    const now = new Date();
    const store = await stores().findOneAndUpdate(
      { wipe: true, moveId: null, retired: { $ne: true }, $or: [{ busyUntil: null }, { busyUntil: { $lte: now } }] },
      { $set: { busyUntil: new Date(now.getTime() + BUSY_MS) } },
    );
    if (!store) return;
    try {
      await wipe(store._id);
    } catch (error) {
      await stores().updateOne({ _id: store._id, moveId: null }, { $set: { busyUntil: null } });
      throw error;
    }
    await stores().updateOne({ _id: store._id, moveId: null }, { $set: { busyUntil: null, contentOf: null }, $unset: { wipe: "" } });
  }
};

/** Does this move still hold the store? */
export const holdsPreviewStore = async (shop: string, moveId: ObjectId) => Boolean(await stores().findOne({ _id: shop, moveId }));

/**
 * Admin view of the pool: for each store, can Hopover use it? (app installed
 * with every scope, Theme Access password set) and who holds it. No secrets.
 */
export const poolReport = async (
  check: (shop: string) => Promise<{ ok: boolean; missing: string[]; error?: string }>,
  hasThemeAccess: (shop: string) => boolean,
  hasStorefrontPassword: (shop: string) => boolean = (shop) => Boolean(storefrontPassword(shop)),
) => {
  await syncPool();
  const now = Date.now();
  const all = await stores().find({ retired: { $ne: true } }).toArray();
  return Promise.all(
    all.map(async (s) => {
      const app = await check(s._id).catch((error: Error) => ({ ok: false, missing: [] as string[], error: error.message.slice(0, 200) }));
      const themeAccess = hasThemeAccess(s._id);
      const storefront = hasStorefrontPassword(s._id);
      return {
        shop: s._id,
        ready: app.ok && !app.missing.length && themeAccess && storefront,
        app,
        themeAccess,
        storefrontPassword: storefront,
        moveId: s.moveId?.toHexString() ?? null,
        busy: Boolean(s.busyUntil && s.busyUntil.getTime() > now),
        leasedAt: s.leasedAt ?? null,
      };
    }),
  );
};
