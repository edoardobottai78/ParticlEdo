import { NextRequest, NextResponse } from "next/server"
import { dentro } from "@/lib/accesso"
import { haClaude, rispondi } from "@/lib/ai"
import { q } from "@/lib/db"
import { articoliConTesto } from "@/lib/raccolta"

export const maxDuration = 120

export async function POST(req: NextRequest) {
  const no = (errore: string, status: number) => NextResponse.json({ errore }, { status })
  if (!(await dentro())) return no("Accesso richiesto", 401)
  if (!haClaude()) return no("Manca ANTHROPIC_API_KEY", 503)
  const dati = await req.json().catch(() => null) as { notizia?: unknown; domanda?: unknown } | null
  const notizia = Number(dati?.notizia), domanda = String(dati?.domanda ?? "").trim().slice(0, 1000)
  if (!Number.isInteger(notizia) || !domanda) return no("Domanda mancante", 400)
  const articoli = await articoliConTesto(notizia)
  if (!articoli.length) return no("Notizia non trovata", 404)
  const precedenti = await q<{ domanda: string; risposta: string }>(`SELECT domanda, risposta FROM domande WHERE notizia_id = $1 ORDER BY id DESC LIMIT 3`, [notizia])

  const stream = rispondi(articoli, precedenti.reverse(), domanda)
  const codifica = new TextEncoder()
  return new Response(new ReadableStream({
    async start(uscita) {
      try {
        for await (const e of stream)
          if (e.type === "content_block_delta" && e.delta.type === "text_delta") uscita.enqueue(codifica.encode(e.delta.text))
        const finale = await stream.finalMessage()
        const testo = finale.content.flatMap(b => b.type === "text" ? [b.text] : []).join("")
        if (finale.stop_reason === "end_turn" && testo) await q(`INSERT INTO domande (notizia_id, domanda, risposta) VALUES ($1, $2, $3)`, [notizia, domanda, testo])
        else uscita.enqueue(codifica.encode("\n\n(Risposta incompleta: riprova.)"))
      } catch (e) {
        console.error("[chiedi]", e)
        uscita.enqueue(codifica.encode("\n\n(Risposta interrotta: riprova.)"))
      }
      uscita.close()
    },
    cancel() { stream.abort() },
  }), { headers: { "Content-Type": "text/plain; charset=utf-8" } })
}
