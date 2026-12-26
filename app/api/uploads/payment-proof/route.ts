import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Manual payment deposits are retired. Berrapay is the only deposit
// method. New proof uploads are disabled; existing deposit records
// and their screenshot URLs are preserved and still readable in the
// admin deposit history. No files are deleted here.
export async function POST() {
  return NextResponse.json(
    {
      success: false,
      error:
        "Manual payment uploads are no longer accepted. Please deposit with Berrapay.",
    },
    {
      status: 410,
      headers: { "Cache-Control": "no-store" },
    }
  );
}
