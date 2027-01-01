import Link from "next/link"
import { Ascolta } from "@/app/pezzi"
import { quando } from "@/lib/formato"
import { aSpotify, haSpotify } from "@/lib/spotify"

type Voce = { id?: number; titolo: string; testo: string; audio: string; pagina: string | null; durata: number | null; data: string | Date; podcast: string; trascrizione: string | null; perche?: string; notizia_id?: number | null; notizia?: string | null }

// tipo: la tabella da cui arrivano, serve per riassumere. I risultati di una ricerca non ce l'hanno.
export function Episodi({ episodi, tipo, azioni }: { episodi: Voce[]; tipo?: "episodi" | "suggeriti"; azioni?: React.ReactNode[] }) {
  return <ul className="episodi">{episodi.map((e, i) => <li key={`${e.audio}${i}`}>
    <h3>{e.titolo}</h3>
    {e.perche && <p>{e.perche}</p>}
    {e.notizia && e.notizia_id && <p className="tenue">Sulla notizia: <Link href={`/notizia/${e.notizia_id}`}>{e.notizia}</Link></p>}
    <div className="riga tenue"><span>{e.podcast} · {quando(e.data)}{e.durata && ` · ${Math.max(1, Math.round(e.durata / 60))} min`}</span>{azioni?.[i]}<a href={aSpotify({ cosa: "episodes", titolo: e.titolo, podcast: e.podcast, data: new Date(e.data).toISOString() })} target="_blank" rel="noreferrer">{haSpotify() ? "Apri in Spotify" : "Cerca su Spotify"}</a></div>
    <Ascolta audio={e.audio} titolo={e.titolo} riassumi={tipo && e.id && e.trascrizione ? { tipo, id: e.id } : undefined} />
    {(e.testo || e.pagina) && <details className="tenue"><summary>Di cosa parla</summary>{e.testo && <p>{e.testo.slice(0, 900)}{e.testo.length > 900 && "…"}</p>}
      {e.pagina && <p><a href={e.pagina} target="_blank" rel="noreferrer">Pagina dell'episodio</a></p>}</details>}
  </li>)}</ul>
}
