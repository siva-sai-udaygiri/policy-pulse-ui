import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { requestGraphql } from "../src/api/graphql.ts";

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});

test("sends GraphQL variables and extracts customer data", async () => {
  globalThis.fetch = async (_url, options) => {
    assert.deepEqual(JSON.parse(options.body), {
      query: "query Customer($id: ID!) { customer(id: $id) { id } }",
      variables: { id: "7" },
    });
    return Response.json({ data: { customer: { id: "7" } } });
  };
  assert.deepEqual(
    await requestGraphql(
      "/customer/graphql",
      "query Customer($id: ID!) { customer(id: $id) { id } }",
      { id: "7" },
    ),
    { customer: { id: "7" } },
  );
});

test("surfaces GraphQL errors even when HTTP is 200 with partial data", async () => {
  globalThis.fetch = async () =>
    Response.json({ data: { customer: null }, errors: [{ message: "Customer not found" }] });
  await assert.rejects(
    requestGraphql("/customer/graphql", "query { customer(id: 7) { id } }"),
    /Customer not found/,
  );
});

test("rejects missing data and malformed GraphQL error payloads", async () => {
  for (const response of [{}, { errors: "bad payload" }, { data: null }, { data: "wrong shape" }]) {
    globalThis.fetch = async () => Response.json(response);
    await assert.rejects(
      requestGraphql("/customer/graphql", "query { customers { totalElements } }"),
      /invalid response/,
    );
  }
});
