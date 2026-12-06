import "server-only";
import type { Browser } from "puppeteer-core";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getEnv } from "@/lib/env";
import type { GradeBand } from "@/lib/grading/grade";
import {
  academicYearFromCertificateId,
  academicYearLabel,
} from "./id";
import { renderPdf } from "./pdf";
import { verifyQrSvg } from "./qr";
import { renderCertificateHtml } from "./renderHtml";
import { objectKeyFromPdfUrl } from "./storage";

/** Columns needed to rebuild a certificate PDF from what is stored. */
export const STORED_RESULT_COLUMNS =
  "id, certificate_id, name, class, section, enrollment, exam_type, academic_year, subjects_json, overall_grade, remarks_en, remarks_hi, pdf_url";

export interface StoredResult {
  id: string;
  certificate_id: string;
  name: string;
  class: string;
  section: string | null;
  enrollment: string | null;
  exam_type: string;
  academic_year: number | null;
  subjects_json: { subject: string; grade: string; mark?: number | null }[];
  overall_grade: string;
  remarks_en: string;
  remarks_hi: string;
  pdf_url: string | null;
}

/**
 * Render the certificate PDF from stored data and upload it over the existing
 * file, so its link and QR code stay the same. Returns the public PDF URL.
 */
export async function reissueCertificatePdf(
  supabase: SupabaseClient,
  browser: Browser,
  r: StoredResult,
): Promise<string> {
  const bucket = getEnv().SUPABASE_STORAGE_BUCKET;
  const year =
    r.academic_year ??
    academicYearFromCertificateId(r.certificate_id) ??
    new Date().getFullYear();

  const html = renderCertificateHtml({
    studentName: r.name,
    className: r.class,
    section: r.section,
    enrollment: r.enrollment,
    examType: r.exam_type,
    academicYearLabel: academicYearLabel(year),
    certificateId: r.certificate_id,
    subjectGrades: (r.subjects_json ?? []).map((s) => ({
      subject: s.subject,
      grade: s.grade as GradeBand,
    })),
    overallGrade: r.overall_grade as GradeBand,
    remarkEn: r.remarks_en,
    remarkHi: r.remarks_hi,
    qrSvg: await verifyQrSvg(r.certificate_id),
  });
  const pdf = await renderPdf(browser, html);

  const objectKey = objectKeyFromPdfUrl(r.pdf_url, bucket, r.certificate_id);
  const { error: upErr } = await supabase.storage
    .from(bucket)
    .upload(objectKey, pdf, {
      contentType: "application/pdf",
      upsert: true,
      cacheControl: "60",
    });
  if (upErr) throw upErr;

  const pdfUrl = supabase.storage.from(bucket).getPublicUrl(objectKey).data
    .publicUrl;
  if (pdfUrl !== r.pdf_url) {
    const { error } = await supabase
      .from("results")
      .update({ pdf_url: pdfUrl })
      .eq("id", r.id);
    if (error) throw error;
  }
  return pdfUrl;
}
