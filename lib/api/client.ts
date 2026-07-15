"use client";

/** Thin fetch wrapper for the REST API under /api/v1. Throws on non-2xx. */
const BASE = "/api/v1";

async function req(path: string, init?: RequestInit): Promise<unknown> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "content-type": "application/json" },
    ...init,
  });
  const json = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    const msg =
      (json as { error?: { message?: string } } | null)?.error?.message ?? `HTTP ${res.status}`;
    throw new Error(msg);
  }
  return json;
}

export const apiGet = (path: string) => req(path);
export const apiPost = (path: string, body?: unknown) =>
  req(path, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });
export const apiPut = (path: string, body?: unknown) =>
  req(path, { method: "PUT", body: body === undefined ? undefined : JSON.stringify(body) });
export const apiPatch = (path: string, body: unknown) =>
  req(path, { method: "PATCH", body: JSON.stringify(body) });
export const apiDelete = (path: string) => req(path, { method: "DELETE" });
