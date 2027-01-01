import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { segui } from "@/app/azioni"
import { Letta } from "@/app/letta"
import { Itoedo } from "@/app/itoedo"
import { ChiediSintesi, Sintesi } from "@/app/sintesi"
import { Chiedi } from "@/app/pezzi"
import { Episodi } from "@/app/podcast/episodi"
import type { Analisi, SintesiArticolo } from "@/lib/ai"
import { q } from "@/lib/db"
import { POSIZIONI, quando } from "@/lib/formato"
import { MIN_TESTO } from "@/lib/raccolta"
import { daCercare, episodiSu } from "@/lib/podcast"
import { episodiSuggeriti } from "@/lib/suggerimenti"

export const dynamic = "force-dynamic"
type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ esito?: string; errore?: string }> }
type Salvata = Omit<Analisi, "per_te"> & { per_te?: string } & { fonti: { url: string; fonte: string; titolo: string }[] }
type Articolo = { id: number; url: string; titolo: string; integrale: string | null; breve: boolean | null; sintesi: SintesiArticolo | null; autore: string; data: string; fonte_id: string; fonte: string; posizione: number | null; seguita: boolean }

const notizia = async (id: string) => /^\d{1,9}$/.test(id) ? (await q<{ id: number; titolo: string; aggiornata: string; analisi: Salvata | null; nota: number | null }>(`SELECT * FROM notizie WHERE id = $1`, [Number(id)]))[0] : undefined
export async function generateMetadata({ params }: Props): Promise<Metadata> { return { title: (await notizia((await params).id))?.titolo } }

// [1] e [1, 3] diventano link agli articoli originali
function Citato({ testo, fonti }: { testo: string; fonti: { url: string; fonte: string }[] }) {
  return <>{testo.split(/(\[\d+(?:\s*,\s*\d+)*\])/g).map((p, i) => i % 2 === 0 ? p : <span key={i}>{(p.match(/\d+/g) ?? []).map(n => {
    const f = fonti[Number(n) - 1]
    return f ? <a key={n} className="cita" href={f.url} target="_blank" rel="noreferrer" title={f.fonte}>{n}</a> : null
  })}</span>)}</>
}

// "Ada Rossi and Bo Lee" sono due persone da seguire
const firme = (autore: string) => [...new Set(autore.split(/\s*[,;]\s*|\s+(?:and|e|with)\s+/))].filter(n => n.length >= 3 && n.length < 50).slice(0, 4)

