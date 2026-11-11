import { Filter } from "mongodb";
import { User, UserRole, UserStatus } from "../../models/types/user";
import { DBCollectionsEnum, deleteDocument, getDocumentFromDb, getPaginatedDocuments, updateDocument } from "../../models/mongoDb";
import { ObjectId } from "mongodb";
import { escapeRegex } from "./adminMovesService";

const safeUser = (user: User): Omit<User, "refreshToken"> => {
  const { refreshToken: _refreshToken, ...rest } = user;
  return rest;
};

export const listAdminUsers = async (search: string | undefined, pageNumber: number, pageSize: number) => {
  const query: Filter<User> = {};
  const term = search?.trim();
  if (term) {
    const pattern = new RegExp(`^${escapeRegex(term)}`, "i");
    query.$or = [{ email: pattern }, { phoneNumber: pattern }, { "name.givenName": pattern }, { "name.familyName": pattern }];
  }
  const result = await getPaginatedDocuments<User>(query, DBCollectionsEnum.users, { pageNumber, pageSize }, {
    customPipelineStages: [{ $project: { refreshToken: 0 } }],
    sort: { createdAt: -1 },
  });
  const totalCount = result.paging?.totalCount ?? result.metadata?.[0]?.totalCount ?? 0;
  return {
    results: result.results.map((user) => safeUser(user)),
    paging: {
      pageNumber,
      pageSize,
      totalCount,
      totalPagesCount: result.paging?.totalPagesCount ?? Math.ceil(totalCount / pageSize),
    },
  };
};

export const setUserRole = async (userId: string, role: string) => {
  if (!ObjectId.isValid(userId)) return null;
  if (role !== UserRole.admin && role !== UserRole.user) return { error: "invalid_role" as const };
  const updated = await updateDocument<User>(userId, { role }, DBCollectionsEnum.users);
  return updated ? safeUser(updated) : null;
};

export const setUserBlocked = async (userId: string, blocked: boolean) => {
  if (!ObjectId.isValid(userId)) return null;
  const updated = await updateDocument<User>(userId, { status: blocked ? UserStatus.blocked : UserStatus.active }, DBCollectionsEnum.users);
  return updated ? safeUser(updated) : null;
};

export const deleteAdminUser = async (userId: string) => {
  if (!ObjectId.isValid(userId)) return false;
  const existing = await getDocumentFromDb<User>(new ObjectId(userId), DBCollectionsEnum.users);
  if (!existing) return false;
  return deleteDocument(userId, DBCollectionsEnum.users);
};
