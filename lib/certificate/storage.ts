/**
 * Storage object key for a stored public PDF URL, so a re-render overwrites
 * the same file (and the same link keeps working).
 */
export function objectKeyFromPdfUrl(
  pdfUrl: string | null,
  bucket: string,
  certificateId: string,
): string {
  const fallback = `rerendered/${certificateId}.pdf`;
  if (!pdfUrl) return fallback;
  try {
    const prefix = `/storage/v1/object/public/${bucket}/`;
    const path = new URL(pdfUrl).pathname;
    return path.startsWith(prefix)
      ? decodeURIComponent(path.slice(prefix.length))
      : fallback;
  } catch {
    return fallback;
  }
}