export default async function Pagina({ params, searchParams }: Props) {
  const n = await notizia((await params).id)
  if (!n) notFound()
  const [articoli, domande, seguiti, episodi, suggeriti] = await Promise.all([
    q<Articolo>(`SELECT a.id, a.url, a.titolo, a.integrale, a.integrale = '' AND length(a.testo) < ${MIN_TESTO} AS breve, a.sintesi, a.autore, a.data, f.id AS fonte_id, f.nome AS fonte, f.posizione, f.seguita FROM articoli a JOIN fonti f ON f.id = a.fonte_id WHERE a.notizia_id = $1 ORDER BY a.data, a.id`, [n.id]),
    q<{ id: number; domanda: string; risposta: string }>(`SELECT id, domanda, risposta FROM domande WHERE notizia_id = $1 ORDER BY id`, [n.id]),
    q<{ nome: string }>(`SELECT nome FROM giornalisti`),
    episodiSu({ titolo: n.titolo, testo: n.analisi?.sintesi ?? "", data: n.aggiornata }),
    episodiSuggeriti(n.id),
  ])
  const { esito, errore } = await searchParams, piu = new Set(articoli.map(x => x.fonte_id)).size > 1
  const a = n.analisi, fonti = a?.fonti ?? articoli
  const posizione = (nome: string) => articoli.find(x => x.fonte === nome)?.posizione ?? null
  const prospettive = [...(a?.prospettive ?? [])].sort((x, y) => (posizione(x.fonte) ?? 9) - (posizione(y.fonte) ?? 9))
  return <article className="notizia"><Letta id={n.id} />
    <h1>{n.titolo}</h1><p className="tenue">Ultimo articolo {quando(n.aggiornata)}</p>
    <Itoedo tipo="notizia" id={n.id} nota={n.nota} esito={esito} />
    {a ? <><p className="sintesi"><Citato testo={a.sintesi} fonti={fonti} /></p>{a.per_te && <p><strong>Per te:</strong> <Citato testo={a.per_te} fonti={fonti} /></p>}</>
      : <>{!piu && articoli.filter(x => x.sintesi).map(x => <Sintesi key={x.id} s={x.sintesi!} url={x.url} />)}
        <p className="nota">{piu ? "Sintesi e confronto non ancora pronti: arrivano con il prossimo aggiornamento, oppure chiedili adesso." : "Ne parla una sola testata, quindi non c'è un confronto."}</p>
        {piu ? <ChiediSintesi tipo="notizia" id={n.id} torna={`/notizia/${n.id}`} errore={errore} /> : articoli.length > 0 && !articoli.some(x => x.sintesi) && !articoli.at(-1)!.breve && <ChiediSintesi tipo="articolo" id={articoli.at(-1)!.id} torna={`/notizia/${n.id}`} errore={errore} />}</>}
    {prospettive.length > 1 && <section><h2 className="sezione">Come la raccontano</h2>
      {a!.punti_comuni && <p><Citato testo={a!.punti_comuni} fonti={fonti} /></p>}
      <div className="prospettive">{prospettive.map(p => <div key={p.fonte}><h3>{p.fonte}</h3>
        {posizione(p.fonte) !== null && <p className="tenue">{POSIZIONI[String(posizione(p.fonte))]}</p>}
        <p><Citato testo={p.taglio} fonti={fonti} /></p></div>)}</div>
      {a!.differenze.length > 0 && <><h3>Dove non coincidono</h3><ul>{a!.differenze.map(d => <li key={d}><Citato testo={d} fonti={fonti} /></li>)}</ul></>}
    </section>}
    <section><h2 className="sezione">Domande</h2>{domande.map(d => <div key={d.id} className="domanda"><h3>{d.domanda}</h3><p className="risposta">{d.risposta}</p></div>)}<Chiedi notizia={n.id} /></section>
    <section><h2 className="sezione">Nei podcast</h2>
      {episodi.length > 0 && <Episodi episodi={episodi} tipo="episodi" />}
      {suggeriti.length > 0 && <Episodi episodi={suggeriti.map(s => ({ ...s, notizia: null }))} tipo="suggeriti" />}
      <p><Link href={`/podcast?${new URLSearchParams({ cosa: "episodi", q: daCercare(n.titolo) })}`} prefetch={false}>Cerca altri episodi su questa notizia</Link></p></section>
    <section><h2 className="sezione">Articoli originali</h2><ul className="originali">{articoli.map(x => <li key={x.id}>
      <a href={x.url} target="_blank" rel="noreferrer">{x.titolo}</a>
      <div className="riga tenue"><span>{x.fonte} · {quando(x.data)}{x.autore && ` · ${x.autore}`}</span>
        {x.integrale === "" ? <span>Solo sommario</span> : <Link href={`/leggi/${x.id}`} prefetch={false}>Leggi qui</Link>}
        <Segui tipo="fonte" valore={x.fonte_id} nome={x.fonte} attivo={x.seguita} />
        {firme(x.autore).map(nome => <Segui key={nome} tipo="giornalista" valore={nome} nome={nome} attivo={seguiti.some(s => s.nome === nome)} />)}</div>
    </li>)}</ul></section>
  </article>
}

function Segui({ tipo, valore, nome, attivo }: { tipo: string; valore: string; nome: string; attivo: boolean }) {
  return <form action={segui}><input type="hidden" name="tipo" value={tipo} /><input type="hidden" name="valore" value={valore} /><input type="hidden" name="stato" value={attivo ? "no" : "si"} />
    <button className="lieve" aria-pressed={attivo}>{attivo ? `Segui già ${nome}` : `Segui ${nome}`}</button></form>
}
