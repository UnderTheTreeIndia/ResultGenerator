import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminClient } from "@/lib/supabase/admin";
import { getEnv } from "@/lib/env";
import { computeTotals } from "@/lib/grading/totals";
import { pickRemark } from "@/lib/grading/remarks";
import {
  makeUniqueCertificateId,
  currentAcademicYear,
  academicYearLabel,
} from "@/lib/certificate/id";
import { verifyQrSvg } from "@/lib/certificate/qr";
import { renderCertificateHtml } from "@/lib/certificate/renderHtml";
import { launchBrowser, renderPdf } from "@/lib/certificate/pdf";
import { objectKeyFromPdfUrl } from "@/lib/certificate/storage";
import { classKey, nameKey } from "@/lib/parse/normalize";

export const runtime = "nodejs";
export const maxDuration = 60;

const RowSchema = z.object({
  name: z.string().min(1),
  class: z.string().min(1),
  section: z.string().nullable().optional(),
  exam_type: z.string().min(1),
  enrollment: z.string().trim().nullable().optional(),
  subjects: z
    .array(
      z.object({
        subject: z.string().min(1),
        mark: z.number().min(0).max(100),
      }),
    )
    .min(1),
});

const BodySchema = z.object({
  batch_id: z.string().uuid(),
  rows: z.array(RowSchema).min(1).max(15),
  /** Update certificates already issued for the same student/exam/year. */
  replace_existing: z.boolean().optional().default(false),
});

interface ExistingResult {
  id: string;
  certificate_id: string;
  name: string;
  enrollment: string | null;
  class: string;
  section: string | null;
  exam_type: string;
  pdf_url: string | null;
}

/**
 * Find the certificate already issued to this student for the same exam.
 * With an enrollment number, that decides it. Without one, match by name +
 * class (+ section when both sides have one) — this also catches certificates
 * issued earlier with an enrollment the new sheet leaves blank. Returns
 * "ambiguous" when more than one certificate could be this student.
 */
function findExisting(
  existing: ExistingResult[],
  r: { name: string; cls: string; section: string | null; enrollment: string | null; exam_type: string },
): ExistingResult | "ambiguous" | undefined {
  const sameExam = existing.filter(
    (e) => e.exam_type === r.exam_type && classKey(e.class) === classKey(r.cls),
  );
  if (r.enrollment) return sameExam.find((e) => e.enrollment === r.enrollment);

  const sec = (r.section ?? "").toLowerCase();
  const matches = sameExam.filter(
    (e) =>
      nameKey(e.name) === nameKey(r.name) &&
      (!e.section || !sec || e.section.toLowerCase() === sec),
  );
  if (matches.length > 1) return "ambiguous";
  return matches[0];
}

interface SuccessRecord {
  certificate_id: string;
  enrollment: string | null;
  name: string;
  pdf_url: string;
  replaced?: boolean;
}
interface FailureRecord {
  enrollment: string | null;
  name: string;
  reason: string;
}

