import type { InterpreterRequest } from "@openuidev/server";
import { isDemoMode } from "@/lib/env";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (isDemoMode()) {
    return Response.json(
      { error: { message: "Live boards are disabled in demo mode." } },
      { status: 403 },
    );
  }
  let body: InterpreterRequest;
  try {
    body = (await request.json()) as InterpreterRequest;
  } catch {
    return Response.json({ error: { message: "Invalid JSON body" } }, { status: 400 });
  }
  if (!body || typeof body.name !== "string") {
    return Response.json({ error: { message: "name is required" } }, { status: 400 });
  }
  try {
    const { dashboardContext, dashboards } = await import("@/lib/dashboards");
    const result = await dashboards.interpreter.execute(body, dashboardContext, {
      signal: request.signal,
      timeoutMs: 60_000,
    });
    return Response.json({ result }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const status = (error as { status?: number }).status ?? 500;
    return Response.json(
      { error: { message: error instanceof Error ? error.message : "Interpreter error" } },
      { status },
    );
  }
}
