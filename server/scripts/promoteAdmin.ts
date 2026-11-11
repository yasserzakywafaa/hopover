/**
 * Promote a staff account: `yarn admin:promote you@hopover.net` or a phone in E.164.
 * The person must have signed in once, so the user document exists.
 */
import { DBCollectionsEnum, closeDatabase, databaseInit, getCollection } from "../src/models/mongoDb";
import { User, UserRole } from "../src/models/types/user";

const target = process.argv[2]?.trim();

const run = async () => {
  if (!target) {
    console.error("Usage: yarn admin:promote <email|phone>");
    process.exit(1);
  }
  await databaseInit();
  const users = getCollection<User>(DBCollectionsEnum.users);
  const query = target.includes("@")
    ? { email: new RegExp(`^${target.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") }
    : { phoneNumber: target };
  const result = await users.updateOne(query, { $set: { role: UserRole.admin } });
  if (result.matchedCount === 0) {
    console.error(`No user found for ${target}. They need to sign in once first.`);
    process.exitCode = 1;
  } else {
    console.log(`Promoted ${target} to admin.`);
  }
  await closeDatabase();
};

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