export async function POST(req: Request) {
  try {
    const env = getEnv();
    const body = await req.json().catch(() => null);
    const parsed = BodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Invalid request body",
          issues: parsed.error.issues.map((i) => ({
            path: i.path.join("."),
            message: i.message,
          })),
        },
        { status: 400 },
      );
    }
    const { batch_id, rows, replace_existing } = parsed.data;

    const supabase = getAdminClient();

    let handle: Awaited<ReturnType<typeof launchBrowser>>;
    try {
      handle = await launchBrowser();
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Unknown error";
      const stack = e instanceof Error ? e.stack : undefined;
      console.error("[generate] launchBrowser failed:", msg, stack);
      return NextResponse.json(
        {
          error: `Browser launch failed: ${msg}`,
          stage: "launchBrowser",
          serverless: !!process.env.VERCEL || !!process.env.AWS_LAMBDA_FUNCTION_NAME,
        },
        { status: 500 },
      );
    }

    const academicYear = currentAcademicYear();
    const yearLabel = academicYearLabel(academicYear);

    // Certificates already issued this academic year for these exams, so
    // duplicates are caught before spending time rendering a PDF.
    const examTypes = [...new Set(rows.map((r) => r.exam_type))];
    const { data: existingData, error: existingErr } = await supabase
      .from("results")
      .select("id, certificate_id, name, enrollment, class, section, exam_type, pdf_url")
      .eq("academic_year", academicYear)
      .in("exam_type", examTypes);
    if (existingErr) throw existingErr;
    const existing = (existingData ?? []) as ExistingResult[];

    const generated: SuccessRecord[] = [];
    const failures: FailureRecord[] = [];

    try {
      for (const row of rows) {
      try {
        const totals = computeTotals(row.subjects);
        const cls = row.class.trim();
        const section = row.section?.trim() || null;
        const enrollment = row.enrollment || null;
        const found = findExisting(existing, {
          name: row.name,
          cls,
          section,
          enrollment,
          exam_type: row.exam_type,
        });
        if (found === "ambiguous") {
          failures.push({
            enrollment,
            name: row.name,
            reason: `More than one existing certificate matches '${row.name}' in class ${cls}. Add the enrollment number or section to the sheet to pick the right one.`,
          });
          continue;
        }
        const prior = found;
        if (prior && !replace_existing) {
          failures.push({
            enrollment,
            name: row.name,
            reason: `Already generated for ${yearLabel} (${prior.certificate_id}). Tick "Replace certificates already generated" to update it.`,
          });
          continue;
        }

        // Replacing keeps the certificate ID, so shared links and QR codes
        // keep working and show the corrected result.
        // Keep an enrollment issued earlier if the new sheet leaves it blank.
        const finalEnrollment = enrollment ?? prior?.enrollment ?? null;
        const certId = prior
          ? prior.certificate_id
          : await makeUniqueCertificateId(supabase, { cls, academicYear });
        const qrSvg = await verifyQrSvg(certId);
        const remark = pickRemark(totals.overall_grade, certId);

        const html = renderCertificateHtml({
          studentName: row.name,
          className: cls,
          section,
          enrollment: finalEnrollment,
          examType: row.exam_type,
          academicYearLabel: yearLabel,
          certificateId: certId,
          subjectGrades: totals.subject_grades,
          overallGrade: totals.overall_grade,
          remarkEn: remark.en,
          remarkHi: remark.hi,
          qrSvg,
        });

        const pdf = await renderPdf(handle.browser, html);

        const objectKey = prior
          ? objectKeyFromPdfUrl(prior.pdf_url, env.SUPABASE_STORAGE_BUCKET, certId)
          : `${batch_id}/${certId}.pdf`;
        const { error: upErr } = await supabase.storage
          .from(env.SUPABASE_STORAGE_BUCKET)
          .upload(objectKey, pdf, {
            contentType: "application/pdf",
            upsert: true,
            cacheControl: "60",
          });
        if (upErr) throw upErr;

        const { data: pub } = supabase.storage
          .from(env.SUPABASE_STORAGE_BUCKET)
          .getPublicUrl(objectKey);
        const pdfUrl = pub.publicUrl;

        const record = {
          name: row.name,
          enrollment: finalEnrollment,
          class: cls,
          section,
          exam_type: row.exam_type,
          academic_year: academicYear,
          subjects_json: totals.subject_grades.map((sg, i) => ({
            subject: sg.subject,
            grade: sg.grade,
            mark: row.subjects[i]?.mark ?? null,
          })),
          total_marks: totals.total_marks,
          average: totals.average,
          overall_grade: totals.overall_grade,
          remarks_en: remark.en,
          remarks_hi: remark.hi,
          pdf_url: pdfUrl,
          // A replaced certificate joins this batch so its ZIP is complete.
          batch_id,
        };

        const { error: writeErr } = prior
          ? await supabase.from("results").update(record).eq("id", prior.id)
          : await supabase
              .from("results")
              .insert({ certificate_id: certId, ...record });
        if (writeErr) {
          if (writeErr.code === "23505") {
            failures.push({
              enrollment,
              name: row.name,
              reason: `Already generated for this student, class and exam in ${yearLabel}. Skipped.`,
            });
            continue;
          }
          throw writeErr;
        }

        generated.push({
          certificate_id: certId,
          enrollment: finalEnrollment,
          name: row.name,
          pdf_url: pdfUrl,
          replaced: !!prior,
        });
      } catch (e) {
        failures.push({
          enrollment: row.enrollment || null,
          name: row.name,
          reason: e instanceof Error ? e.message : "Unknown error",
        });
      }
    }
    } finally {
      await handle.close().catch(() => undefined);
    }

    return NextResponse.json({ generated, failures });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Unknown error";
    const stack = e instanceof Error ? e.stack : undefined;
    console.error("[generate] handler failed:", msg, stack);
    return NextResponse.json(
      { error: msg, stage: "handler", stack },
      { status: 500 },
    );
  }
}
