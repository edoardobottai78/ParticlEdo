import { NextRequest, NextResponse } from "next/server"
import { dentro } from "@/lib/accesso"
import { haClaude } from "@/lib/ai"
import { riassumi } from "@/lib/suggerimenti"

export const maxDuration = 120

export async function POST(req: NextRequest) {
  const no = (errore: string, status: number) => NextResponse.json({ errore }, { status })
  if (!(await dentro())) return no("Accesso richiesto", 401)
  if (!haClaude()) return no("Manca ANTHROPIC_API_KEY", 503)
  const d = await req.json().catch(() => null) as { tipo?: unknown; id?: unknown } | null
  const id = Number(d?.id)
  if ((d?.tipo !== "episodi" && d?.tipo !== "suggeriti") || !Number.isInteger(id)) return no("Episodio mancante", 400)
  try { return NextResponse.json(await riassumi(d.tipo, id)) }
  catch (e) { console.error("[riassumi]", e); return no(String((e as Error).message).slice(0, 200), 502) }
}
