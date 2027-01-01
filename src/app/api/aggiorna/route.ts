import { NextRequest, NextResponse } from "next/server"
import { daCron, dentro } from "@/lib/accesso"
import { aggiorna } from "@/lib/raccolta"

export const maxDuration = 300
let inCorso: ReturnType<typeof aggiorna> | null = null

async function esegui() {
  try {
    // Due richieste insieme condividono lo stesso aggiornamento
    inCorso ??= aggiorna().finally(() => { inCorso = null })
    const inizio = Date.now(), esito = await inCorso
    console.log(`[aggiorna] ${Math.round((Date.now() - inizio) / 1000)} s`, JSON.stringify(esito))
    return NextResponse.json(esito)
  } catch (e) {
    console.error("[aggiorna]", e)
    return NextResponse.json({ errore: "Aggiornamento non riuscito" }, { status: 500 })
  }
}
// GET è riservato al cron di Vercel; il pulsante usa POST
export async function GET(req: NextRequest) {
  return daCron(req.headers.get("authorization")) ? esegui() : NextResponse.json({ errore: "Accesso richiesto" }, { status: 401 })
}
export async function POST() {
  return (await dentro()) ? esegui() : NextResponse.json({ errore: "Accesso richiesto" }, { status: 401 })
}
