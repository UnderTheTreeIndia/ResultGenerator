/** Safe for client and server. */

export function certificateShareText(p: {
  name: string;
  examType?: string | null;
  yearLabel?: string | null;
  verifyUrl: string;
}): string {
  const exam = [p.examType, p.yearLabel].filter(Boolean).join(" ");
  return (
    `Result Cum Certificate for ${p.name}` +
    (exam ? ` (${exam} Examination)` : "") +
    ` — Under The Tree.\n\nView, verify and download: ${p.verifyUrl}`
  );
}

/** Opens WhatsApp (app or web) with the message ready; the user picks the chat. */
export function whatsappShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function yearLabelShort(y: number | null | undefined): string | null {
  if (!y) return null;
  return `${y}–${String((y + 1) % 100).padStart(2, "0")}`;
}
