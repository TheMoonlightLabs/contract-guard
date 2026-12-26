/**
 * Breaking-change detector between two JSON Schemas.
 * Returns { breaking: boolean, changes: Array<{ severity: "breaking"|"non-breaking", path: string, message: string }> }.
 */

export function diffSchemas(oldSchema, newSchema, path = "$") {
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
