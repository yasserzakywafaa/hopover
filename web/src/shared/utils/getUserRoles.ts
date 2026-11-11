import { hasAdminRights as hasAdminRightsCore } from "@yasserzakywafaa/client-core";
import { User, UserRole } from "../types/user";

const ADMIN_ROLES = [UserRole.admin] as const;

export const hasAdminRights = (user: User | null | undefined): boolean =>
  hasAdminRightsCore(user ?? null, ADMIN_ROLES);
