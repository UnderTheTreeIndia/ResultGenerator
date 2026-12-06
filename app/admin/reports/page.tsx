import Link from "next/link";
import { getAdminClient } from "@/lib/supabase/admin";
import { GRADE_BANDS, GRADE_LABEL } from "@/lib/grading/grade";
import {
  academicYearShort,
  classCollator,
  loadFilterOptions,
} from "@/lib/results/filters";
import {
  PASS_MARK,
  buildReportsByClass,
  type ClassReport,
  type ReportResult,
} from "@/lib/results/report";
import { BarList } from "@/components/BarList";
import { PrintButton } from "@/components/PrintButton";

export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function one(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
}

function pct(n: number): string {
  return `${n.toFixed(1)}%`;
}

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const sp = await searchParams;
  const options = await loadFilterOptions();

  const year = /^\d{4}$/.test(one(sp.year))
    ? Number(one(sp.year))
    : (options.latest?.year ?? null);
  const exam = one(sp.exam) || options.latest?.exam || "";
  const cls = one(sp.class);

  let reports: ClassReport[] = [];
  let loadError: string | null = null;
  if (year && exam) {
    const supabase = getAdminClient();
    let query = supabase
      .from("results")
      .select(
        "id, certificate_id, name, class, section, enrollment, overall_grade, average, subjects_json",
      )
      .eq("academic_year", year)
      .eq("exam_type", exam)
      .limit(10000);
    if (cls) query = query.eq("class", cls);
    const { data, error } = await query;
    if (error) loadError = error.message;
    reports = buildReportsByClass(
      (data ?? []) as ReportResult[],
      classCollator.compare,
    );
  }

  const inputCls =
    "rounded border border-utt-gold/40 bg-white px-3 py-2 text-sm outline-none focus:border-utt-green";
  const title = `${exam || "—"} · ${year ? academicYearShort(year) : "—"}`;

  function classHref(c: string): string {
    const p = new URLSearchParams();
    if (year) p.set("year", String(year));
    if (exam) p.set("exam", exam);
    p.set("class", c);
    return `/admin/reports?${p.toString()}`;
  }

  return (
    <main className="mx-auto max-w-6xl px-6 py-10 print:max-w-none print:px-0 print:py-0">
      <Link href="/admin" className="text-xs text-utt-green hover:underline print:hidden">
        &larr; Dashboard
      </Link>
      <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-semibold text-utt-green">
            {cls ? `Class ${cls} Report` : "Class Reports"}
          </h1>
          <p className="text-sm text-gray-600">{title}</p>
        </div>
        {reports.length > 0 && <PrintButton />}
      </div>

      <form
        method="get"
        action="/admin/reports"
        className="mt-5 flex flex-wrap gap-2 print:hidden"
      >
        <select name="year" defaultValue={year ?? ""} className={inputCls}>
          {options.years.map((y) => (
            <option key={y} value={y}>
              {academicYearShort(y)}
            </option>
          ))}
        </select>
        <select name="exam" defaultValue={exam} className={inputCls}>
          {options.exams.map((e) => (
            <option key={e} value={e}>
              {e}
            </option>
          ))}
        </select>
        <select name="class" defaultValue={cls} className={inputCls}>
          <option value="">All classes (overview)</option>
          {options.classes.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="rounded bg-utt-green px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-utt-green-deep"
        >
          Show report
        </button>
      </form>

      {loadError && (
        <div className="mt-6 rounded border border-red-300 bg-red-50 p-4 text-sm text-red-800">
          {loadError}
        </div>
      )}

      {!loadError && reports.length === 0 && (
        <p className="mt-8 text-sm text-gray-500">
          No certificates for this selection yet.
        </p>
      )}

      {!cls && reports.length > 0 && (
        <Overview reports={reports} classHref={classHref} />
      )}

      {cls && reports[0] && <ClassDetail report={reports[0]} />}
    </main>
  );
}

