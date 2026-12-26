/**
 * Zero-dependency JSON Schema validator (practical subset).
 * Returns { valid: boolean, errors: Array<{ path: string, message: string }> }.
 */

const FORMAT_CHECKS = {
  email: (v) => {
    if (v.length > 254) return false;
    const at = v.indexOf("@");
    if (at <= 0 || at !== v.lastIndexOf("@")) return false;
    const local = v.slice(0, at);
    const domain = v.slice(at + 1);
    if (!local || !domain || /\s/.test(v)) return false;
    const dot = domain.lastIndexOf(".");
    return dot > 0 && dot < domain.length - 1;
  },
  uuid: (v) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v),
  uri: (v) => {
    try {
      const u = new URL(v);
      return Boolean(u.protocol);
    } catch {
      return false;
    }
  },
  "date-time": (v) => !Number.isNaN(Date.parse(v)) && /^\d{4}-\d{2}-\d{2}T/.test(v),
};

function matchesType(value, expected) {
  if (expected === "null") return value === null;
  if (expected === "array") return Array.isArray(value);
  if (expected === "integer") return typeof value === "number" && Number.isInteger(value);
  if (expected === "number") return typeof value === "number" && Number.isFinite(value);
  if (expected === "object") return typeof value === "object" && value !== null && !Array.isArray(value);
  return typeof value === expected;
}

