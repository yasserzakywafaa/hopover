import { MOVE_STEPS } from "../src/models/types";
import { UserRole } from "../src/models/types/user";
import { adminMiddleware } from "../src/middleware/adminMiddleware";
import { bearerMatchesKey } from "../src/middleware/requireAdmin";
import { buildCustomersPipeline, customersGroupStage } from "../src/services/admin/adminCustomersService";
import { buildMovesQuery, escapeRegex } from "../src/services/admin/adminMovesService";
import { jobState } from "../src/services/admin/adminJobsService";
import assert from "node:assert/strict";
import { test } from "node:test";

const response = () => {
  const result: { statusCode?: number; body?: unknown; next: boolean } = { next: false };
  const res = {
    status(code: number) {
      result.statusCode = code;
      return this;
    },
    json(body: unknown) {
      result.body = body;
    },
  };
  return { result, res };
};

test("bearerMatchesKey accepts only an exact API key", () => {
  assert.equal(bearerMatchesKey("Bearer secret-key", "secret-key"), true);
  assert.equal(bearerMatchesKey("bearer secret-key", "secret-key"), true);
  assert.equal(bearerMatchesKey("Bearer other-key", "secret-key"), false);
  assert.equal(bearerMatchesKey("Bearer secret-key", undefined), false);
  assert.equal(bearerMatchesKey(undefined, "secret-key"), false);
  assert.equal(bearerMatchesKey("Bearer ", ""), false);
});

test("adminMiddleware rejects missing and non-admin users", () => {
  const missing = response();
  adminMiddleware({} as never, missing.res as never, () => {
    missing.result.next = true;
  });
  assert.equal(missing.result.statusCode, 401);
  assert.equal(missing.result.next, false);

  const member = response();
  adminMiddleware({ user: { role: UserRole.user } } as never, member.res as never, () => {
    member.result.next = true;
  });
  assert.equal(member.result.statusCode, 403);

  const admin = response();
  adminMiddleware({ user: { role: UserRole.admin } } as never, admin.res as never, () => {
    admin.result.next = true;
  });
  assert.equal(admin.result.next, true);
  assert.equal(admin.result.statusCode, undefined);
});

test("buildMovesQuery filters and escapes search", () => {
  const query = buildMovesQuery({
    status: "failed",
    phase: "preview",
    tier: "switch",
    paid: "true",
    from: "2026-01-01",
    to: "2026-02-01",
    search: "a+b@shop.com",
  });
  assert.equal(query.status, "failed");
  assert.deepEqual(query.phase, { $ne: "full" });
  assert.equal(query.tier, "switch");
  assert.equal(query["payment.status"], "paid");
  assert.ok(query.createdAt);
  const pattern = (query.$or?.[0] as { email: RegExp }).email;
  assert.equal(pattern.source, `^${escapeRegex("a+b@shop.com")}`);
  assert.equal(pattern.flags, "i");
  assert.equal(buildMovesQuery({ status: "nope" }).status, undefined);
  assert.equal(buildMovesQuery({ phase: "full" }).phase, "full");
});

test("customers aggregation groups by email", () => {
  const pipeline = buildCustomersPipeline("ada@");
  assert.equal((pipeline[0] as { $match: unknown }).$match !== undefined, true);
  assert.equal(pipeline.includes(customersGroupStage), true);
  const group = customersGroupStage.$group;
  for (const field of ["movesCount", "previews", "fullMoves", "paidCount", "revenueCents", "lastMoveAt", "lastStatus"]) {
    assert.ok(field in group, field);
  }
  assert.equal(group._id, "$email");
});

test("jobState mapping", () => {
  const now = Date.parse("2026-06-01T12:00:00Z");
  assert.equal(jobState({ lockedAt: new Date(now) }, now), "running");
  assert.equal(
    jobState({ failedAt: new Date(now), lastFinishedAt: new Date(now - 1000) }, now),
    "failed",
  );
  assert.equal(
    jobState({ failedAt: new Date(now - 5000), lastFinishedAt: new Date(now) }, now),
    "completed",
  );
  assert.equal(jobState({ nextRunAt: new Date(now + 60_000) }, now), "scheduled");
  assert.equal(jobState({ lastFinishedAt: new Date(now - 60_000) }, now), "completed");
});

test("pipeline step names stay the four the dashboard retries", () => {
  assert.deepEqual([...MOVE_STEPS], ["reader", "designer", "mover", "checker"]);
});
