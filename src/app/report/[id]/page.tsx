import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Itoedo } from "@/app/itoedo"
import { q } from "@/lib/db"
import { quando } from "@/lib/formato"
import type { Salvato } from "@/lib/report"

export const metadata: Metadata = { title: "Report" }
export const dynamic = "force-dynamic"

export default async function Pagina({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ esito?: string }> }) {
  const { id } = await params
  const [r] = /^\d{1,9}$/.test(id) ? await q<{ id: number; titolo: string; contenuto: Salvato; nota: number | null; creato: string }>(`SELECT * FROM report WHERE id = $1`, [Number(id)]) : []
  if (!r) notFound()
  const c = r.contenuto
  return <article className="notizia"><h1>{r.titolo}</h1><p className="tenue">{quando(r.creato)}</p>
    <Itoedo tipo="report" id={r.id} nota={r.nota} esito={(await searchParams).esito} />
    <p className="sintesi">{c.panoramica}</p>
    {c.temi.length > 0 && <section><h2 className="sezione">Temi</h2><ul>{c.temi.map(t => <li key={t}>{t}</li>)}</ul></section>}
    <section><h2 className="sezione">Punti chiave</h2><ul>{c.punti.map(t => <li key={t}>{t}</li>)}</ul></section>
    <section><h2 className="sezione">Implicazioni</h2><p>{c.implicazioni}</p></section>
    <section><h2 className="sezione">Notizie</h2><ol>{c.notizie.map(n => <li key={n.id}><Link href={`/notizia/${n.id}`}>{n.titolo}</Link> · <a href={n.url} target="_blank" rel="noreferrer">Articolo originale</a></li>)}</ol></section>
  </article>
}
