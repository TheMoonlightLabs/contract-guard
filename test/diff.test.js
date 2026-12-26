import test from "node:test";
import assert from "node:assert/strict";
import { diffSchemas } from "../src/diff.js";

test("detects breaking changes when property removed or required added", () => {
  const oldSchema = {
    type: "object",
    required: ["id"],
    properties: {
      id: { type: "string" },
      legacy: { type: "string" },
    },
  };
  const newSchema = {
    type: "object",
    required: ["id", "email"],
    properties: {
      id: { type: "string" },
      email: { type: "string" },
    },
  };
  const res = diffSchemas(oldSchema, newSchema);
  assert.equal(res.breaking, true);
  assert.ok(res.changes.some((c) => c.severity === "breaking" && c.path === "$.legacy"));
  assert.ok(res.changes.some((c) => c.severity === "breaking" && c.path === "$.email"));
});

test("allows non-breaking optional property addition", () => {
  const oldSchema = {
    type: "object",
    required: ["id"],
    properties: { id: { type: "string" } },
  };
  const newSchema = {
    type: "object",
    required: ["id"],
    properties: {
      id: { type: "string" },
      nickname: { type: "string" },
    },
  };
  const res = diffSchemas(oldSchema, newSchema);
  assert.equal(res.breaking, false);
  assert.equal(res.changes.length, 1);
  assert.equal(res.changes[0].severity, "non-breaking");
});
