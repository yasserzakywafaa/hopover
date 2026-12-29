import { ObjectId } from "mongodb";
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

import { FakeCollection, fakeCollection } from "./fakeMongo";

const SHOP = "merchant.myshopify.com";
// Never a real bucket, whatever the machine's environment or .env says.
for (const name of ["REGION", "ACCESS_KEY", "SECRET_KEY"]) process.env[`HOST_AWS_${name}`] = "";

// The app's log lines can break Node's test runner output ("Unable to deserialize cloned data").
for (const method of ["log", "warn", "error"] as const) console[method] = () => undefined;

const db: Record<string, FakeCollection> = {};
/* eslint-disable @typescript-eslint/no-require-imports */
const mongo = require("../src/models/mongoDb");
mongo.getCollection = (name: string) => (db[name] ??= fakeCollection());
const queued: string[] = [];
const agendaService = require("../src/services/agenda/agendaService");
agendaService.getAgenda = () => ({
  create: (name: string) => {
    const job = { unique: () => job, schedule: () => job, save: async () => void queued.push(name) };
    return job;
  },
  schedule: async (_when: string, name: string) => void queued.push(`retry ${name}`),
});
const emails: { subject: string; text: string }[] = [];
const mailer = require("../src/services/email/mailer");
mailer.sendMail = async (mail: any) => void emails.push(mail);
mailer.getAdminEmail = () => "team@example.com";
const objects = require("../src/services/storage/objectStore");
objects.getJson = async () => ({ products: [], pages: [], redirects: [], collections: [], navigation: [], site: {} });
const { runStepJob } = require("../src/services/pipeline/orchestrator");
const { connectStore } = require("../src/services/moves/fullMove");
const { retryMoveStep } = require("../src/services/admin/adminMovesService");
const { toPublicMove } = require("../src/services/moves/moveService");
/* eslint-enable @typescript-eslint/no-require-imports */

const moves = () => mongo.getCollection("moves") as FakeCollection;
const done = { status: "done", attempts: 1 };
const waiting = { status: "queued", attempts: 0 };
const addMove = (at: "mover" | "checker") => {
  const _id = new ObjectId();
  moves().docs.push({
    _id,
    email: "merchant@example.com",
    sourceUrl: "https://shop.example.com",
    tier: "starter",
    phase: "full",
    status: "moving",
    payment: { status: "paid", tier: "starter", amountTotal: 4900, currency: "usd", via: "stripe" },
    steps: { reader: done, designer: done, mover: at === "mover" ? waiting : done, checker: waiting },
    snapshotKey: "s",
    designKey: "d",
    themeKey: "t",
    // No stored token: what a refused refresh leaves behind (merchant-tokens.test.ts).
    target: { shop: SHOP, via: "oauth", scopes: [], connectedAt: new Date(0), themeAccessPasswordEnc: "enc", themeId: "gid://1" },
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  return _id;
};
const run = (step: string, id: ObjectId) => runStepJob(step, { attrs: { data: { moveId: id.toHexString() } }, touch: async () => undefined });
const read = (id: ObjectId) => moves().docs.find((m) => m._id.equals(id));

beforeEach(() => {
  for (const collection of Object.values(db)) collection.docs.length = 0;
  queued.length = emails.length = 0;
});

for (const step of ["mover", "checker"] as const) {
  test(`${step}: a disconnected store stops the move for a reconnect, without failing or retrying`, async () => {
    const id = addMove(step);
    await run(step, id);
    const move = read(id);
    assert.equal(move.status, "needs_person");
    assert.equal(move.steps[step].status, "blocked");
    assert.equal(move.steps[step].code, "store_disconnected");
    assert.match(move.steps[step].error, /needs to connect the store again/);
    assert.deepEqual(queued, []);
    assert.equal(emails.length, 1);
    assert.match(emails[0].subject, /Store needs reconnecting: shop\.example\.com/);
    assert.equal(toPublicMove(move).reconnectStore, true);
  });
}

test("connecting the same store again continues the move where it stopped and keeps the theme password", async () => {
  const id = addMove("checker");
  await run("checker", id);
  await connectStore(id, SHOP, ["write_products"]);
  const move = read(id);
  assert.equal(move.status, "moving");
  assert.equal(move.steps.checker.status, "queued");
  assert.equal(move.target.themeAccessPasswordEnc, "enc");
  assert.equal(move.target.themeId, "gid://1");
  assert.equal(queued.length, 1);
  assert.ok(!toPublicMove(move).reconnectStore);
});

test("connecting a store before the move starts does not queue anything", async () => {
  const id = addMove("mover");
  Object.assign(read(id), { phase: "preview", status: "preview_ready", target: undefined });
  await connectStore(id, SHOP, []);
  assert.equal(read(id).target.shop, SHOP);
  assert.deepEqual(queued, []);
});

test("Retry step in the dashboard really runs the step again", async () => {
  const id = addMove("mover");
  await run("mover", id);
  assert.deepEqual(await retryMoveStep(id.toHexString(), "mover"), { ok: true });
  assert.equal(read(id).status, "moving");
  assert.equal(queued.length, 1);
  await run("mover", id);
  assert.equal(emails.length, 2);
});

test("an archived move cannot be retried", async () => {
  const id = addMove("mover");
  await run("mover", id);
  read(id).archivedAt = new Date();
  assert.deepEqual(await retryMoveStep(id.toHexString(), "mover"), { error: "not_retryable" });
});
