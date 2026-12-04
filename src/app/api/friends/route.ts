import { NextResponse } from "next/server";
import {
  isSheetsConfigured,
  fetchFriendsFromSheet,
  appendFriendToSheet,
} from "@/lib/sheets";
import type { Friend } from "@/types/expense";

export async function GET() {
  if (!isSheetsConfigured()) {
    return NextResponse.json({ mode: "demo", friends: [] });
  }
  try {
    const friends = await fetchFriendsFromSheet();
    return NextResponse.json({ mode: "sheets", friends });
  } catch (err) {
    console.error("Sheets GET /api/friends error:", err);
    return NextResponse.json(
      { error: "Failed to fetch friends from Google Sheets" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const friend = (await req.json()) as Friend;
  if (!isSheetsConfigured()) {
    return NextResponse.json({ mode: "demo", friend });
  }
  try {
    await appendFriendToSheet(friend);
    return NextResponse.json({ mode: "sheets", friend });
  } catch (err) {
    console.error("Sheets POST /api/friends error:", err);
    return NextResponse.json(
      { error: "Failed to save friend to Google Sheets" },
      { status: 500 }
    );
  }
}
