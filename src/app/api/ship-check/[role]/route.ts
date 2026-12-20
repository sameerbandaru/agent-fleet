import { readShipCheckEvidence } from "@/lib/ship-check-evidence.server";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ role: string }> },
) {
  const bytes = await readShipCheckEvidence((await params).role);
  if (!bytes) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
