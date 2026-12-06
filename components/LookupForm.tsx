export function LookupForm({ defaultValue = "" }: { defaultValue?: string }) {
  return (
    <form method="get" action="/lookup" className="flex flex-col gap-2 sm:flex-row">
      <label htmlFor="lookup-id" className="sr-only">
        Certificate ID
      </label>
      <input
        id="lookup-id"
        name="id"
        defaultValue={defaultValue}
        required
        autoComplete="off"
        spellCheck={false}
        placeholder="e.g. UTT-2026-C5-A7X92K"
        className="flex-1 rounded border border-utt-gold/50 bg-white px-3 py-2 font-mono text-sm uppercase outline-none placeholder:normal-case placeholder:font-sans focus:border-utt-green"
      />
      <button
        type="submit"
        className="rounded bg-utt-green px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-utt-green-deep"
      >
        View certificate
      </button>
    </form>
  );
}
