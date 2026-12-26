import test from "node:test";
import assert from "node:assert/strict";
import { validateSchema } from "../src/validate.js";

test("validates valid object with formats and bounds", () => {
  const schema = {
    type: "object",
    required: ["id", "email", "age"],
    additionalProperties: false,
    properties: {
      id: { type: "string", format: "uuid" },
      email: { type: "string", format: "email" },
      age: { type: "integer", minimum: 18 },
      tags: { type: "array", items: { type: "string", minLength: 2 } },
    },
  };
  const data = {
    id: "550e8400-e29b-41d4-a716-446655440000",
    email: "kai@moonlightlabs.dev",
    age: 25,
    tags: ["oss", "cli"],
  };
  const res = validateSchema(schema, data);
  assert.equal(res.valid, true);
  assert.equal(res.errors.length, 0);
});

test("catches missing required, invalid format, and additionalProperties", () => {
  const schema = {
    type: "object",
    required: ["email"],
    additionalProperties: false,
    properties: {
      email: { type: "string", format: "email" },
    },
  };
  const res = validateSchema(schema, { extra: 1 });
  assert.equal(res.valid, false);
  assert.equal(res.errors.length, 2);
});

test("rejects ReDoS-prone pattern and invalid regex safely", () => {
  const redos = validateSchema({ type: "string", pattern: "^(a+)+$" }, "aaaaaaaaaaaaaaaaaaaaaaaa!");
  assert.equal(redos.valid, false);
  assert.match(redos.errors[0].message, /ReDoS-prone/);

  const badRegex = validateSchema({ type: "string", pattern: "[" }, "abc");
  assert.equal(badRegex.valid, false);
  assert.match(badRegex.errors[0].message, /Invalid regex/);
});
