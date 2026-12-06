import { v4 as uuidv4 } from "uuid";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Academic year start (calendar year). Apr–Jun returns the previous calendar
 * year (e.g. May 2026 → 2025), Jul–Mar returns the current one.
 */
export function getAcademicYear(now: Date = new Date()): number {
  const m = now.getMonth() + 1;
  const y = now.getFullYear();
  if (m >= 7) return y;
  if (m >= 4) return y - 1;
  return y - 1;
}

/**
 * The academic year new certificates are issued for: the ACADEMIC_YEAR
 * environment variable when set (e.g. to finish last session's results late),
 * otherwise derived from today's date.
 */
export function currentAcademicYear(): number {
  const fromEnv = process.env.ACADEMIC_YEAR?.trim();
  if (fromEnv && /^\d{4}$/.test(fromEnv)) return Number(fromEnv);
  return getAcademicYear();
}

/** Academic year encoded in a certificate ID (UTT-2025-...), if any. */
export function academicYearFromCertificateId(id: string): number | null {
  const m = id.match(/^UTT-(\d{4})-/);
  return m ? Number(m[1]) : null;
}

export function academicYearLabel(year: number): string {
  const next = (year + 1) % 100;
  return `${year}–${next.toString().padStart(2, "0")}`;
}

export function sanitizeClass(cls: string): string {
  return cls.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8) || "X";
}

export function makeCertificateId(opts: {
  cls: string;
  academicYear?: number;
}): string {
  const year = opts.academicYear ?? getAcademicYear();
  const code = uuidv4().replace(/-/g, "").slice(0, 6).toUpperCase();
  return `UTT-${year}-C${sanitizeClass(opts.cls)}-${code}`;
}

export async function makeUniqueCertificateId(
  supabase: SupabaseClient,
  opts: { cls: string; academicYear?: number },
  maxAttempts = 5,
): Promise<string> {
  for (let i = 0; i < maxAttempts; i++) {
    const id = makeCertificateId(opts);
    const { data, error } = await supabase
      .from("results")
      .select("id")
      .eq("certificate_id", id)
      .maybeSingle();
    if (error) throw error;
    if (!data) return id;
  }
  throw new Error("Could not generate a unique certificate ID after retries");
}
