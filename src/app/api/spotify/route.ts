import { NextRequest, NextResponse } from "next/server"
import { dentro } from "@/lib/accesso"
import { linkSpotify } from "@/lib/spotify"

export async function GET(req: NextRequest) {
  if (!(await dentro())) return NextResponse.json({ errore: "Accesso richiesto" }, { status: 401 })
  const p = req.nextUrl.searchParams, testo = (n: string) => (p.get(n) ?? "").slice(0, 300)
  if (!testo("titolo")) return NextResponse.json({ errore: "Titolo mancante" }, { status: 400 })
  return NextResponse.redirect(await linkSpotify({ cosa: p.get("cosa") === "shows" ? "shows" : "episodes", titolo: testo("titolo"), podcast: testo("podcast"), data: testo("data") }))
}
