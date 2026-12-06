import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { getAdminClient } from "@/lib/supabase/admin";
import { EXAM_TYPES } from "@/lib/parse/validate";

export const runtime = "nodejs";

const DEFAULT_SUBJECTS = ["English", "Hindi", "Mathematics", "Science", "Social Science"];
const FIXED_COLUMNS = ["name", "class", "section", "enrollment", "exam_type"] as const;

interface PastResult {
  name: string;
  class: string;
  section: string | null;
  enrollment: string | null;
  academic_year: number | null;
  created_at: string;
  subjects_json: { subject: string }[] | null;
}

/**
 * Students and subjects from this class's most recent academic year, so the
 * sheet comes pre-filled and teachers only type marks.
 */
async function prefillFor(cls: string) {
  const supabase = getAdminClient();
  const { data, error } = await supabase
    .from("results")
    .select("name, class, section, enrollment, academic_year, created_at, subjects_json")
    .eq("class", cls)
    .order("created_at", { ascending: false })
    .limit(2000);
  if (error) throw error;
  const rows = (data ?? []) as PastResult[];
  if (rows.length === 0) return { students: [], subjects: [] as string[] };

  const latestYear = rows[0].academic_year;
  const recent = rows.filter((r) => r.academic_year === latestYear);

  // Subjects in the order they appear on the most recent certificates.
  const subjects: string[] = [];
  for (const r of recent) {
    for (const s of r.subjects_json ?? []) {
      if (s.subject && !subjects.includes(s.subject)) subjects.push(s.subject);
    }
  }

  // One line per student (newest record wins).
  const seen = new Set<string>();
  const students: { name: string; section: string | null; enrollment: string | null }[] = [];
  for (const r of recent) {
    const key = r.enrollment
      ? `e:${r.enrollment}`
      : `n:${r.name.toLowerCase().replace(/\s+/g, " ")}|${(r.section ?? "").toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    students.push({ name: r.name, section: r.section, enrollment: r.enrollment });
  }
  students.sort(
    (a, b) =>
      (a.section ?? "").localeCompare(b.section ?? "") || a.name.localeCompare(b.name),
  );
  return { students, subjects };
}

function safeName(s: string): string {
  return s.replace(/[^A-Za-z0-9 _-]/g, "").trim().replace(/\s+/g, "-") || "class";
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const format = url.searchParams.get("format") === "csv" ? "csv" : "xlsx";
  const cls = (url.searchParams.get("class") ?? "").trim();
  const examParam = (url.searchParams.get("exam") ?? "").trim();
  const exam = (EXAM_TYPES as readonly string[]).includes(examParam) ? examParam : "";

  let students: { name: string; section: string | null; enrollment: string | null }[] = [];
  let subjects = DEFAULT_SUBJECTS;
  if (cls) {
    try {
      const pre = await prefillFor(cls);
      students = pre.students;
      if (pre.subjects.length) subjects = pre.subjects;
    } catch (e) {
      return NextResponse.json(
        { error: e instanceof Error ? e.message : "Could not load class" },
        { status: 500 },
      );
    }
  }

  const header = [...FIXED_COLUMNS, ...subjects];
  const body: (string | number)[][] = students.map((s) => [
    s.name,
    cls,
    s.section ?? "",
    s.enrollment ?? "",
    exam,
    ...subjects.map(() => ""),
  ]);
  if (body.length === 0 && (cls || exam)) {
    // No past students: one starter row with the chosen class / exam.
    body.push(["", cls, "", "", exam, ...subjects.map(() => "")]);
  }

  const base = `marks-${cls ? safeName(cls) : "template"}${exam ? `-${safeName(exam)}` : ""}`;

  if (format === "csv") {
    const sheet = XLSX.utils.aoa_to_sheet([header, ...body]);
    const csv = XLSX.utils.sheet_to_csv(sheet);
    // BOM so Excel opens Hindi / special characters correctly.
    return new Response(`﻿${csv}\n`, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${base}.csv"`,
      },
    });
  }

  const wb = XLSX.utils.book_new();
  const marks = XLSX.utils.aoa_to_sheet([header, ...body]);
  marks["!cols"] = header.map((h) => ({
    wch: h === "name" ? 28 : Math.max(10, h.length + 2),
  }));
  // The upload reads only the FIRST sheet, so marks must stay first.
  XLSX.utils.book_append_sheet(wb, marks, "Marks");
  const help = XLSX.utils.aoa_to_sheet([
    ["How to fill this sheet"],
    [""],
    ["• Enter each subject's mark out of 100 in its column. Leave the column headings as they are."],
    ["• exam_type must be one of: " + EXAM_TYPES.join(", ")],
    ["• enrollment is optional — leave it blank if the student does not have one yet."],
    ["• A row with NO marks at all is skipped (e.g. an absent student). A single blank subject counts as 0."],
    ["• To add a subject, add a new column with the subject name as the heading."],
    ["• To add a student, add a row. Delete rows of students who have left."],
    ["• Upload this file on the Dashboard; only the first sheet (Marks) is read."],
  ]);
  help["!cols"] = [{ wch: 110 }];
  XLSX.utils.book_append_sheet(wb, help, "Instructions");
  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;

  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${base}.xlsx"`,
    },
  });
}
