import { ObjectId } from "mongodb";

/** The MongoDB calls the tested services make, on plain arrays. Tests replace getCollection with this. */
const get = (doc: any, field: string) => field.split(".").reduce((value, key) => value?.[key], doc);
const plain = (value: any) => (value instanceof ObjectId ? value.toHexString() : value instanceof Date ? value.getTime() : (value ?? null));

const holds = (value: any, want: any): boolean => {
  if (!want || typeof want !== "object" || want instanceof ObjectId || want instanceof Date) return plain(value) === plain(want);
  return Object.entries(want).every(([op, arg]: [string, any]) => {
    if (op === "$exists") return (value !== undefined) === arg;
    if (op === "$ne") return plain(value) !== plain(arg);
    if (value === undefined || value === null) return false;
    if (op === "$gt") return plain(value) > plain(arg);
    if (op === "$lte") return plain(value) <= plain(arg);
    throw new Error(`fakeMongo: ${op}`);
  });
};
const matches = (doc: any, filter: any): boolean =>
  Object.entries(filter).every(([field, want]: [string, any]) => (field === "$or" ? want.some((f: any) => matches(doc, f)) : holds(get(doc, field), want)));

const write = (doc: any, path: string, change: (parent: any, key: string) => void) => {
  const keys = path.split(".");
  const last = keys.pop()!;
  change(keys.reduce((value, key) => (value[key] ??= {}), doc), last);
};
const apply = (doc: any, update: any) => {
  for (const [path, value] of Object.entries(update.$set ?? {})) write(doc, path, (parent, key) => (parent[key] = value));
  for (const [path, by] of Object.entries(update.$inc ?? {})) write(doc, path, (parent, key) => (parent[key] = (parent[key] ?? 0) + (by as number)));
  for (const path of Object.keys(update.$unset ?? {})) if (get(doc, path) !== undefined) write(doc, path, (parent, key) => delete parent[key]);
};
const copy = (value: any): any => {
  if (!value || typeof value !== "object" || value instanceof ObjectId || value instanceof Date) return value;
  if (Array.isArray(value)) return value.map(copy);
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, copy(item)]));
};

export const fakeCollection = () => {
  const docs: any[] = [];
  const all = (filter: any) => docs.filter((d) => matches(d, filter));
  const drop = (found: any[]) => {
    found.forEach((d) => docs.splice(docs.indexOf(d), 1));
    return { deletedCount: found.length };
  };
  const collection = {
    docs,
    findOne: async (filter: any) => copy(all(filter)[0] ?? null),
    find: (filter: any) => {
      const found = all(filter).map(copy);
      return {
        toArray: async () => found,
        async *[Symbol.asyncIterator]() {
          yield* found;
        },
      };
    },
    distinct: async (field: string, filter: any) => [...new Set(all(filter).map((d) => get(d, field)))],
    updateOne: async (filter: any, update: any, options: any = {}) => {
      let doc = all(filter)[0];
      const matchedCount = doc ? 1 : 0;
      if (!doc && options.upsert) docs.push((doc = { _id: filter._id }));
      if (doc) apply(doc, update);
      return { matchedCount, modifiedCount: matchedCount };
    },
    updateMany: async (filter: any, update: any) => all(filter).forEach((d) => apply(d, update)),
    findOneAndUpdate: async (filter: any, update: any) => {
      const doc = all(filter)[0];
      if (doc) apply(doc, update);
      return copy(doc ?? null);
    },
    replaceOne: async (filter: any, next: any) => {
      const doc = all(filter)[0];
      if (doc) docs[docs.indexOf(doc)] = copy(next);
    },
    deleteOne: async (filter: any) => drop(all(filter).slice(0, 1)),
    deleteMany: async (filter: any) => drop(all(filter)),
  };
  return collection;
};

export type FakeCollection = ReturnType<typeof fakeCollection>;
