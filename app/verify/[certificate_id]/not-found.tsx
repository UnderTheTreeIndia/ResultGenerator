import Link from "next/link";
import { LookupForm } from "@/components/LookupForm";

export default function CertificateNotFound() {
  return (
    <main className="mx-auto max-w-xl px-6 py-16">
      <h1 className="font-serif text-2xl font-semibold text-utt-green">
        Certificate not found
      </h1>
      <p className="mt-2 text-sm text-gray-600">
        No certificate matches that ID. Check it against the ID printed at the
        bottom-left of the certificate (letters and digits, e.g.{" "}
        <code className="rounded bg-gray-100 px-1 py-0.5 text-xs">UTT-2026-C5-A7X92K</code>
        ) and try again, or scan the QR code on the certificate.
      </p>
      <div className="mt-6">
        <LookupForm />
      </div>
      <p className="mt-6 text-xs text-gray-500">
        Still not found? Please contact the school office.{" "}
        <Link href="/" className="text-utt-green hover:underline">
          Home
        </Link>
      </p>
    </main>
  );
}
