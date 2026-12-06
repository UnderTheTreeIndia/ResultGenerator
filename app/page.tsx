import Link from "next/link";
import { LookupForm } from "@/components/LookupForm";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const emptyLookup = (await searchParams).lookup === "empty";
  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <div className="flex items-center gap-4">
        <img
          src="/logo.png"
          alt="Under The Tree"
          className="h-16 w-16 object-contain"
          style={{ mixBlendMode: "multiply" }}
        />
        <div>
          <h1 className="text-3xl font-serif font-bold text-utt-green tracking-wide">
            Under The Tree
          </h1>
          <p className="text-sm italic text-gray-600">
            Result Cum Certificate System
          </p>
        </div>
      </div>

      <section className="mt-12 rounded-md border border-utt-gold/50 bg-white p-6 shadow-sm">
        <h2 className="font-serif text-lg font-semibold text-utt-green">
          View or verify a certificate
        </h2>
        <p className="mt-2 text-sm text-gray-600">
          Parents and students: enter the <strong>Certificate ID</strong>{" "}
          printed at the bottom-left of the certificate, or simply scan its QR
          code. You can view the result and download the PDF.
        </p>
        <div className="mt-4">
          <LookupForm />
        </div>
        {emptyLookup && (
          <p className="mt-2 text-sm text-red-700">Please enter a certificate ID.</p>
        )}
      </section>

      <p className="mt-8 text-center text-xs text-gray-500">
        School staff:{" "}
        <Link href="/admin" className="text-utt-green hover:underline">
          admin login &rarr;
        </Link>
      </p>

      <footer className="mt-16 text-center text-xs text-gray-500">
        &copy; Under The Tree
      </footer>
    </main>
  );
}
