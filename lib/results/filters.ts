import "server-only";
import { getAdminClient } from "@/lib/supabase/admin";

export function academicYearShort(y: number): string {
  return `${y}–${String((y + 1) % 100).padStart(2, "0")}`;
}

export const classCollator = new Intl.Collator("en", {
  numeric: true,
  sensitivity: "base",
});

export interface FilterOptions {
  classes: string[];
  exams: string[];
  years: number[];
  /** Most recently issued year + exam, used as report defaults. */
  latest: { year: number; exam: string } | null;
}

/** Distinct class / exam / year values across all issued certificates. */
export async function loadFilterOptions(): Promise<FilterOptions> {
  const supabase = getAdminClient();
  const { data } = await supabase
    .from("results")
    .select("class, exam_type, academic_year, created_at")
    .order("created_at", { ascending: false })
    .limit(10000);
  const classes = new Set<string>();
  const exams = new Set<string>();
  const years = new Set<number>();
  for (const r of data ?? []) {
    if (r.class) classes.add(r.class as string);
    if (r.exam_type) exams.add(r.exam_type as string);
    if (r.academic_year) years.add(r.academic_year as number);
  }
  const first = data?.[0];
  return {
    classes: [...classes].sort(classCollator.compare),
    exams: [...exams].sort(),
    years: [...years].sort((a, b) => b - a),
    latest: first
      ? { year: first.academic_year as number, exam: first.exam_type as string }
      : null,
  };
}
