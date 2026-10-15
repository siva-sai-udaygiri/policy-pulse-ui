import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { http, download } from "../src/api/http.ts";
import { ApiError } from "../src/api/problemDetails.ts";

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});

test("preserves Spring problem+json details on a conflict", async () => {
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ title: "Conflict", detail: "Payment already processed" }), {
      status: 409,
      headers: { "Content-Type": "application/problem+json" },
    });
  await assert.rejects(
    http("/api/payments"),
    (error) =>
      error instanceof ApiError &&
      error.status === 409 &&
      error.message === "Payment already processed",
  );
});

test("displays backend validation fields", async () => {
  globalThis.fetch = async () =>
    Response.json(
      { message: "Validation failed", fieldErrors: { premium: "Premium must be positive" } },
      { status: 400 },
    );
  await assert.rejects(http("/api/policies"), /Validation failed. Premium must be positive/);
});

test("lets fetch choose the multipart boundary and preserves upload bytes", async () => {
  const body = new FormData();
  body.append("file", new Blob(["document"]), "policy.txt");
  globalThis.fetch = async (_url, options) => {
    assert.equal(options.body, body);
    assert.equal(options.headers["Content-Type"], undefined);
    assert.equal(await options.body.get("file").text(), "document");
    return Response.json({ hasDocument: true });
  };
  assert.deepEqual(await http("/api/policies/1/document", { method: "POST", body }), {
    hasDocument: true,
  });
});

test("sends the idempotency header with a JSON payment request", async () => {
  globalThis.fetch = async (_url, options) => {
    assert.equal(options.headers["Idempotency-Key"], "stable-request-key");
    assert.equal(options.headers["Content-Type"], "application/json");
    assert.deepEqual(JSON.parse(options.body), { policyId: 7, amount: 25 });
    return Response.json({ id: 8 });
  };
  assert.deepEqual(
    await http("/api/payments", {
      method: "POST",
      headers: { "Idempotency-Key": "stable-request-key" },
      body: { policyId: 7, amount: 25 },
    }),
    { id: 8 },
  );
});

test("supports empty successful delete responses", async () => {
  globalThis.fetch = async () => new Response(null, { status: 204 });
  assert.equal(await http("/api/policies/1", { method: "DELETE" }), undefined);
});

test("preserves binary document downloads", async () => {
  globalThis.fetch = async () =>
    new Response(new Uint8Array([0, 128, 255]), {
      headers: { "Content-Type": "application/octet-stream" },
    });
  assert.deepEqual(
    new Uint8Array(await (await download("/api/policies/1/document")).arrayBuffer()),
    new Uint8Array([0, 128, 255]),
  );
});

test("normalizes timeout without swallowing a user cancellation", async () => {
  globalThis.fetch = async (_url, options) =>
    new Promise((_resolve, reject) =>
      options.signal.addEventListener(
        "abort",
        () => reject(new DOMException("Aborted", "AbortError")),
        { once: true },
      ),
    );
  await assert.rejects(
    http("/api/policies", { timeoutMs: 5 }),
    (error) => error instanceof ApiError && error.status === 408,
  );
  const controller = new AbortController();
  const request = http("/api/policies", { signal: controller.signal });
  controller.abort();
  await assert.rejects(request, (error) => error.name === "AbortError");
});

test("normalizes unavailable service and non-JSON proxy failures", async () => {
  globalThis.fetch = async () => {
    throw new TypeError("fetch failed");
  };
  await assert.rejects(http("/api/policies"), /Cannot reach the service/);
  globalThis.fetch = async () => new Response("<h1>Bad gateway</h1>", { status: 502 });
  await assert.rejects(
    http("/api/policies"),
    (error) => error instanceof ApiError && error.status === 502,
  );
});

test("rejects a successful HTML fallback and malformed JSON", async () => {
  globalThis.fetch = async () => new Response("<html>SPA fallback</html>", { status: 200 });
  await assert.rejects(http("/api/policies"), /unexpected response/);
  globalThis.fetch = async () =>
    new Response("{broken", { headers: { "Content-Type": "application/json" } });
  await assert.rejects(http("/api/policies"), /invalid JSON/);
});
