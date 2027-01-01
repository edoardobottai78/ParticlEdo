import Link from "next/link"
import { leggi, q } from "@/lib/db"
import { quando } from "@/lib/formato"
import { Aggiorna } from "./pezzi"

export const dynamic = "force-dynamic"
type Riga = { id: number; titolo: string; aggiornata: string; sintesi: string | null; fonti: string[]; articoli: number }

export default async function Notizie() {
  const [ultimo, righe, singole] = await Promise.all([
    leggi("ultimo_aggiornamento"),
    q<Riga>(`SELECT n.id, n.titolo, n.aggiornata, n.analisi->>'sintesi' AS sintesi, array_agg(DISTINCT f.nome) AS fonti, count(*)::int AS articoli
      FROM notizie n JOIN articoli a ON a.notizia_id = n.id JOIN fonti f ON f.id = a.fonte_id
      WHERE n.aggiornata > now() - interval '48 hours' GROUP BY n.id HAVING count(DISTINCT a.fonte_id) > 1
      ORDER BY count(DISTINCT a.fonte_id) DESC, n.aggiornata DESC LIMIT 60`),
    q<{ id: number; titolo: string; fonte: string; data: string }>(`SELECT n.id, min(a.titolo) AS titolo, min(f.nome) AS fonte, max(a.data) AS data
      FROM notizie n JOIN articoli a ON a.notizia_id = n.id JOIN fonti f ON f.id = a.fonte_id
      WHERE n.aggiornata > now() - interval '24 hours' GROUP BY n.id HAVING count(DISTINCT a.fonte_id) = 1 ORDER BY max(a.data) DESC LIMIT 40`),
  ])
  return <>
    <div className="apertura"><h1>Notizie</h1><p className="tenue">{ultimo ? `Aggiornate ${quando(ultimo)}` : "Premi Aggiorna per leggere le testate la prima volta."}</p><Aggiorna /></div>
    <ol className="notizie">{righe.map(n => <li key={n.id}><Link href={`/notizia/${n.id}`}>
      <div className="conteggio"><strong>{n.fonti.length}</strong> testate</div>
      <div><h2>{n.titolo}</h2>{n.sintesi && <p>{n.sintesi.replace(/\s*\[[\d,\s]+\]/g, "")}</p>}<p className="tenue">{n.fonti.join(", ")} · {quando(n.aggiornata)}</p></div>
    </Link></li>)}</ol>
    {singole.length > 0 && <section><h2 className="sezione">Da una sola testata</h2><ul className="elenco">{singole.map(s =>
      <li key={s.id}><Link href={`/notizia/${s.id}`}>{s.titolo}</Link><span className="tenue">{s.fonte} · {quando(s.data)}</span></li>)}</ul></section>}
  </>
}
