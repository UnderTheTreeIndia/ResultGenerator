import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminClient } from "@/lib/supabase/admin";
import { launchBrowser } from "@/lib/certificate/pdf";
import {
  STORED_RESULT_COLUMNS,
  reissueCertificatePdf,
  type StoredResult,
} from "@/lib/certificate/reissue";

export const runtime = "nodejs";
export const maxDuration = 60;

// Kept small so one request finishes well inside maxDuration.
const BodySchema = z.object({ ids: z.array(z.string().uuid()).min(1).max(10) });

/**
 * Re-render certificate PDFs from their stored data (same ID, link and QR
 * code). Used to refresh certificates, e.g. to add the QR code to old ones.
 */
export async function POST(req: Request) {
  const parsed = BodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }
  const { ids } = parsed.data;
  const supabase = getAdminClient();

  const { data, error } = await supabase
    .from("results")
    .select(STORED_RESULT_COLUMNS)
    .in("id", ids);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const rows = (data ?? []) as StoredResult[];
  const done: string[] = [];
  const failures: { id: string; name: string; reason: string }[] = [];
  for (const id of ids) {
    if (!rows.some((r) => r.id === id)) {
      failures.push({ id, name: "", reason: "Certificate not found" });
    }
  }

  let handle: Awaited<ReturnType<typeof launchBrowser>>;
  try {
    handle = await launchBrowser();
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Unknown error";
    return NextResponse.json({ error: `Browser launch failed: ${msg}` }, { status: 500 });
  }
  try {
    for (const r of rows) {
      try {
        await reissueCertificatePdf(supabase, handle.browser, r);
        done.push(r.id);
      } catch (e) {
        failures.push({
          id: r.id,
          name: r.name,
          reason: e instanceof Error ? e.message : "Unknown error",
        });
      }
    }
  } finally {
    await handle.close().catch(() => undefined);
  }
  return NextResponse.json({ done, failures });
}
