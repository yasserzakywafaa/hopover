import { pickAllowedUpdate } from "@yasserzakywafaa/server-core";

import { User } from "../models/types/user";

const SELF_EDITABLE_FIELDS = ["name", "picture", "gender", "preferences"] as const;

const ADMIN_EDITABLE_FIELDS = [...SELF_EDITABLE_FIELDS, "role", "status"] as const;

/**
 * Allowed top-level fields only, via server-core: updates with Mongo operator
 * keys (`$...`) or dotted paths at any depth are refused (empty object).
 */
const pick = (source: unknown, allowed: readonly string[]): Partial<User> =>
  (pickAllowedUpdate(source, allowed) ?? {}) as Partial<User>;

export const pickSelfEditableUserFields = (source: unknown): Partial<User> =>
  pick(source, SELF_EDITABLE_FIELDS);

export const pickAdminEditableUserFields = (source: unknown): Partial<User> =>
  pick(source, ADMIN_EDITABLE_FIELDS);
