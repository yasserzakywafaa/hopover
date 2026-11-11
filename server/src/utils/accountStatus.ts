import { User, UserStatus } from "../models/types/user";

const DENIED_STATUSES: readonly UserStatus[] = [
  UserStatus.blocked,
  UserStatus.suspended,
];

export const isAccountBlocked = (
  user: Pick<User, "status"> | null | undefined,
): boolean => Boolean(user?.status && DENIED_STATUSES.includes(user.status));

export const ACCOUNT_BLOCKED_MESSAGE =
  "This account has been blocked. Please contact your administrator.";

export const ACCOUNT_BLOCKED_CODE = "account_blocked";
