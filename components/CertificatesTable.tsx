"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { WhatsAppShare } from "./WhatsAppShare";

export interface CertificateRow {
  id: string;
  certificate_id: string;
  name: string;
  enrollment: string | null;
  class: string;
  section: string | null;
  exam_type: string;
  academic_year: number | null;
  overall_grade: string;
  pdf_url: string | null;
  batch_id: string;
  created_at: string;
}

const REISSUE_CHUNK = 10;

type Busy =
  | { kind: "reissue"; done: number; total: number }
  | { kind: "delete" }
  | null;

function yearLabel(y: number | null): string {
  if (!y) return "—";
  return `${y}–${String((y + 1) % 100).padStart(2, "0")}`;
}

export function CertificatesTable({
  rows,
  showBatch = true,
}: {
  rows: CertificateRow[];
  showBatch?: boolean;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<Busy>(null);
  const [message, setMessage] = useState<
    { tone: "ok" | "error"; text: string; details?: string[] } | null
  >(null);

  // Drop selections for rows that are no longer shown (after delete/filter).
  const visibleSelected = useMemo(
    () => rows.filter((r) => selected.has(r.id)),
    [rows, selected],
  );
  const allSelected = rows.length > 0 && visibleSelected.length === rows.length;

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(rows.map((r) => r.id)));
  }

  async function reissue(target: CertificateRow[]) {
    if (target.length === 0) return;
    setMessage(null);
    setBusy({ kind: "reissue", done: 0, total: target.length });
    const failures: string[] = [];
    let ok = 0;
    for (let i = 0; i < target.length; i += REISSUE_CHUNK) {
      const chunk = target.slice(i, i + REISSUE_CHUNK);
      try {
        const r = await fetch("/api/admin/results/reissue", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ ids: chunk.map((c) => c.id) }),
        });
        const j = (await r.json().catch(() => ({}))) as {
          done?: string[];
          failures?: { id: string; name: string; reason: string }[];
          error?: string;
        };
        if (!r.ok) {
          for (const c of chunk) {
            failures.push(`${c.name}: ${j.error ?? `Server error (${r.status})`}`);
          }
        } else {
          ok += j.done?.length ?? 0;
          for (const f of j.failures ?? []) {
            const name = f.name || chunk.find((c) => c.id === f.id)?.name || f.id;
            failures.push(`${name}: ${f.reason}`);
          }
        }
      } catch (e) {
        for (const c of chunk) {
          failures.push(`${c.name}: ${e instanceof Error ? e.message : "Network error"}`);
        }
      }
      setBusy({
        kind: "reissue",
        done: Math.min(i + chunk.length, target.length),
        total: target.length,
      });
    }
    setBusy(null);
    setMessage({
      tone: failures.length ? "error" : "ok",
      text: `Re-issued ${ok} certificate${ok === 1 ? "" : "s"}${
        failures.length ? `; ${failures.length} failed` : ""
      }. Same certificate IDs, links and QR codes.`,
      details: failures,
    });
    router.refresh();
  }

  async function remove(target: CertificateRow[]) {
    if (target.length === 0) return;
    const names =
      target.length <= 5
        ? target.map((t) => `• ${t.name} (${t.certificate_id})`).join("\n")
        : `${target.length} certificates`;
    const confirmed = window.confirm(
      `Permanently delete?\n\n${names}\n\nTheir PDFs are removed and their verify links / QR codes will stop working. This cannot be undone.`,
    );
    if (!confirmed) return;

    setMessage(null);
    setBusy({ kind: "delete" });
    try {
      const r = await fetch("/api/admin/results/delete", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ids: target.map((t) => t.id) }),
      });
      const j = (await r.json().catch(() => ({}))) as {
        deleted?: number;
        error?: string;
      };
      if (!r.ok) {
        setMessage({ tone: "error", text: j.error ?? `Delete failed (${r.status})` });
      } else {
        const n = j.deleted ?? 0;
        setMessage({
          tone: "ok",
          text: `Deleted ${n} certificate${n === 1 ? "" : "s"}.`,
        });
        setSelected((prev) => {
          const next = new Set(prev);
          for (const t of target) next.delete(t.id);
          return next;
        });
        router.refresh();
      }
    } catch (e) {
      setMessage({
        tone: "error",
        text: e instanceof Error ? e.message : "Delete failed",
      });
    } finally {
      setBusy(null);
    }
  }

  const disabled = busy !== null;

  return (
    <div>
      <div className="flex min-h-9 flex-wrap items-center gap-3 text-sm">
        {visibleSelected.length > 0 ? (
          <>
            <span className="text-gray-700">
              <strong>{visibleSelected.length}</strong> selected
            </span>
            <button
              onClick={() => reissue(visibleSelected)}
              disabled={disabled}
              className="rounded border border-utt-green px-3 py-1.5 text-utt-green hover:bg-utt-green/10 disabled:opacity-50"
            >
              Re-issue selected
            </button>
            <button
              onClick={() => remove(visibleSelected)}
              disabled={disabled}
              className="rounded border border-red-300 px-3 py-1.5 text-red-700 hover:bg-red-50 disabled:opacity-50"
            >
              Delete selected
            </button>
            <button
              onClick={() => setSelected(new Set())}
              disabled={disabled}
              className="text-xs text-gray-500 hover:underline"
            >
              Clear selection
            </button>
          </>
        ) : (
          <span className="text-xs text-gray-500">
            Tick certificates to re-issue or delete several at once.
          </span>
        )}
        {busy?.kind === "reissue" && (
          <span className="text-gray-600">
            Re-issuing… {busy.done} of {busy.total}
          </span>
        )}
        {busy?.kind === "delete" && <span className="text-gray-600">Deleting…</span>}
      </div>

      {message && (
        <div
          className={`mt-2 rounded px-3 py-2 text-sm ${
            message.tone === "ok"
              ? "bg-green-50 text-green-900"
              : "bg-red-50 text-red-800"
          }`}
        >
          {message.text}
          {message.details && message.details.length > 0 && (
            <ul className="mt-1 list-inside list-disc text-xs">
              {message.details.slice(0, 15).map((d, i) => (
                <li key={i}>{d}</li>
              ))}
              {message.details.length > 15 && (
                <li>…and {message.details.length - 15} more</li>
              )}
            </ul>
          )}
        </div>
      )}

      <div className="mt-3 overflow-x-auto rounded border border-utt-gold/20 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-utt-beige-deep/40 text-left text-xs uppercase tracking-wider text-utt-green">
            <tr>
              <th className="px-2 py-2">
                <input
                  type="checkbox"
                  aria-label="Select all"
                  checked={allSelected}
                  onChange={toggleAll}
                  disabled={disabled || rows.length === 0}
                />
              </th>
              <th className="px-3 py-2">Name</th>
              <th className="px-3 py-2">Enrollment</th>
              <th className="px-3 py-2">Class</th>
              <th className="px-3 py-2">Exam</th>
              <th className="px-3 py-2">Overall</th>
              <th className="px-3 py-2">Certificate ID</th>
              <th className="px-3 py-2">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-utt-gold/15">
            {rows.length === 0 && (
              <tr>
                <td colSpan={8} className="px-3 py-6 text-center text-sm text-gray-500">
                  No certificates found.
                </td>
              </tr>
            )}
            {rows.map((r) => (
              <tr key={r.id} className={selected.has(r.id) ? "bg-utt-gold/5" : ""}>
                <td className="px-2 py-2 align-top">
                  <input
                    type="checkbox"
                    aria-label={`Select ${r.name}`}
                    checked={selected.has(r.id)}
                    onChange={() => toggle(r.id)}
                    disabled={disabled}
                  />
                </td>
                <td className="px-3 py-2 align-top">{r.name}</td>
                <td className="px-3 py-2 align-top font-mono text-xs">
                  {r.enrollment ?? <span className="text-gray-400">—</span>}
                </td>
                <td className="px-3 py-2 align-top">
                  {r.class}
                  {r.section ? (
                    <span className="text-gray-500"> · {r.section}</span>
                  ) : null}
                </td>
                <td className="px-3 py-2 align-top">
                  {r.exam_type}
                  <div className="text-xs text-gray-500">{yearLabel(r.academic_year)}</div>
                </td>
                <td className="px-3 py-2 align-top">
                  <span className="rounded bg-utt-green/10 px-2 py-0.5 text-sm font-semibold text-utt-green">
                    {r.overall_grade}
                  </span>
                </td>
                <td className="px-3 py-2 align-top font-mono text-xs">
                  {r.certificate_id}
                  {showBatch && (
                    <div>
                      <Link
                        href={`/admin/batches/${r.batch_id}`}
                        className="font-sans text-[11px] text-gray-500 hover:underline"
                      >
                        batch &rarr;
                      </Link>
                    </div>
                  )}
                </td>
                <td className="px-3 py-2 align-top">
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
                    {r.pdf_url && (
                      <a
                        href={r.pdf_url}
                        target="_blank"
                        rel="noopener"
                        className="text-utt-green underline"
                      >
                        PDF
                      </a>
                    )}
                    <Link
                      href={`/verify/${r.certificate_id}`}
                      target="_blank"
                      className="text-utt-green underline"
                    >
                      Verify
                    </Link>
                    <WhatsAppShare
                      certificateId={r.certificate_id}
                      name={r.name}
                      examType={r.exam_type}
                      yearLabel={r.academic_year ? yearLabel(r.academic_year) : null}
                    />
                    <Link
                      href={`/admin/results/${r.id}/edit`}
                      className="text-utt-gold underline"
                    >
                      Edit
                    </Link>
                    <button
                      onClick={() => reissue([r])}
                      disabled={disabled}
                      className="text-utt-green underline disabled:opacity-50"
                      title="Rebuild the PDF from the saved data (same ID, link and QR code)"
                    >
                      Re-issue
                    </button>
                    <button
                      onClick={() => remove([r])}
                      disabled={disabled}
                      className="text-red-700 underline disabled:opacity-50"
                    >
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
