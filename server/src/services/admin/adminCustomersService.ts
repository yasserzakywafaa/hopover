import { Document } from "mongodb";
import { Move } from "../../models/types";
import { DBCollectionsEnum, getCollection, getPaginatedDocuments } from "../../models/mongoDb";
import { ADMIN_MOVE_PROJECTION, escapeRegex, stripMoveSecrets } from "./adminMovesService";

/** Group stage for the customers list. Moves are sorted newest-first first, so $first is the latest move. */
export const customersGroupStage = {
  $group: {
    _id: "$email",
    movesCount: { $sum: 1 },
    previews: { $sum: { $cond: [{ $ne: ["$phase", "full"] }, 1, 0] } },
    fullMoves: { $sum: { $cond: [{ $eq: ["$phase", "full"] }, 1, 0] } },
    paidCount: { $sum: { $cond: [{ $eq: ["$payment.status", "paid"] }, 1, 0] } },
    revenueCents: {
      $sum: { $cond: [{ $eq: ["$payment.status", "paid"] }, { $ifNull: ["$payment.amountTotal", 0] }, 0] },
    },
    lastMoveAt: { $first: "$createdAt" },
    lastStatus: { $first: "$status" },
  },
};

export const buildCustomersPipeline = (search?: string): Document[] => {
  const term = search?.trim();
  return [
    // Archived billing records have no email: they would all fall into one nameless customer.
    { $match: { archivedAt: { $exists: false }, ...(term ? { email: { $regex: `^${escapeRegex(term)}`, $options: "i" } } : {}) } },
    { $sort: { createdAt: -1 } },
    customersGroupStage,
    { $sort: { lastMoveAt: -1 } },
  ];
};

export interface CustomerSummary {
  email: string;
  movesCount: number;
  previews: number;
  fullMoves: number;
  paidCount: number;
  revenueCents: number;
  lastMoveAt: Date;
  lastStatus: string;
}

export const listCustomers = async (search: string | undefined, pageNumber: number, pageSize: number) => {
  const skip = (pageNumber - 1) * pageSize;
  const [facet] = await getCollection<Move>(DBCollectionsEnum.moves)
    .aggregate<{ metadata: { totalCount: number }[]; results: (Omit<CustomerSummary, "email"> & { _id: string })[] }>([
      ...buildCustomersPipeline(search),
      {
        $facet: {
          metadata: [{ $count: "totalCount" }],
          results: [{ $skip: skip }, { $limit: pageSize }],
        },
      },
    ])
    .toArray();

  const totalCount = facet?.metadata?.[0]?.totalCount ?? 0;
  return {
    results: (facet?.results ?? []).map(({ _id, ...rest }) => ({ email: _id, ...rest })),
    paging: {
      pageNumber,
      pageSize,
      totalCount,
      totalPagesCount: Math.ceil(totalCount / pageSize),
    },
  };
};

export const getCustomer = async (email: string) => {
  const decoded = decodeURIComponent(email).trim();
  if (!decoded) return null;
  const pattern = new RegExp(`^${escapeRegex(decoded)}$`, "i");
  const page = await getPaginatedDocuments<Move>({ email: pattern }, DBCollectionsEnum.moves, { pageNumber: 1, pageSize: 100 }, {
    customPipelineStages: [{ $project: ADMIN_MOVE_PROJECTION }],
    sort: { createdAt: -1 },
  });
  if (!page.results.length) return null;
  const listed = await listCustomers(decoded, 1, 1);
  const summary = listed.results.find((row) => row.email.toLowerCase() === page.results[0].email.toLowerCase()) ?? listed.results[0];
  return { customer: summary, moves: page.results.map((move) => stripMoveSecrets(move)) };
};
