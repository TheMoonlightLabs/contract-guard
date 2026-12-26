#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { validateSchema } from "./validate.js";
import { diffSchemas } from "./diff.js";

function usage(code = 2) {
  const out = code === 0 ? console.log : console.error;
  out("Usage:");
  out("  contract-guard validate <schema.json> <data.json> [--json|--pretty]");
  out("  contract-guard diff <old-schema.json> <new-schema.json> [--json|--pretty]");
  out("  contract-guard --help");
  process.exit(code);
}

const args = process.argv.slice(2);
if (args.includes("-h") || args.includes("--help")) usage(0);

const jsonMode = args.includes("--json");
const positional = args.filter((a) => !a.startsWith("-"));
const [cmd, arg1, arg2] = positional;
if (!cmd || !arg1 || !arg2) usage(2);

function readJson(p) {
  let raw;
  try {
    raw = readFileSync(p, "utf8");
  } catch (err) {
    console.error(`Error: cannot read '${p}': ${err.code || err.message}`);
    process.exit(2);
  }
  try {
    return JSON.parse(raw);
  } catch (err) {
    console.error(`Error: invalid JSON in '${p}': ${err.message}`);
    process.exit(2);
  }
}

if (cmd === "validate") {
  const result = validateSchema(readJson(arg1), readJson(arg2));
  if (jsonMode) {
    console.log(JSON.stringify(result, null, 2));
  } else if (result.valid) {
    console.log("✓ Valid: data conforms to schema.");
  } else {
    console.log(`✗ Invalid: ${result.errors.length} error(s)`);
    for (const e of result.errors) {
      console.log(`  - ${e.path || "$"}: ${e.message}`);
    }
  }
  process.exit(result.valid ? 0 : 1);
} else if (cmd === "diff") {
  const result = diffSchemas(readJson(arg1), readJson(arg2));
  if (jsonMode) {
    console.log(JSON.stringify(result, null, 2));
  } else if (!result.breaking && result.changes.length === 0) {
    console.log("✓ No schema changes detected.");
  } else {
    const icon = result.breaking ? "✗" : "✓";
    console.log(`${icon} ${result.breaking ? "Breaking" : "Non-breaking"}: ${result.changes.length} change(s)`);
    for (const c of result.changes) {
      console.log(`  - [${c.breaking ? "BREAKING" : "safe"}] ${c.path || "$"}: ${c.message || c.type}`);
    }
  }
  process.exit(result.breaking ? 1 : 0);
} else {
  usage(2);
}
