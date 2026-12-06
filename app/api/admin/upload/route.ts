import { NextResponse } from "next/server";
import { parseCsvText } from "@/lib/parse/csv";
import { parseExcelBuffer } from "@/lib/parse/excel";
import {
  validateMarksRow,
  type RowError,
  type ValidatedMarksRow,
} from "@/lib/parse/validate";
import { dedupeRows } from "@/lib/parse/normalize";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  if (!form) {
    return NextResponse.json(
      { error: "Expected multipart/form-data" },
      { status: 400 },
    );
  }
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "Missing 'file' field" },
      { status: 400 },
    );
  }

  const filename = file.name.toLowerCase();
  let raw: Record<string, unknown>[];
  try {
    if (filename.endsWith(".csv") || file.type === "text/csv") {
      raw = parseCsvText(await file.text());
    } else if (filename.endsWith(".xlsx") || filename.endsWith(".xls")) {
      raw = parseExcelBuffer(await file.arrayBuffer());
    } else {
      return NextResponse.json(
        { error: "Unsupported file type. Use .csv or .xlsx." },
        { status: 400 },
      );
    }
  } catch (e) {
    return NextResponse.json(
      {
        error: `Parse failed: ${
          e instanceof Error ? e.message : "unknown error"
        }`,
      },
      { status: 400 },
    );
  }

  const validRows: ValidatedMarksRow[] = [];
  const errors: RowError[] = [];
  raw.forEach((r, idx) => {
    const { row, errors: e } = validateMarksRow(r, idx + 2);
    errors.push(...e);
    if (row) validRows.push(row);
  });

  // The marks sheet is the single source of truth: name, class, section and
  // (optional) enrollment come straight from it. No registry lookup.
  const rows = dedupeRows(validRows);
  return NextResponse.json({ rows, errors });
}
