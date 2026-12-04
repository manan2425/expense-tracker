import { NextResponse } from "next/server";
import {
  isSheetsConfigured,
  fetchExpensesFromSheet,
  appendExpenseToSheet,
  deleteExpenseFromSheet,
} from "@/lib/sheets";
import type { Expense } from "@/types/expense";

export async function GET() {
  if (!isSheetsConfigured()) {
    return NextResponse.json({ mode: "demo", expenses: [] });
  }
  try {
    const expenses = await fetchExpensesFromSheet();
    return NextResponse.json({ mode: "sheets", expenses });
  } catch (err) {
    console.error("Sheets GET /api/expenses error:", err);
    return NextResponse.json(
      { error: "Failed to fetch expenses from Google Sheets" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const expense = (await req.json()) as Expense;
  if (!isSheetsConfigured()) {
    return NextResponse.json({ mode: "demo", expense });
  }
  try {
    await appendExpenseToSheet(expense);
    return NextResponse.json({ mode: "sheets", expense });
  } catch (err) {
    console.error("Sheets POST /api/expenses error:", err);
    return NextResponse.json(
      { error: "Failed to save expense to Google Sheets" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing expense id" }, { status: 400 });
  }
  if (!isSheetsConfigured()) {
    return NextResponse.json({ mode: "demo", deleted: id });
  }
  try {
    await deleteExpenseFromSheet(id);
    return NextResponse.json({ mode: "sheets", deleted: id });
  } catch (err) {
    console.error("Sheets DELETE /api/expenses error:", err);
    return NextResponse.json(
      { error: "Failed to delete expense from Google Sheets" },
      { status: 500 }
    );
  }
}
