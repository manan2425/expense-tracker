import { NextResponse } from "next/server";
import {
  isSheetsConfigured,
  fetchSettlementsFromSheet,
  appendSettlementToSheet,
} from "@/lib/sheets";
import type { Settlement } from "@/types/expense";

export async function GET() {
  if (!isSheetsConfigured()) {
    return NextResponse.json({ mode: "demo", settlements: [] });
  }
  try {
    const settlements = await fetchSettlementsFromSheet();
    return NextResponse.json({ mode: "sheets", settlements });
  } catch (err) {
    console.error("Sheets GET /api/settlements error:", err);
    return NextResponse.json(
      { error: "Failed to fetch settlements from Google Sheets" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const settlement = (await req.json()) as Settlement;
  if (!isSheetsConfigured()) {
    return NextResponse.json({ mode: "demo", settlement });
  }
  try {
    await appendSettlementToSheet(settlement);
    return NextResponse.json({ mode: "sheets", settlement });
  } catch (err) {
    console.error("Sheets POST /api/settlements error:", err);
    return NextResponse.json(
      { error: "Failed to save settlement to Google Sheets" },
      { status: 500 }
    );
  }
}
