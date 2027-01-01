import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { paragrafi, quando } from "@/lib/formato"
import { articoloDaLeggere } from "@/lib/raccolta"

export const metadata: Metadata = { title: "Lettura" }
export const dynamic = "force-dynamic"

export default async function Leggi({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const a = /^\d{1,9}$/.test(id) ? await articoloDaLeggere(Number(id)) : undefined
  if (!a) notFound()
  return <article className="notizia">
    {a.notizia_id && <p><Link href={`/notizia/${a.notizia_id}`}>Torna alla notizia</Link></p>}
    <h1>{a.titolo}</h1><p className="tenue">{a.fonte} · {quando(a.data)}</p>
    {!a.integrale && <p className="nota">Il testo intero non è disponibile qui: l'articolo è a pagamento o la pagina non si lascia leggere. Questo è il sommario.</p>}
    <div className="lettura">{paragrafi(a.integrale || a.testo).map((p, i) => <p key={i}>{p}</p>)}</div>
    {a.integrale && <p className="tenue">Testo ricavato dalla pagina: può mancare qualche parte.</p>}
    <p><a href={a.url} target="_blank" rel="noreferrer">Apri l'originale su {a.fonte}</a></p>
  </article>
}
