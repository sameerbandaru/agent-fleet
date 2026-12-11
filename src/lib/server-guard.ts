import "server-only";

import { headers } from "next/headers";

export async function assertSameOrigin(): Promise<void> {
  const h = await headers();
  const origin = h.get("origin");
  const host = h.get("host");
  if (!origin || !host) throw new Error("Forbidden");
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new Error("Forbidden");
  }
  if (originHost !== host) throw new Error("Forbidden");
}