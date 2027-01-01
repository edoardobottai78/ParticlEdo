import type { Metadata } from "next"
import { salvaStile } from "@/app/azioni"
import { STILE_BASE } from "@/lib/ai"
import { leggi } from "@/lib/db"

export const metadata: Metadata = { title: "Stile" }
export const dynamic = "force-dynamic"

export default async function Stile({ searchParams }: { searchParams: Promise<{ salvato?: string }> }) {
  return <><h1>Stile delle sintesi</h1>
    <form action={salvaStile} className="modulo"><label htmlFor="stile">Come vuoi leggere le notizie</label>
      <textarea id="stile" name="stile" rows={7} maxLength={1500} defaultValue={(await leggi("stile")) || STILE_BASE} />
      <p className="tenue">Esempi: «Tre punti, massimo 15 parole l'uno» oppure «Spiega l'impatto economico per l'Italia». Lascia vuoto per tornare allo stile iniziale.</p>
      <button className="primario">Salva lo stile</button>{(await searchParams).salvato && <p role="status">Stile salvato. Le notizie recenti si riscrivono al prossimo aggiornamento.</p>}</form></>
}