function Overview({
  reports,
  classHref,
}: {
  reports: ClassReport[];
  classHref: (c: string) => string;
}) {
  const totals = reports.reduce(
    (acc, r) => {
      acc.students += r.students;
      acc.attention += r.needsAttention.length;
      return acc;
    },
    { students: 0, attention: 0 },
  );
  return (
    <section className="mt-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Classes" value={String(reports.length)} />
        <Stat label="Students" value={String(totals.students)} />
        <Stat label="Need attention" value={String(totals.attention)} />
      </div>
      <div className="mt-5 overflow-x-auto rounded border border-utt-gold/20 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-utt-beige-deep/40 text-left text-xs uppercase tracking-wider text-utt-green">
            <tr>
              <th className="px-3 py-2">Class</th>
              <th className="px-3 py-2 text-right">Students</th>
              <th className="px-3 py-2 text-right">Average</th>
              {GRADE_BANDS.map((g) => (
                <th key={g} className="px-2 py-2 text-right" title={GRADE_LABEL[g]}>
                  {g}
                </th>
              ))}
              <th className="px-3 py-2 text-right">Need attention</th>
              <th className="px-3 py-2 print:hidden"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-utt-gold/15">
            {reports.map((r) => (
              <tr key={r.className}>
                <td className="px-3 py-2 font-medium">{r.className}</td>
                <td className="px-3 py-2 text-right tabular-nums">{r.students}</td>
                <td className="px-3 py-2 text-right tabular-nums">{pct(r.average)}</td>
                {GRADE_BANDS.map((g) => (
                  <td
                    key={g}
                    className={`px-2 py-2 text-right tabular-nums ${
                      r.gradeCounts[g] ? "" : "text-gray-300"
                    }`}
                  >
                    {r.gradeCounts[g]}
                  </td>
                ))}
                <td className="px-3 py-2 text-right tabular-nums">
                  {r.needsAttention.length || <span className="text-gray-300">0</span>}
                </td>
                <td className="px-3 py-2 text-right print:hidden">
                  <Link href={classHref(r.className)} className="text-utt-green hover:underline">
                    Report &rarr;
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function ClassDetail({ report: r }: { report: ClassReport }) {
  const passed = r.ranked.filter((l) => l.average >= PASS_MARK).length;
  return (
    <section className="mt-6 space-y-6">
      <div className="grid gap-4 sm:grid-cols-4">
        <Stat label="Students" value={String(r.students)} />
        <Stat label="Class average" value={pct(r.average)} />
        <Stat
          label={`Passed overall (${PASS_MARK}%+)`}
          value={`${passed} of ${r.students}`}
        />
        <Stat label="Need attention" value={String(r.needsAttention.length)} />
      </div>

      <div className="grid gap-6 md:grid-cols-2 print:grid-cols-2">
        <Card title="Overall grades" subtitle="Number of students per grade">
          <BarList
            ariaLabel="Students per overall grade"
            labelWidth="9.5rem"
            items={GRADE_BANDS.map((g) => ({
              label: `${g} · ${GRADE_LABEL[g]}`,
              value: r.gradeCounts[g],
              tooltip: `${g} (${GRADE_LABEL[g]}): ${r.gradeCounts[g]} student${
                r.gradeCounts[g] === 1 ? "" : "s"
              }`,
            }))}
          />
        </Card>

        <Card title="Subject averages" subtitle="Average mark out of 100, weakest first">
          <BarList
            ariaLabel="Average mark per subject"
            max={100}
            items={r.subjects.map((s) => ({
              label: s.subject,
              value: s.average,
              display: s.average.toFixed(1),
              tooltip: `${s.subject}: average ${s.average.toFixed(1)}, highest ${s.highest}, lowest ${s.lowest}, ${s.belowPass} below ${PASS_MARK}`,
            }))}
          />
        </Card>
      </div>

      <Card title="Subjects" subtitle={`Pass mark ${PASS_MARK}`}>
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase tracking-wider text-utt-green">
            <tr>
              <th className="py-1.5">Subject</th>
              <th className="py-1.5 text-right">Average</th>
              <th className="py-1.5 text-right">Highest</th>
              <th className="py-1.5 text-right">Lowest</th>
              <th className="py-1.5 text-right">Below {PASS_MARK}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-utt-gold/15">
            {r.subjects.map((s) => (
              <tr key={s.subject}>
                <td className="py-1.5">{s.subject}</td>
                <td className="py-1.5 text-right tabular-nums">{s.average.toFixed(1)}</td>
                <td className="py-1.5 text-right tabular-nums">{s.highest}</td>
                <td className="py-1.5 text-right tabular-nums">{s.lowest}</td>
                <td className="py-1.5 text-right tabular-nums">
                  {s.belowPass > 0 ? (
                    <span className="font-semibold text-red-800">⚠ {s.belowPass}</span>
                  ) : (
                    <span className="text-gray-400">0</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Card
        title={`Need attention (${r.needsAttention.length})`}
        subtitle={`Overall grade D or F, or below ${PASS_MARK} in a subject — lowest first`}
      >
        {r.needsAttention.length === 0 ? (
          <p className="text-sm text-gray-600">✓ No students need attention.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wider text-utt-green">
              <tr>
                <th className="py-1.5">Student</th>
                <th className="py-1.5 text-right">Average</th>
                <th className="py-1.5 text-right">Overall</th>
                <th className="py-1.5 pl-4">Below {PASS_MARK} in</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-utt-gold/15">
              {r.needsAttention.map((l) => (
                <tr key={l.id}>
                  <td className="py-1.5">
                    {l.name}
                    {l.section ? <span className="text-gray-500"> · {l.section}</span> : null}
                  </td>
                  <td className="py-1.5 text-right tabular-nums">{pct(l.average)}</td>
                  <td className="py-1.5 text-right font-semibold">{l.overall}</td>
                  <td className="py-1.5 pl-4 text-gray-700">
                    {l.failedSubjects.length ? l.failedSubjects.join(", ") : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Card title="All students" subtitle="Ranked by average">
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase tracking-wider text-utt-green">
            <tr>
              <th className="py-1.5 pr-2 text-right">#</th>
              <th className="py-1.5">Student</th>
              <th className="py-1.5">Enrollment</th>
              <th className="py-1.5 text-right">Average</th>
              <th className="py-1.5 text-right">Overall</th>
              <th className="py-1.5 pl-4 print:hidden">Certificate</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-utt-gold/15">
            {r.ranked.map((l, i) => (
              <tr key={l.id} className="break-inside-avoid">
                <td className="py-1.5 pr-2 text-right tabular-nums text-gray-500">{i + 1}</td>
                <td className="py-1.5">
                  {l.name}
                  {l.section ? <span className="text-gray-500"> · {l.section}</span> : null}
                </td>
                <td className="py-1.5 font-mono text-xs">{l.enrollment ?? "—"}</td>
                <td className="py-1.5 text-right tabular-nums">{pct(l.average)}</td>
                <td className="py-1.5 text-right font-semibold">{l.overall}</td>
                <td className="py-1.5 pl-4 print:hidden">
                  <Link
                    href={`/admin/results?q=${encodeURIComponent(l.certificate_id)}`}
                    className="font-mono text-xs text-utt-green hover:underline"
                  >
                    {l.certificate_id}
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <p className="hidden text-xs text-gray-500 print:block">
        Internal report — contains marks. Under The Tree.
      </p>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-utt-gold/20 bg-white p-4 break-inside-avoid">
      <div className="text-2xl font-semibold tabular-nums text-utt-green">{value}</div>
      <div className="text-xs uppercase tracking-wide text-gray-500">{label}</div>
    </div>
  );
}

function Card({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded border border-utt-gold/20 bg-white p-5 print:border-0 print:p-0">
      <h2 className="font-serif text-base font-semibold text-utt-green">{title}</h2>
      {subtitle && <p className="text-xs text-gray-500">{subtitle}</p>}
      <div className="mt-3">{children}</div>
    </div>
  );
}
