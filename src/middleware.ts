import { NextRequest, NextResponse } from "next/server"
import { isTrustedWriteRequest } from "@/lib/csrf"

// P2 — toute écriture d'API doit venir de notre propre origine (ou d'un
// client sans Origin : webhooks, scripts serveur). Les lectures passent.
export function middleware(req: NextRequest) {
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host")
  const trusted = isTrustedWriteRequest({
    method: req.method,
    origin: req.headers.get("origin"),
    secFetchSite: req.headers.get("sec-fetch-site"),
    host,
  })
  if (!trusted) {
    return NextResponse.json({ error: "Origine non autorisée." }, { status: 403 })
  }
  return NextResponse.next()
}

export const config = {
  matcher: "/api/:path*",
}
