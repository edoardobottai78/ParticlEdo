import { NextRequest, NextResponse } from "next/server"
import { COOKIE, valido } from "@/lib/accesso"

// Le API controllano l'accesso da sole: qui si protegge la navigazione
export function proxy(req: NextRequest) {
  if (valido(req.cookies.get(COOKIE)?.value)) return NextResponse.next()
  return NextResponse.redirect(new URL("/login", req.url))
}
export const config = { matcher: ["/((?!_next/|api/|login|icon.svg|manifest.webmanifest).*)"] }