function validateSchema(schema, data, path = "$") {
  const errors = [];

  if (!schema || typeof schema !== "object") {
    return { valid: false, errors: [{ path, message: "Schema must be an object" }] };
  }

  if (schema.type !== undefined) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!types.some((t) => matchesType(data, t))) {
      errors.push({ path, message: `Expected type ${types.join(" | ")}, got ${Array.isArray(data) ? "array" : data === null ? "null" : typeof data}` });
      return { valid: false, errors };
    }
  }

  if (schema.enum !== undefined) {
    const ok = schema.enum.some((item) => JSON.stringify(item) === JSON.stringify(data));
    if (!ok) {
      errors.push({ path, message: `Value must be one of: ${schema.enum.map((v) => JSON.stringify(v)).join(", ")}` });
    }
  }

  if (typeof data === "string") {
    if (schema.minLength !== undefined && data.length < schema.minLength) {
      errors.push({ path, message: `String length ${data.length} < minLength ${schema.minLength}` });
    }
    if (schema.maxLength !== undefined && data.length > schema.maxLength) {
      errors.push({ path, message: `String length ${data.length} > maxLength ${schema.maxLength}` });
    }
    if (schema.pattern !== undefined) {
      if (typeof schema.pattern !== "string" || schema.pattern.length > 512) {
        errors.push({ path, message: "Schema pattern must be a string <= 512 chars" });
      } else if (/(\([^)]*[+*][^)]*\)[+*?])|(\\[1-9])|(\(\?[<=!])/.test(schema.pattern)) {
        errors.push({ path, message: "Schema pattern contains unsupported ReDoS-prone construct" });
      } else {
        try {
          const re = new RegExp(schema.pattern);
          if (!re.test(data)) {
            errors.push({ path, message: `String does not match pattern ${schema.pattern}` });
          }
        } catch {
          errors.push({ path, message: `Invalid regex pattern: ${schema.pattern}` });
        }
      }
    }
    if (schema.format !== undefined && FORMAT_CHECKS[schema.format]) {
      if (!FORMAT_CHECKS[schema.format](data)) {
        errors.push({ path, message: `String is not a valid ${schema.format}` });
      }
    }
  }

  if (typeof data === "number") {
    if (schema.minimum !== undefined && data < schema.minimum) {
      errors.push({ path, message: `Number ${data} < minimum ${schema.minimum}` });
    }
    if (schema.maximum !== undefined && data > schema.maximum) {
      errors.push({ path, message: `Number ${data} > maximum ${schema.maximum}` });
    }
  }

  if (Array.isArray(data)) {
    if (schema.minItems !== undefined && data.length < schema.minItems) {
      errors.push({ path, message: `Array length ${data.length} < minItems ${schema.minItems}` });
    }
    if (schema.maxItems !== undefined && data.length > schema.maxItems) {
      errors.push({ path, message: `Array length ${data.length} > maxItems ${schema.maxItems}` });
    }
    if (schema.items) {
      data.forEach((item, idx) => {
        const res = validateSchema(schema.items, item, `${path}[${idx}]`);
        errors.push(...res.errors);
      });
    }
  }

  if (typeof data === "object" && data !== null && !Array.isArray(data)) {
    if (Array.isArray(schema.required)) {
      for (const reqKey of schema.required) {
        if (!(reqKey in data)) {
          errors.push({ path: `${path}.${reqKey}`, message: `Missing required property '${reqKey}'` });
        }
      }
    }

    const props = schema.properties || {};
    for (const [key, val] of Object.entries(data)) {
      if (key in props) {
        const res = validateSchema(props[key], val, `${path}.${key}`);
        errors.push(...res.errors);
      } else if (schema.additionalProperties === false) {
        errors.push({ path: `${path}.${key}`, message: `Additional property '${key}' is not allowed` });
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Breaking-change detector between two JSON Schemas.
 * Returns { breaking: boolean, changes: Array<{ severity: "breaking"|"non-breaking", path: string, message: string }> }.
 */

function diffSchemas(oldSchema, newSchema, path = "$") {
  const changes = [];

  if (!oldSchema || !newSchema || typeof oldSchema !== "object" || typeof newSchema !== "object") {
    return {
      breaking: true,
      changes: [{ severity: "breaking", path, message: "Both schemas must be objects" }],
    };
  }

  // Type changes
  if (oldSchema.type !== newSchema.type) {
    const oldTypes = Array.isArray(oldSchema.type) ? oldSchema.type : oldSchema.type ? [oldSchema.type] : [];
    const newTypes = Array.isArray(newSchema.type) ? newSchema.type : newSchema.type ? [newSchema.type] : [];
    const removedTypes = oldTypes.filter((t) => !newTypes.includes(t));
    if (removedTypes.length > 0 || (oldTypes.length === 0 && newTypes.length > 0)) {
      changes.push({
        severity: "breaking",
        path,
        message: `Type narrowed/changed from ${oldTypes.join("|") || "any"} to ${newTypes.join("|") || "any"}`,
      });
    } else {
      changes.push({
        severity: "non-breaking",
        path,
        message: `Type widened from ${oldTypes.join("|")} to ${newTypes.join("|")}`,
      });
    }
  }

  // Enum changes
  if (Array.isArray(oldSchema.enum) || Array.isArray(newSchema.enum)) {
    const oldSet = new Set((oldSchema.enum || []).map((v) => JSON.stringify(v)));
    const newSet = new Set((newSchema.enum || []).map((v) => JSON.stringify(v)));
    if (Array.isArray(oldSchema.enum) && Array.isArray(newSchema.enum)) {
      for (const item of oldSet) {
        if (!newSet.has(item)) {
          changes.push({ severity: "breaking", path, message: `Enum value ${item} removed` });
        }
      }
      for (const item of newSet) {
        if (!oldSet.has(item)) {
          changes.push({ severity: "non-breaking", path, message: `Enum value ${item} added` });
        }
      }
    } else if (!oldSchema.enum && newSchema.enum) {
      changes.push({ severity: "breaking", path, message: "Enum constraint added" });
    }
  }

  // Numeric/string/array bounds tightened
  if (newSchema.minimum !== undefined && (oldSchema.minimum === undefined || newSchema.minimum > oldSchema.minimum)) {
    changes.push({ severity: "breaking", path, message: `minimum tightened to ${newSchema.minimum}` });
  }
  if (newSchema.maximum !== undefined && (oldSchema.maximum === undefined || newSchema.maximum < oldSchema.maximum)) {
    changes.push({ severity: "breaking", path, message: `maximum tightened to ${newSchema.maximum}` });
  }
  if (newSchema.minLength !== undefined && (oldSchema.minLength === undefined || newSchema.minLength > oldSchema.minLength)) {
    changes.push({ severity: "breaking", path, message: `minLength tightened to ${newSchema.minLength}` });
  }
  if (newSchema.maxLength !== undefined && (oldSchema.maxLength === undefined || newSchema.maxLength < oldSchema.maxLength)) {
    changes.push({ severity: "breaking", path, message: `maxLength tightened to ${newSchema.maxLength}` });
  }

  // Required fields added
  const oldReq = new Set(oldSchema.required || []);
  const newReq = new Set(newSchema.required || []);
  for (const key of newReq) {
    if (!oldReq.has(key)) {
      changes.push({ severity: "breaking", path: `${path}.${key}`, message: `Property '${key}' became required` });
    }
  }
  for (const key of oldReq) {
    if (!newReq.has(key)) {
      changes.push({ severity: "non-breaking", path: `${path}.${key}`, message: `Property '${key}' is no longer required` });
    }
  }

  // additionalProperties tightened
  if (oldSchema.additionalProperties !== false && newSchema.additionalProperties === false) {
    changes.push({ severity: "breaking", path, message: "additionalProperties changed to false" });
  }

  // Properties removed or modified
  const oldProps = oldSchema.properties || {};
  const newProps = newSchema.properties || {};
  for (const key of Object.keys(oldProps)) {
    if (!(key in newProps)) {
      changes.push({ severity: "breaking", path: `${path}.${key}`, message: `Property '${key}' removed` });
    } else {
      const sub = diffSchemas(oldProps[key], newProps[key], `${path}.${key}`);
      changes.push(...sub.changes);
    }
  }
  for (const key of Object.keys(newProps)) {
    if (!(key in oldProps)) {
      changes.push({ severity: "non-breaking", path: `${path}.${key}`, message: `Optional property '${key}' added` });
    }
  }

  // Array items
  if (oldSchema.items && newSchema.items) {
    const sub = diffSchemas(oldSchema.items, newSchema.items, `${path}[]`);
    changes.push(...sub.changes);
  }

  return {
    breaking: changes.some((c) => c.severity === "breaking"),
    changes,
  };
}


const MAX_BODY_BYTES = 64 * 1024;

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "access-control-allow-origin": "*",
    },
  });
}

