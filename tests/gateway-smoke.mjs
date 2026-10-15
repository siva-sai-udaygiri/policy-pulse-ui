// Verifies the running nginx gateway, including routes excluded from the browser.
import assert from "node:assert/strict";

const origin = new URL(process.env.STACK_URL || "http://localhost:5173");
assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname), "Local stack only");

async function request(path, expectedStatus = 200, options = {}) {
  const response = await fetch(new URL(path, origin), {
    ...options,
    signal: AbortSignal.timeout(10_000),
  });
  assert.equal(response.status, expectedStatus, path);
  assert.equal(response.headers.get("x-content-type-options"), "nosniff", path);
  assert.equal(response.headers.get("x-frame-options"), "SAMEORIGIN", path);
  assert.equal(response.headers.get("referrer-policy"), "same-origin", path);
  return response;
}

const html = await (await request("/")).text();
const asset = html.match(/src="(\/assets\/[^\"]+\.js)"/)?.[1];
assert.ok(asset, "Built JavaScript asset is present");
const staticResponse = await request(asset);
assert.match(staticResponse.headers.get("cache-control"), /max-age=31536000/);
assert.match(staticResponse.headers.get("cache-control"), /immutable/);
assert.match((await request("/policies")).headers.get("content-type"), /text\/html/);
assert.equal(await (await request("/healthz")).text(), "ok\n");

for (const path of ["/api/health", "/api/policies?size=1", "/api/notifications?size=1"]) {
  const response = await request(path);
  assert.match(response.headers.get("content-type"), /json/, path);
  assert.equal(response.headers.get("cache-control"), "no-store", path);
}
const graphql = await request("/customer/graphql", 200, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ query: "query { __typename }" }),
});
assert.equal((await graphql.json()).data.__typename, "Query");

for (const path of [
  "/api",
  "/api/unknown",
  "/api/policies-private",
  "/api/payments-private",
  "/api/notifications-private",
  "/api/health/private",
  "/customer/graphql/private",
  "/internal/assistant",
  "/internal/mcp/sse",
  "/internal/mcp/message",
  "/actuator/health",
  "/actuator/prometheus",
  "/mcp",
  "/api/policies/%2e%2e/%2e%2e/internal/mcp/sse",
]) {
  await request(path, 404);
}
console.log(
  "Gateway smoke passed: SPA/assets/security headers, service routing, no-store API responses, and 14 blocked routes.",
);
