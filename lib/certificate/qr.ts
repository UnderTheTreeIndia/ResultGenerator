import "server-only";
import QRCode from "qrcode";
import { getEnv } from "@/lib/env";

/**
 * Public site origin used in QR codes. Falls back to Vercel's production
 * domain when PUBLIC_BASE_URL was never set, so certificates generated on
 * Vercel don't end up pointing at localhost.
 */
export function publicBaseUrl(): string {
  const explicit = process.env.PUBLIC_BASE_URL?.trim();
  if (!explicit && process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }
  return getEnv().PUBLIC_BASE_URL.replace(/\/+$/, "");
}

export function verifyUrl(certificateId: string): string {
  return `${publicBaseUrl()}/verify/${encodeURIComponent(certificateId)}`;
}

/** Inline SVG QR code that links to the certificate's public verify page. */
export async function verifyQrSvg(certificateId: string): Promise<string> {
  return QRCode.toString(verifyUrl(certificateId), {
    type: "svg",
    errorCorrectionLevel: "M",
    margin: 0,
    color: { dark: "#2F6B3D", light: "#00000000" },
  });
}
