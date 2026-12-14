import { isDemoMode } from "@/lib/env";
import { NextResponse } from "next/server";

/**
 * Mints the short-lived fct_ token the browser uses for the storage plane.
 * The token binds its scope: storage calls are locked to its user_id/app_id.
 * For multi-user apps, derive user_id from your server-side auth session
 * here — never from the request body.
 */
async function mintToken() {
  const { openui, userId } = await import("@/lib/openui");
  try {
    return await openui.createFrontendToken({ userId });
  } catch (error) {
    // Gateway/network failures are retried once; 4xx errors are not.
    const status = (error as { status?: number }).status;
    if (status !== undefined && status < 500) throw error;
    await new Promise((resolve) => setTimeout(resolve, 500));
    return openui.createFrontendToken({ userId });
  }
}

export async function POST() {
  if (isDemoMode()) {
    return NextResponse.json(
      { error: { message: "Live storage is disabled in demo mode." } },
      { status: 403, headers: { "Cache-Control": "private, no-store" } },
    );
  }
  try {
    const { token, expires_at } = await mintToken();
    return NextResponse.json(
      { token, expires_at },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    // A missing THESYS_API_KEY has no status: let it surface as is.
    const status = (error as { status?: number }).status;
    if (status === undefined) throw error;
    console.error("[frontend-token] mint failed:", status, (error as Error).message);
    return NextResponse.json(
      { error: { message: (error as Error).message } },
      { status, headers: { "Cache-Control": "private, no-store" } },
    );
  }
}
