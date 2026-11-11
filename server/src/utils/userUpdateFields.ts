import { User } from "../models/types/user";

const SELF_EDITABLE_FIELDS = ["name", "picture", "gender", "preferences"] as const;

const ADMIN_EDITABLE_FIELDS = [...SELF_EDITABLE_FIELDS, "role", "status"] as const;

const pick = (source: unknown, allowed: readonly string[]): Partial<User> => {
  if (!source || typeof source !== "object") return {};
  const input = source as Record<string, unknown>;
  return allowed.reduce<Record<string, unknown>>((accumulator, field) => {
    if (input[field] !== undefined) accumulator[field] = input[field];
    return accumulator;
  }, {}) as Partial<User>;
};

export const pickSelfEditableUserFields = (source: unknown): Partial<User> =>
  pick(source, SELF_EDITABLE_FIELDS);

export const pickAdminEditableUserFields = (source: unknown): Partial<User> =>
  pick(source, ADMIN_EDITABLE_FIELDS);
