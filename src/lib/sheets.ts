import { google } from "googleapis";
import type { Expense, Friend, Settlement, Category, SplitType, SplitShare } from "@/types/expense";

const SHEET_ID = process.env.GOOGLE_SHEET_ID || "";
const CLIENT_EMAIL = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || "";
const PRIVATE_KEY = (process.env.GOOGLE_PRIVATE_KEY || "")
  .trim()
  .replace(/^["']|["']$/g, "")
  .replace(/\\n/g, "\n")
  .replace(/\r\n/g, "\n");

const TAB = "Sheet1";
const HEADERS = [
  "id",
  "date",
  "type",
  "title",
  "amount",
  "category",
  "paidBy",
  "splitType",
  "friendImpact",
  "splitsJson",
  "notes",
];

export function isSheetsConfigured(): boolean {
  return Boolean(SHEET_ID && CLIENT_EMAIL && PRIVATE_KEY);
}

function getSheetsClient() {
  const auth = new google.auth.JWT({
    email: CLIENT_EMAIL,
    key: PRIVATE_KEY,
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });
  return google.sheets({ version: "v4", auth });
}

/**
 * Ensures Sheet1 has the header row in A1:K1. Does not create extra tabs.
 */
async function ensureHeaders() {
  if (!isSheetsConfigured()) return;
  const sheets = getSheetsClient();
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SHEET_ID,
    range: `${TAB}!A1:K1`,
  });
  if (!res.data.values || res.data.values.length === 0) {
    await sheets.spreadsheets.values.update({
      spreadsheetId: SHEET_ID,
      range: `${TAB}!A1`,
      valueInputOption: "RAW",
      requestBody: { values: [HEADERS] },
    });
    await styleSheet(sheets);
  }
}

async function styleSheet(sheets: ReturnType<typeof google.sheets>) {
  const meta = await sheets.spreadsheets.get({ spreadsheetId: SHEET_ID });
  const sheet = (meta.data.sheets || []).find((s) => s.properties?.title === TAB);
  const sheetId = sheet?.properties?.sheetId;
  if (sheetId === undefined) return;

  await sheets.spreadsheets.batchUpdate({
    spreadsheetId: SHEET_ID,
    requestBody: {
      requests: [
        // Freeze header row
        {
          updateSheetProperties: {
            properties: { sheetId, gridProperties: { frozenRowCount: 1 } },
            fields: "gridProperties.frozenRowCount",
          },
        },
        // Style header row: emerald background, bold white text
        {
          repeatCell: {
            range: { sheetId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: 11 },
            cell: {
              userEnteredFormat: {
                backgroundColor: { red: 0.02, green: 0.59, blue: 0.41 },
                textFormat: { bold: true, fontSize: 10, foregroundColor: { red: 1, green: 1, blue: 1 } },
                horizontalAlignment: "CENTER",
                verticalAlignment: "MIDDLE",
              },
            },
            fields: "userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment)",
          },
        },
        // Currency format for amount (col E = index 4)
        {
          repeatCell: {
            range: { sheetId, startRowIndex: 1, startColumnIndex: 4, endColumnIndex: 5 },
            cell: {
              userEnteredFormat: {
                numberFormat: { type: "CURRENCY", pattern: "₹#,##0.00" },
              },
            },
            fields: "userEnteredFormat.numberFormat",
          },
        },
        // Signed +/- currency format for friendImpact (col I = index 8)
        {
          repeatCell: {
            range: { sheetId, startRowIndex: 1, startColumnIndex: 8, endColumnIndex: 9 },
            cell: {
              userEnteredFormat: {
                numberFormat: { type: "NUMBER", pattern: "+₹#,##0.00;-₹#,##0.00;₹0.00" },
                textFormat: { bold: true },
              },
            },
            fields: "userEnteredFormat(numberFormat,textFormat.bold)",
          },
        },
        // Green text for positive friendImpact (> 0)
        {
          addConditionalFormatRule: {
            rule: {
              ranges: [{ sheetId, startRowIndex: 1, startColumnIndex: 8, endColumnIndex: 9 }],
              booleanRule: {
                condition: { type: "NUMBER_GREATER", values: [{ userEnteredValue: "0" }] },
                format: { textFormat: { foregroundColor: { red: 0.02, green: 0.59, blue: 0.41 } } },
              },
            },
            index: 0,
          },
        },
        // Red text for negative friendImpact (< 0)
        {
          addConditionalFormatRule: {
            rule: {
              ranges: [{ sheetId, startRowIndex: 1, startColumnIndex: 8, endColumnIndex: 9 }],
              booleanRule: {
                condition: { type: "NUMBER_LESS", values: [{ userEnteredValue: "0" }] },
                format: { textFormat: { foregroundColor: { red: 0.88, green: 0.11, blue: 0.28 } } },
              },
            },
            index: 1,
          },
        },
        // Auto-resize columns A:K
        {
          autoResizeDimensions: {
            dimensions: { sheetId, dimension: "COLUMNS", startIndex: 0, endIndex: 11 },
          },
        },
      ],
    },
  });
}

/**
 * Positive = you take from friend; Negative = you give to friend.
 */
function computeFriendImpact(exp: Expense): number {
  if (exp.splitType === "personal" || exp.splits.length === 0) return 0;
  if (exp.paidBy === "You") {
    const othersOweYou = exp.splits
      .filter((s) => s.name !== "You")
      .reduce((sum, s) => sum + s.amount, 0);
    return Math.round(othersOweYou * 100) / 100;
  }
  const yourShare = exp.splits.find((s) => s.name === "You")?.amount || 0;
  return -Math.round(yourShare * 100) / 100;
}

