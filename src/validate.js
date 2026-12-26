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

export function validateSchema(schema, data, path = "$") {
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
