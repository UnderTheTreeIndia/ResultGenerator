import Link from "next/link";
import { getAdminClient } from "@/lib/supabase/admin";
import {
  CertificatesTable,
  type CertificateRow,
} from "@/components/CertificatesTable";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 50;

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function one(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
}

function yearLabel(y: number): string {
  return `${y}–${String((y + 1) % 100).padStart(2, "0")}`;
}

/** Distinct values for the filter dropdowns. */
async function loadFilterOptions() {
  const supabase = getAdminClient();
  const { data } = await supabase
    .from("results")
    .select("class, exam_type, academic_year")
    .limit(10000);
  const classes = new Set<string>();
  const exams = new Set<string>();
  const years = new Set<number>();
  for (const r of data ?? []) {
    if (r.class) classes.add(r.class as string);
    if (r.exam_type) exams.add(r.exam_type as string);
    if (r.academic_year) years.add(r.academic_year as number);
  }
  const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
  return {
    classes: [...classes].sort(collator.compare),
    exams: [...exams].sort(),
    years: [...years].sort((a, b) => b - a),
  };
}

export default async function CertificatesPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const sp = await searchParams;
  const q = one(sp.q);
  const cls = one(sp.class);
  const exam = one(sp.exam);
  const year = one(sp.year);
  const page = Math.max(1, Number(one(sp.page)) || 1);

  const supabase = getAdminClient();
  let query = supabase
    .from("results")
    .select(
      "id, certificate_id, name, enrollment, class, section, exam_type, academic_year, overall_grade, pdf_url, batch_id, created_at",
      { count: "exact" },
    );

  if (q) {
    // Quoted values keep commas/dots in names from breaking the filter.
    const safe = q.replace(/["\\]/g, "");
    const like = `"*${safe}*"`;
    query = query.or(
      `name.ilike.${like},certificate_id.ilike.${like},enrollment.ilike.${like}`,
    );
  }
  if (cls) query = query.eq("class", cls);
  if (exam) query = query.eq("exam_type", exam);
  if (/^\d{4}$/.test(year)) query = query.eq("academic_year", Number(year));

  const from = (page - 1) * PAGE_SIZE;
  const [{ data, error, count }, options] = await Promise.all([
    query
      .order("created_at", { ascending: false })
      .order("name", { ascending: true })
      .range(from, from + PAGE_SIZE - 1),
    loadFilterOptions(),
  ]);

  const rows = (data ?? []) as CertificateRow[];
  const total = count ?? rows.length;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const filtered = Boolean(q || cls || exam || year);

  function pageHref(p: number): string {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (cls) params.set("class", cls);
    if (exam) params.set("exam", exam);
    if (year) params.set("year", year);
    if (p > 1) params.set("page", String(p));
    const s = params.toString();
    return `/admin/results${s ? `?${s}` : ""}`;
  }

  const inputCls =
    "rounded border border-utt-gold/40 bg-white px-3 py-2 text-sm outline-none focus:border-utt-green";

  return (
    <main className="mx-auto max-w-6xl px-6 py-10">
      <Link href="/admin" className="text-xs text-utt-green hover:underline">
        &larr; Dashboard
      </Link>
      <h1 className="mt-1 font-serif text-2xl font-semibold text-utt-green">
        Certificates
      </h1>
      <p className="text-sm text-gray-600">
        Search every certificate issued. Re-issue rebuilds the PDF from the saved
        data (same ID, link and QR code); delete removes it for good.
      </p>

      <form method="get" action="/admin/results" className="mt-5 flex flex-wrap gap-2">
        <input
          type="search"
          name="q"
          defaultValue={q}
          placeholder="Name, certificate ID or enrollment"
          className={`${inputCls} min-w-64 flex-1`}
        />
        <select name="class" defaultValue={cls} className={inputCls}>
          <option value="">All classes</option>
          {options.classes.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select name="exam" defaultValue={exam} className={inputCls}>
          <option value="">All exams</option>
          {options.exams.map((e) => (
            <option key={e} value={e}>
              {e}
            </option>
          ))}
        </select>
        <select name="year" defaultValue={year} className={inputCls}>
          <option value="">All years</option>
          {options.years.map((y) => (
            <option key={y} value={y}>
              {yearLabel(y)}
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="rounded bg-utt-green px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-utt-green-deep"
        >
          Search
        </button>
        {filtered && (
          <Link
            href="/admin/results"
            className="self-center px-2 text-sm text-gray-600 hover:underline"
          >
            Clear
          </Link>
        )}
      </form>

      {error ? (
        <div className="mt-6 rounded border border-red-300 bg-red-50 p-4 text-sm text-red-800">
          {error.message}
        </div>
      ) : (
        <>
          <p className="mt-5 text-sm text-gray-700">
            {total} certificate{total === 1 ? "" : "s"}
            {filtered ? " match" : ""}
            {total === 1 && filtered ? "es" : ""}
            {pages > 1 ? ` · page ${page} of ${pages}` : ""}
          </p>
          <div className="mt-2">
            <CertificatesTable rows={rows} />
          </div>
          {pages > 1 && (
            <nav className="mt-4 flex items-center justify-between text-sm">
              {page > 1 ? (
                <Link href={pageHref(page - 1)} className="text-utt-green hover:underline">
                  &larr; Previous
                </Link>
              ) : (
                <span />
              )}
              {page < pages ? (
                <Link href={pageHref(page + 1)} className="text-utt-green hover:underline">
                  Next &rarr;
                </Link>
              ) : (
                <span />
              )}
            </nav>
          )}
        </>
      )}
    </main>
  );
}
