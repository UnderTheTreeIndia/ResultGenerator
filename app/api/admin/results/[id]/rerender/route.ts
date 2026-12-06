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

const SubjectSchema = z.object({
  subject: z.string(),
  grade: z.string(),
  mark: z.number().nullable(),
});

const BodySchema = z.object({
  name: z.string().min(1),
  cls: z.string().min(1),
  // Blank clears the value (e.g. a re-admitted student still awaiting one).
  enrollment: z.string().trim().max(40).nullable().optional(),
  section: z.string().trim().max(20).nullable().optional(),
  subjects_json: z.array(SubjectSchema),
  remarks_en: z.string().min(1),
  remarks_hi: z.string().min(1),
  overall_grade: z.string().min(1),
});

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const body = await req.json().catch(() => null);
    const parsed = BodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid body" }, { status: 400 });
    }
    const { name, cls, subjects_json, remarks_en, remarks_hi, overall_grade } =
      parsed.data;

    const supabase = getAdminClient();

    const { data: result, error } = await supabase
      .from("results")
      .select(STORED_RESULT_COLUMNS)
      .eq("id", id)
      .single();

    if (error || !result) {
      return NextResponse.json({ error: "Result not found" }, { status: 404 });
    }

    // Fields not sent keep their stored value; blank strings clear them.
    const enrollment =
      parsed.data.enrollment === undefined
        ? ((result.enrollment as string | null) ?? null)
        : parsed.data.enrollment || null;
    const section =
      parsed.data.section === undefined
        ? ((result.section as string | null) ?? null)
        : parsed.data.section || null;

    // Save first: the unique indexes reject a change that would duplicate
    // another certificate, and we must not overwrite the PDF in that case.
    const { error: updErr } = await supabase
      .from("results")
      .update({
        name,
        class: cls,
        enrollment,
        section,
        subjects_json,
        remarks_en,
        remarks_hi,
        overall_grade,
      })
      .eq("id", id);
    if (updErr) {
      if (updErr.code === "23505") {
        return NextResponse.json(
          {
            error:
              "Another certificate already exists for this student, class and exam in the same academic year. Check the enrollment number, name and section.",
          },
          { status: 409 },
        );
      }
      throw updErr;
    }

    const updated: StoredResult = {
      ...(result as StoredResult),
      name,
      class: cls,
      enrollment,
      section,
      subjects_json,
      remarks_en,
      remarks_hi,
      overall_grade,
    };
    const handle = await launchBrowser();
    try {
      await reissueCertificatePdf(supabase, handle.browser, updated);
    } finally {
      await handle.close().catch(() => undefined);
    }

    return NextResponse.json({ ok: true });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Unknown error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
