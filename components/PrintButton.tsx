"use client";

export function PrintButton({ label = "Print / Save as PDF" }: { label?: string }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="rounded border border-utt-green px-4 py-2 text-sm font-medium text-utt-green hover:bg-utt-green/10 print:hidden"
    >
      {label}
    </button>
  );
}
