import { validateSchema } from "./validate.js";
import { diffSchemas } from "./diff.js";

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
