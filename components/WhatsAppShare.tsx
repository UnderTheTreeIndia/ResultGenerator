"use client";
import {
  certificateShareText,
  whatsappShareUrl,
} from "@/lib/share/whatsapp";

/**
 * Builds the verify link from the current site address at click time, so it
 * always matches the domain the admin is using.
 */
export function WhatsAppShare({
  certificateId,
  name,
  examType,
  yearLabel,
  className = "text-utt-green underline",
  label = "WhatsApp",
}: {
  certificateId: string;
  name: string;
  examType?: string | null;
  yearLabel?: string | null;
  className?: string;
  label?: string;
}) {
  return (
    <button
      type="button"
      className={className}
      title="Share the verify link on WhatsApp"
      onClick={() => {
        const verifyUrl = `${window.location.origin}/verify/${encodeURIComponent(certificateId)}`;
        const text = certificateShareText({ name, examType, yearLabel, verifyUrl });
        window.open(whatsappShareUrl(text), "_blank", "noopener");
      }}
    >
      {label}
    </button>
  );
}
