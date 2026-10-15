import { http, type HttpRequestOptions } from "./http.ts";

export async function requestGraphql<T>(
  url: string,
  query: string,
  variables: Record<string, unknown> = {},
  options: HttpRequestOptions = {},
): Promise<T> {
  const response = await http<{ data?: T; errors?: unknown }>(url, {
    ...options,
    method: "POST",
    body: { query, variables },
  });
  if (!response || (response.errors != null && !Array.isArray(response.errors)))
    throw new Error("Customer Service returned an invalid response.");
  if (Array.isArray(response.errors) && response.errors.length) {
    const messages = response.errors.map((error) =>
      typeof error === "object" &&
      error !== null &&
      "message" in error &&
      typeof error.message === "string"
        ? error.message
        : "Customer request failed.",
    );
    throw new Error(messages.join(". "));
  }
  if (response.data == null || typeof response.data !== "object")
    throw new Error("Customer Service returned an invalid response.");
  return response.data;
}