function parseAmount(val: unknown): number {
  if (typeof val === "number") return isNaN(val) ? 0 : val;
  const cleaned = String(val ?? "0").replace(/[^0-9.-]/g, "");
  const num = Number(cleaned);
  return isNaN(num) ? 0 : num;
}

async function getAllRows(): Promise<string[][]> {
  await ensureHeaders();
  const sheets = getSheetsClient();
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SHEET_ID,
    range: `${TAB}!A2:K`,
    valueRenderOption: "UNFORMATTED_VALUE",
    dateTimeRenderOption: "FORMATTED_STRING",
  });
  return (res.data.values || []) as string[][];
}

function toDDMMYYYY(dateStr: string): string {
  const m = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : dateStr;
}

function toYYYYMMDD(dateStr: string): string {
  const m = dateStr.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : dateStr;
}

export async function fetchExpensesFromSheet(): Promise<Expense[]> {
  const rows = await getAllRows();
  return rows
    .filter((r) => r[0] && r[2] === "expense")
    .map((r) => {
      let splits: SplitShare[] = [];
      try {
        splits = r[9] ? JSON.parse(r[9]) : [];
      } catch {
        splits = [];
      }
      return {
        id: String(r[0]),
        date: toYYYYMMDD(String(r[1] || "")),
        title: String(r[3] || ""),
        amount: parseAmount(r[4]),
        category: (r[5] || "Other") as Category,
        paidBy: String(r[6] || "You"),
        splitType: (r[7] || "personal") as SplitType,
        splits,
        notes: r[10] ? String(r[10]) : "",
      };
    });
}

export async function appendExpenseToSheet(expense: Expense): Promise<void> {
  await ensureHeaders();
  const sheets = getSheetsClient();
  const impact = computeFriendImpact(expense);
  await sheets.spreadsheets.values.append({
    spreadsheetId: SHEET_ID,
    range: `${TAB}!A:K`,
    valueInputOption: "RAW",
    requestBody: {
      values: [
        [
          expense.id,
          toDDMMYYYY(expense.date),
          "expense",
          expense.title,
          expense.amount,
          expense.category,
          expense.paidBy,
          expense.splitType,
          impact,
          JSON.stringify(expense.splits || []),
          expense.notes || "",
        ],
      ],
    },
  });
}

export async function deleteExpenseFromSheet(id: string): Promise<void> {
  const sheets = getSheetsClient();
  const meta = await sheets.spreadsheets.get({ spreadsheetId: SHEET_ID });
  const sheet = (meta.data.sheets || []).find((s) => s.properties?.title === TAB);
  const sheetGid = sheet?.properties?.sheetId;
  if (sheetGid === undefined) return;

  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SHEET_ID,
    range: `${TAB}!A2:A`,
  });
  const rows = res.data.values || [];
  const rowIndex = rows.findIndex((r) => r[0] === id);
  if (rowIndex === -1) return;

  await sheets.spreadsheets.batchUpdate({
    spreadsheetId: SHEET_ID,
    requestBody: {
      requests: [
        {
          deleteDimension: {
            range: {
              sheetId: sheetGid,
              dimension: "ROWS",
              startIndex: rowIndex + 1,
              endIndex: rowIndex + 2,
            },
          },
        },
      ],
    },
  });
}

export async function fetchFriendsFromSheet(): Promise<Friend[]> {
  const rows = await getAllRows();
  return rows
    .filter((r) => r[0] && r[2] === "friend")
    .map((r) => ({
      id: String(r[0]),
      name: String(r[3] || ""),
      upiOrNote: r[10] ? String(r[10]) : "",
    }));
}

export async function appendFriendToSheet(friend: Friend): Promise<void> {
  await ensureHeaders();
  const sheets = getSheetsClient();
  await sheets.spreadsheets.values.append({
    spreadsheetId: SHEET_ID,
    range: `${TAB}!A:K`,
    valueInputOption: "RAW",
    requestBody: {
      values: [
        [
          friend.id,
          toDDMMYYYY(new Date().toLocaleDateString("en-CA")),
          "friend",
          friend.name,
          0,
          "",
          "",
          "",
          0,
          "",
          friend.upiOrNote || "",
        ],
      ],
    },
  });
}

export async function fetchSettlementsFromSheet(): Promise<Settlement[]> {
  const rows = await getAllRows();
  return rows
    .filter((r) => r[0] && r[2] === "settlement")
    .map((r) => ({
      id: String(r[0]),
      date: toYYYYMMDD(String(r[1] || "")),
      from: String(r[6] || ""),
      to: String(r[7] || ""),
      amount: parseAmount(r[4]),
      note: r[10] ? String(r[10]) : "",
    }));
}

export async function appendSettlementToSheet(settlement: Settlement): Promise<void> {
  await ensureHeaders();
  const sheets = getSheetsClient();
  // Positive if friend paid you (taking), Negative if you paid friend (giving)
  const impact = settlement.to === "You" ? settlement.amount : -settlement.amount;
  await sheets.spreadsheets.values.append({
    spreadsheetId: SHEET_ID,
    range: `${TAB}!A:K`,
    valueInputOption: "RAW",
    requestBody: {
      values: [
        [
          settlement.id,
          toDDMMYYYY(settlement.date),
          "settlement",
          `Settlement: ${settlement.from} -> ${settlement.to}`,
          settlement.amount,
          "Settlement",
          settlement.from,
          settlement.to,
          impact,
          "",
          settlement.note || "",
        ],
      ],
    },
  });
}
