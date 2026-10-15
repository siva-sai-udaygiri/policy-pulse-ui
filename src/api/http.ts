import { ApiError, type ProblemDetails } from "./problemDetails.ts";

export type HttpRequestOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  headers?: Record<string, string>;
  body?: unknown;
  timeoutMs?: number;
  signal?: AbortSignal;
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

async function errorFrom(response: Response): Promise<ApiError> {
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    /* An upstream proxy may return HTML. */
  }
  const problem = isObject(payload) ? (payload as ProblemDetails) : undefined;
  const detail = problem?.detail || problem?.message || problem?.title;
  const fields = problem?.fieldErrors;
  const message = [
    detail || `Request failed (${response.status})`,
    fields ? Object.values(fields).join(". ") : "",
  ]
    .filter(Boolean)
    .join(". ");
  return new ApiError(message, response.status, problem);
}

async function request<T>(
  url: string,
  options: HttpRequestOptions,
  decode: (response: Response) => Promise<T>,
): Promise<T> {
  const controller = new AbortController();
  const timeoutMs = options.timeoutMs ?? 10_000;
  const timeoutId = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  const abort = () => controller.abort(options.signal?.reason);
  options.signal?.addEventListener("abort", abort, { once: true });
  if (options.signal?.aborted) abort();
  const multipart = options.body instanceof FormData;
  try {
    const response = await fetch(url, {
      method: options.method ?? "GET",
      headers: {
        ...(options.body !== undefined && !multipart ? { "Content-Type": "application/json" } : {}),
        ...options.headers,
      },
      body:
        options.body === undefined
          ? undefined
          : multipart
            ? (options.body as FormData)
            : JSON.stringify(options.body),
      signal: controller.signal,
    });
    if (!response.ok) throw await errorFrom(response);
    return await decode(response);
  } catch (error) {
    if (options.signal?.aborted) throw new DOMException("Request cancelled", "AbortError");
    if (controller.signal.aborted)
      throw new ApiError(`Request timed out after ${timeoutMs / 1000} seconds. Please retry.`, 408);
    if (error instanceof TypeError)
      throw new ApiError("Cannot reach the service. Check the connection and retry.", 0);
    throw error;
  } finally {
    globalThis.clearTimeout(timeoutId);
    options.signal?.removeEventListener("abort", abort);
  }
}

export function http<T>(url: string, options: HttpRequestOptions = {}): Promise<T> {
  return request(url, options, async (response) => {
    if (response.status === 204 || response.headers.get("content-length") === "0")
      return undefined as T;
    const contentType = response.headers.get("content-type") ?? "";
    if (!contentType.includes("json")) {
      if (!(await response.text()).trim()) return undefined as T;
      throw new ApiError(
        "The service returned an unexpected response. Check the service connection.",
        502,
      );
    }
    try {
      return (await response.json()) as T;
    } catch {
      throw new ApiError("The service returned invalid JSON. Please retry.", 502);
    }
  });
}

export function download(url: string, options: HttpRequestOptions = {}): Promise<Blob> {
  return request(url, options, (response) => response.blob());
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong. Please retry.";
}
