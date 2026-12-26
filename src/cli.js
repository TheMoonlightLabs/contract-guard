#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { validateSchema } from "./validate.js";
import { diffSchemas } from "./diff.js";

function usage() {
  console.error("Usage:");
  console.error("  contract-guard validate <schema.json> <data.json>");
  console.error("  contract-guard diff <old-schema.json> <new-schema.json>");
  process.exit(2);
}

const [, , cmd, arg1, arg2] = process.argv;
if (!cmd || !arg1 || !arg2) usage();

const readJson = (p) => JSON.parse(readFileSync(p, "utf8"));

if (cmd === "validate") {
  const result = validateSchema(readJson(arg1), readJson(arg2));
  console.log(JSON.stringify(result, null, 2));
  process.exit(result.valid ? 0 : 1);
} else if (cmd === "diff") {
  const result = diffSchemas(readJson(arg1), readJson(arg2));
  console.log(JSON.stringify(result, null, 2));
  process.exit(result.breaking ? 1 : 0);
} else {
  usage();
}
