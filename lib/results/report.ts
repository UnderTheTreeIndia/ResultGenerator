import { GRADE_BANDS, gradeFor, type GradeBand } from "@/lib/grading/grade";

/** Pass mark used by the grading scale (D starts at 33). */
export const PASS_MARK = 33;

export interface ReportResult {
  id: string;
  certificate_id: string;
  name: string;
  class: string;
  section: string | null;
  enrollment: string | null;
  overall_grade: string;
  average: number | string;
  subjects_json: { subject: string; grade: string; mark?: number | null }[];
}

export interface SubjectStat {
  subject: string;
  students: number;
  average: number;
  highest: number;
  lowest: number;
  belowPass: number;
}

export interface StudentLine {
  id: string;
  certificate_id: string;
  name: string;
  section: string | null;
  enrollment: string | null;
  average: number;
  overall: GradeBand;
  failedSubjects: string[];
}

export interface ClassReport {
  className: string;
  students: number;
  average: number;
  gradeCounts: Record<GradeBand, number>;
  subjects: SubjectStat[];
  ranked: StudentLine[];
  /** Overall D or F, or below the pass mark in any subject. */
  needsAttention: StudentLine[];
}

function toNumber(v: number | string | null | undefined): number {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
}

function emptyCounts(): Record<GradeBand, number> {
  return Object.fromEntries(GRADE_BANDS.map((g) => [g, 0])) as Record<
    GradeBand,
    number
  >;
}

function asBand(g: string, fallbackAverage: number): GradeBand {
  return (GRADE_BANDS as string[]).includes(g)
    ? (g as GradeBand)
    : gradeFor(fallbackAverage);
}

export function buildClassReport(
  className: string,
  results: ReportResult[],
): ClassReport {
  const gradeCounts = emptyCounts();
  const bySubject = new Map<string, number[]>();
  const lines: StudentLine[] = [];

  for (const r of results) {
    const average = toNumber(r.average);
    const overall = asBand(r.overall_grade, average);
    gradeCounts[overall] += 1;

    const failedSubjects: string[] = [];
    for (const s of r.subjects_json ?? []) {
      if (s.mark === null || s.mark === undefined) continue;
      const mark = toNumber(s.mark);
      const arr = bySubject.get(s.subject) ?? [];
      arr.push(mark);
      bySubject.set(s.subject, arr);
      if (mark < PASS_MARK) failedSubjects.push(s.subject);
    }

    lines.push({
      id: r.id,
      certificate_id: r.certificate_id,
      name: r.name,
      section: r.section,
      enrollment: r.enrollment,
      average,
      overall,
      failedSubjects,
    });
  }

  const subjects: SubjectStat[] = [...bySubject.entries()].map(
    ([subject, marks]) => ({
      subject,
      students: marks.length,
      average: marks.reduce((a, b) => a + b, 0) / marks.length,
      highest: Math.max(...marks),
      lowest: Math.min(...marks),
      belowPass: marks.filter((m) => m < PASS_MARK).length,
    }),
  );
  // Weakest subject first: that is what a teacher acts on.
  subjects.sort((a, b) => a.average - b.average);

  const ranked = [...lines].sort(
    (a, b) => b.average - a.average || a.name.localeCompare(b.name),
  );
  const needsAttention = ranked
    .filter(
      (l) => l.overall === "D" || l.overall === "F" || l.failedSubjects.length > 0,
    )
    .reverse(); // lowest first

  return {
    className,
    students: lines.length,
    average: lines.length
      ? lines.reduce((a, l) => a + l.average, 0) / lines.length
      : 0,
    gradeCounts,
    subjects,
    ranked,
    needsAttention,
  };
}

/** One report per class, in natural class order. */
export function buildReportsByClass(
  results: ReportResult[],
  compare: (a: string, b: string) => number,
): ClassReport[] {
  const groups = new Map<string, ReportResult[]>();
  for (const r of results) {
    const arr = groups.get(r.class) ?? [];
    arr.push(r);
    groups.set(r.class, arr);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => compare(a, b))
    .map(([cls, rs]) => buildClassReport(cls, rs));
}