async function parseJsonBody(request) {
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) {
    throw new Error("Payload exceeds 64KiB limit");
  }
  return JSON.parse(text);
}

export default {
  async fetch(request) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "access-control-allow-origin": "*",
          "access-control-allow-methods": "GET, POST, OPTIONS",
          "access-control-allow-headers": "content-type",
        },
      });
    }

    if (request.method === "GET" && (url.pathname === "/" || url.pathname === "/health")) {
      return jsonResponse({
        ok: true,
        service: "contract-guard",
        version: "0.1.0",
        endpoints: ["POST /validate", "POST /diff"],
      });
    }

    if (request.method === "POST" && url.pathname === "/validate") {
      try {
        const body = await parseJsonBody(request);
        if (!body || typeof body !== "object" || !("schema" in body) || !("data" in body)) {
          return jsonResponse({ error: "Expected JSON body with { schema, data }" }, 400);
        }
        return jsonResponse(validateSchema(body.schema, body.data));
      } catch (err) {
        return jsonResponse({ error: err.message }, 400);
      }
    }

    if (request.method === "POST" && url.pathname === "/diff") {
      try {
        const body = await parseJsonBody(request);
        if (!body || typeof body !== "object" || !("oldSchema" in body) || !("newSchema" in body)) {
          return jsonResponse({ error: "Expected JSON body with { oldSchema, newSchema }" }, 400);
        }
        return jsonResponse(diffSchemas(body.oldSchema, body.newSchema));
      } catch (err) {
        return jsonResponse({ error: err.message }, 400);
      }
    }

    return jsonResponse({ error: "Not found" }, 404);
  },
};
