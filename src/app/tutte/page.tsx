import type { Metadata } from "next"
import Link from "next/link"
import { leggi, q } from "@/lib/db"
import { quando } from "@/lib/formato"
import { eTema, ID_TEMI, oreDaLeggere, TEMI } from "@/lib/temi"

export const metadata: Metadata = { title: "Tutte le notizie" }
export const dynamic = "force-dynamic"
type Riga = { id: number; titolo: string; aggiornata: string; sintesi: string | null; fonti: string[]; articoli: number }

export default async function Notizie({ searchParams }: { searchParams: Promise<{ tema?: string }> }) {
  const scelto = (await searchParams).tema, tema = eTema(scelto) ? scelto : null
  const [ultimo, righe, singole, delTema] = await Promise.all([
    leggi("ultimo_aggiornamento"),
    q<Riga>(`SELECT n.id, n.titolo, n.aggiornata, n.analisi->>'sintesi' AS sintesi, array_agg(DISTINCT f.nome) AS fonti, count(*)::int AS articoli
      FROM notizie n JOIN articoli a ON a.notizia_id = n.id JOIN fonti f ON f.id = a.fonte_id
      WHERE n.aggiornata > now() - interval '48 hours' AND NOT n.scartata GROUP BY n.id HAVING count(DISTINCT a.fonte_id) > 1
        AND ($1::text IS NULL OR CASE WHEN n.analisi ? 'temi' THEN n.analisi->'temi' @> to_jsonb($1::text) ELSE bool_or(a.tema = $1) END)
      ORDER BY count(DISTINCT a.fonte_id) DESC, n.aggiornata DESC LIMIT 60`, [tema]),
    q<{ id: number; titolo: string; fonte: string; data: string }>(`SELECT n.id, min(a.titolo) AS titolo, min(f.nome) AS fonte, max(a.data) AS data
      FROM notizie n JOIN articoli a ON a.notizia_id = n.id JOIN fonti f ON f.id = a.fonte_id
      WHERE n.aggiornata > now() - interval '24 hours' AND NOT n.scartata AND $1::text IS NULL GROUP BY n.id HAVING count(DISTINCT a.fonte_id) = 1 ORDER BY max(a.data) DESC LIMIT 40`, [tema]),
    tema ? q<{ id: number; titolo: string; fonte: string; data: string }>(`SELECT a.id, a.titolo, f.nome AS fonte, a.data FROM articoli a JOIN fonti f ON f.id = a.fonte_id
      WHERE a.tema = $1 AND a.data > now() - make_interval(hours => $2::int) AND NOT EXISTS (SELECT 1 FROM articoli b WHERE b.notizia_id = a.notizia_id AND b.fonte_id <> a.fonte_id)
      ORDER BY a.data DESC LIMIT 60`, [tema, oreDaLeggere(tema)]) : [],
  ])
  return <>
    <div className="apertura"><h1>Tutte le notizie</h1><p className="tenue">{ultimo ? `Aggiornate ${quando(ultimo)}` : "Premi Aggiorna nella pagina Oggi per leggere le testate la prima volta."}</p></div>
    <nav className="temi" aria-label="Temi"><Link href="/tutte" aria-current={!tema ? "page" : undefined}>Tutte</Link>{ID_TEMI.map(t =>
      <Link key={t} href={`/tutte?tema=${t}`} aria-current={tema === t ? "page" : undefined}>{TEMI[t].nome}</Link>)}</nav>
    {tema && !righe.length && !delTema.length && <p className="nota">Nessun articolo recente su questo tema.</p>}
    <ol className="notizie">{righe.map(n => <li key={n.id}><Link href={`/notizia/${n.id}`}>
      <div className="conteggio"><strong>{n.fonti.length}</strong> testate</div>
      <div><h2>{n.titolo}</h2>{n.sintesi && <p>{n.sintesi.replace(/\s*\[[\d,\s]+\]/g, "")}</p>}<p className="tenue">{n.fonti.join(", ")} · {quando(n.aggiornata)}</p></div>
    </Link></li>)}</ol>
    {singole.length > 0 && <section><h2 className="sezione">Da una sola testata</h2><ul className="elenco">{singole.map(s =>
      <li key={s.id}><Link href={`/notizia/${s.id}`}>{s.titolo}</Link><span className="tenue">{s.fonte} · {quando(s.data)}</span></li>)}</ul></section>}
    {delTema.length > 0 && <section><h2 className="sezione">Da una sola testata</h2><ul className="elenco">{delTema.map(s =>
      <li key={s.id}><Link href={`/leggi/${s.id}`} prefetch={false}>{s.titolo}</Link><span className="tenue">{s.fonte} · {quando(s.data)}</span></li>)}</ul></section>}
  </>
}
