/** GET /api/commons/steward-ledger — every act the founding steward has posted (GOV-007 V.III). */
import { NextResponse } from "next/server";
import { loadLedger } from "@/lib/proposals";

export const runtime = "nodejs";

export async function GET(): Promise<NextResponse> {
  return NextResponse.json({ entries: await loadLedger() });
}
