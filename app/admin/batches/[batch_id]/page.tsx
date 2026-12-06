import Link from "next/link";
import { getAdminClient } from "@/lib/supabase/admin";
import {
  CertificatesTable,
  type CertificateRow,
} from "@/components/CertificatesTable";

export const dynamic = "force-dynamic";

export default async function BatchDetail({
  params,
}: {
  params: Promise<{ batch_id: string }>;
}) {
  const { batch_id } = await params;
  const supabase = getAdminClient();
  const { data, error } = await supabase
    .from("results")
    .select(
      "id, certificate_id, name, enrollment, class, section, exam_type, academic_year, overall_grade, pdf_url, batch_id, created_at",
    )
    .eq("batch_id", batch_id)
    .order("name", { ascending: true });

  if (error) {
    return (
      <main className="mx-auto max-w-5xl px-6 py-10">
        <div className="rounded border border-red-300 bg-red-50 p-4 text-sm text-red-800">
          {error.message}
        </div>
      </main>
    );
  }
  if (!data || data.length === 0) {
    return (
      <main className="mx-auto max-w-5xl px-6 py-10">
        <Link href="/admin" className="text-xs text-utt-green hover:underline">
          &larr; Dashboard
        </Link>
        <p className="mt-4 text-sm text-gray-600">
          This batch has no certificates. They may have been deleted or moved
          to a newer batch when they were replaced.
        </p>
      </main>
    );
  }

  const rows = data as CertificateRow[];
  const created = new Date(rows[0].created_at).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  });

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <div className="flex items-end justify-between">
        <div>
          <Link
            href="/admin"
            className="text-xs text-utt-green hover:underline"
          >
            &larr; Dashboard
          </Link>
          <h1 className="mt-1 font-serif text-2xl font-semibold text-utt-green">
            Batch
          </h1>
          <div className="font-mono text-xs text-gray-500">{batch_id}</div>
          <p className="mt-1 text-sm text-gray-700">
            {rows.length} certificate{rows.length === 1 ? "" : "s"} &middot;{" "}
            {created}
          </p>
        </div>
        <a
          href={`/api/admin/batches/${batch_id}/zip`}
          className="rounded bg-utt-green px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-utt-green-deep"
        >
          Download all as ZIP
        </a>
      </div>

      <div className="mt-6">
        <CertificatesTable rows={rows} showBatch={false} />
      </div>
    </main>
  );
}
