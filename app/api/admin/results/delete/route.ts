import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminClient } from "@/lib/supabase/admin";
import { getEnv } from "@/lib/env";
import { objectKeyFromPdfUrl } from "@/lib/certificate/storage";

export const runtime = "nodejs";

const BodySchema = z.object({ ids: z.array(z.string().uuid()).min(1).max(200) });

/**
 * Permanently delete certificates: the results rows and their PDF files.
 * Their verify links and QR codes stop working.
 */
export async function POST(req: Request) {
  const parsed = BodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }
  const { ids } = parsed.data;
  const bucket = getEnv().SUPABASE_STORAGE_BUCKET;
  const supabase = getAdminClient();

  const { data, error } = await supabase
    .from("results")
    .select("id, certificate_id, pdf_url")
    .in("id", ids);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const rows = data ?? [];
  if (rows.length === 0) {
    return NextResponse.json({ error: "Certificates not found" }, { status: 404 });
  }

  // Rows first: if this fails nothing is lost. A leftover PDF file is
  // harmless, a certificate whose PDF is gone is not.
  const { error: delErr, count } = await supabase
    .from("results")
    .delete({ count: "exact" })
    .in(
      "id",
      rows.map((r) => r.id as string),
    );
  if (delErr) return NextResponse.json({ error: delErr.message }, { status: 500 });

  const paths = [
    ...new Set(
      rows.map((r) =>
        objectKeyFromPdfUrl(
          r.pdf_url as string | null,
          bucket,
          r.certificate_id as string,
        ),
      ),
    ),
  ];
  const { error: rmErr } = await supabase.storage.from(bucket).remove(paths);
  if (rmErr) console.error("[delete] storage cleanup failed:", rmErr.message);

  return NextResponse.json({ deleted: count ?? rows.length });
}
