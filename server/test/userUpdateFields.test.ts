import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { pickAdminEditableUserFields, pickSelfEditableUserFields } from "../src/utils/userUpdateFields";

describe("user update allowlists", () => {
  it("keeps only the self-editable fields", () => {
    assert.deepEqual(
      pickSelfEditableUserFields({ name: { givenName: "Ana" }, role: "admin", status: "active", subscription: {} }),
      { name: { givenName: "Ana" } },
    );
  });

  it("refuses operator keys and dotted paths, also nested", () => {
    assert.deepEqual(pickSelfEditableUserFields({ preferences: { $where: "1" } }), {});
    assert.deepEqual(pickSelfEditableUserFields({ preferences: { "a.b": 1 } }), {});
    assert.deepEqual(pickSelfEditableUserFields({ name: "x", $set: { role: "admin" } }), {});
  });

  it("returns nothing for non-objects", () => {
    assert.deepEqual(pickSelfEditableUserFields(null), {});
    assert.deepEqual(pickSelfEditableUserFields(["name"]), {});
  });

  it("lets admins also set role and status", () => {
    assert.deepEqual(pickAdminEditableUserFields({ role: "admin", status: "blocked", _id: "x" }), { role: "admin", status: "blocked" });
  });
});
