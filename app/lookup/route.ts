import { NextResponse } from "next/server";

/**
 * Public lookup form target: /lookup?id=utt-2026-c5-abc123 → /verify/UTT-2026-C5-ABC123.
 * Accepts a pasted verify link too. Only exact certificate IDs are looked up;
 * there is deliberately no search by name, so nobody can browse other
 * students' results.
 */
export function GET(req: Request) {
  const url = new URL(req.url);
  let raw = (url.searchParams.get("id") ?? "").trim();
  const fromLink = raw.match(/\/verify\/([^/?#\s]+)/i);
  if (fromLink) raw = decodeURIComponent(fromLink[1]);
  const id = raw.toUpperCase().replace(/\s+/g, "");

  const dest = new URL(req.url);
  dest.search = "";
  if (!id) {
    dest.pathname = "/";
    dest.searchParams.set("lookup", "empty");
  } else {
    dest.pathname = `/verify/${encodeURIComponent(id)}`;
  }
  return NextResponse.redirect(dest, 303);
}
