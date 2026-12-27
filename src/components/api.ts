import type { describeOrder, previewOrder, viewCart } from "@/lib/orders";

export type Cart = Awaited<ReturnType<typeof viewCart>>;
export type Preview = Awaited<ReturnType<typeof previewOrder>>;
export type Order = ReturnType<typeof describeOrder>;

export class ApiError extends Error {
  constructor(
    message: string,
    readonly code?: string,
    readonly details: Record<string, any> = {},
  ) {
    super(message);
  }
}

export async function api<T = any>(path: string, method = "GET", body?: unknown): Promise<T> {
  const response = await fetch(path, {
    method,
    ...(body !== undefined && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = data.error ?? data;
    throw new ApiError(error.message ?? "Something went wrong. Please try again.", error.code, error);
  }
  return data;
}

export const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : "Something went wrong. Please try again.";

export const readable = (value: string) => value.replaceAll("_", " ");

export const allergenName = (value: string) =>
  ["peanut", "tree_nut", "egg"].includes(value) ? readable(value) + "s" : readable(value);
