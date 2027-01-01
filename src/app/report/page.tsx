import type { Metadata } from "next"
import Link from "next/link"
import { nuovoReport } from "@/app/azioni"
import { Invia } from "@/app/pezzi"
import { q } from "@/lib/db"
import { quando } from "@/lib/formato"

export const metadata: Metadata = { title: "Report" }
export const dynamic = "force-dynamic"

export default async function Reports({ searchParams }: { searchParams: Promise<{ errore?: string }> }) {
  const { errore } = await searchParams
  const [notizie, report] = await Promise.all([
    q<{ id: number; titolo: string; testate: number }>(`SELECT n.id, n.titolo, count(DISTINCT a.fonte_id)::int AS testate FROM notizie n JOIN articoli a ON a.notizia_id = n.id
      WHERE n.analisi IS NOT NULL AND n.aggiornata > now() - interval '7 days' GROUP BY n.id ORDER BY n.aggiornata::date DESC, count(DISTINCT a.fonte_id) DESC LIMIT 80`),
    q<{ id: number; titolo: string; creato: string }>(`SELECT id, titolo, creato FROM report ORDER BY id DESC LIMIT 50`),
  ])
  return <>
    <h1>Report</h1>
    {report.length > 0 && <ul className="elenco">{report.map(r => <li key={r.id}><Link href={`/report/${r.id}`}>{r.titolo}</Link><span className="tenue">{quando(r.creato)}</span></li>)}</ul>}
    <form action={nuovoReport} className="chiedi"><h2 className="sezione">Nuovo report</h2>
      <p className="tenue">Scegli da 2 a 12 notizie della settimana: Claude scrive quadro d'insieme, punti chiave e implicazioni.</p>
      {errore && <p className="problema" role="alert">{errore}</p>}
      {notizie.length ? <><ul className="scelte">{notizie.map(n => <li key={n.id}><label><input type="checkbox" name="notizia" value={n.id} /><span>{n.titolo} <span className="tenue">· {n.testate} testate</span></span></label></li>)}</ul>
        <div><Invia testo="Scrivi il report" attesa="Scrivo…" /></div></> : <p className="nota">Nessuna notizia analizzata: premi Aggiorna nella pagina Notizie.</p>}</form>
  </>
}
