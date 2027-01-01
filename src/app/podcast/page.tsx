import type { Metadata } from "next"
import Link from "next/link"
import { podcast } from "@/app/azioni"
import { Invia } from "@/app/pezzi"
import { q } from "@/lib/db"
import { aSpotify, haSpotify } from "@/lib/spotify"
import { cercaEpisodi, cercaPodcast, DA_CERCARE, episodiSeguiti, type EpisodioTrovato, type Trovato } from "@/lib/podcast"
import { episodiSuggeriti, podcastSuggeriti } from "@/lib/suggerimenti"
import { eTema, ID_TEMI, TEMI } from "@/lib/temi"
import { Episodi } from "./episodi"

export const metadata: Metadata = { title: "Podcast" }
export const dynamic = "force-dynamic"
type Seguito = { id: number; feed: string; nome: string; autore: string; immagine: string | null }

export default async function Podcast({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const p = await searchParams, testo = (x: unknown) => typeof x === "string" ? x : ""
  const termine = testo(p.q).trim().slice(0, 100), episodi = p.cosa === "episodi"
  const da = new URLSearchParams(termine ? { q: termine, ...(episodi && { cosa: "episodi" }) } : {}).toString()
  let problema = testo(p.errore), podcastTrovati: Trovato[] = [], episodiTrovati: EpisodioTrovato[] = []
  const [seguiti, nuovi, consigliati, scoperte] = await Promise.all([
    q<Seguito>(`SELECT * FROM podcast ORDER BY nome`), episodiSeguiti(), episodiSuggeriti(), podcastSuggeriti(),
    (async () => {
      if (!termine) return
      try { if (episodi) episodiTrovati = await cercaEpisodi(termine); else podcastTrovati = await cercaPodcast(termine) }
      catch (e) { problema = (e as Error).message }
    })(),
  ])
  const bottone = (t: Trovato) => <Bottone da={da} feed={t.feed} id={seguiti.find(s => s.feed === t.feed)?.id} nome={t.nome} />
  return <>
    <h1>Podcast</h1>
    <form className="modulo"><label htmlFor="q">Cerca un podcast o un episodio</label>
      <div className="riga"><input id="q" name="q" key={termine} defaultValue={termine} required maxLength={100} placeholder="Argomento, nome o persona" />
        <label className="nascosta" htmlFor="cosa">Cosa cercare</label><select id="cosa" name="cosa" key={String(episodi)} defaultValue={episodi ? "episodi" : "podcast"}><option value="podcast">Podcast</option><option value="episodi">Episodi</option></select>
        <button className="primario">Cerca</button></div></form>
    <nav className="temi" aria-label="Scopri per tema">{ID_TEMI.map(t => <Link key={t} prefetch={false} href={`/podcast?${new URLSearchParams({ q: DA_CERCARE[t] })}`} aria-current={!episodi && termine === DA_CERCARE[t] ? "page" : undefined}>{TEMI[t].nome}</Link>)}</nav>
    {problema && <p className="problema" role="alert">{problema}</p>}
    {termine && <section><h2 className="sezione">{episodi ? "Episodi" : "Podcast"} trovati per “{termine}”</h2>
      {podcastTrovati.length > 0 && <ul className="trovati">{podcastTrovati.map(t => <li key={t.feed}><Copertina url={t.immagine} /><div><h3>{t.nome}</h3><p className="tenue">{t.autore}</p></div>{bottone(t)}</li>)}</ul>}
      {episodiTrovati.length > 0 && <Episodi episodi={episodiTrovati.map(e => ({ ...e, podcast: e.podcast.nome }))} azioni={episodiTrovati.map(e => bottone(e.podcast))} />}
      {!problema && !podcastTrovati.length && !episodiTrovati.length && <p className="nota">Nessun risultato: prova con meno parole.</p>}</section>}
    {!termine && <section><h2 className="sezione">Consigliati dalle notizie di oggi</h2>{consigliati.length
      ? <Episodi episodi={consigliati} tipo="suggeriti" azioni={consigliati.map(c => <div key={c.id} className="riga">{bottone({ nome: c.podcast, autore: "", feed: c.feed, immagine: null })}<Nascondi da={da} feed={c.feed} nome={c.podcast} /></div>)} />
      : <p className="nota">I consigli arrivano una volta al giorno con Aggiorna, dalle notizie principali.</p>}</section>}
    {!termine && scoperte.length > 0 && <section><h2 className="sezione">Podcast da scoprire sui tuoi temi</h2><ul className="trovati">{scoperte.map(s =>
      <li key={s.id}><Copertina url={s.immagine} /><div><h3>{s.nome}</h3>{s.perche && <p>{s.perche}</p>}<p className="tenue">{eTema(s.tema) && `${TEMI[s.tema].nome} · `}{s.autore} · <a href={aSpotify({ cosa: "shows", titolo: s.nome })} target="_blank" rel="noreferrer">{haSpotify() ? "Apri in Spotify" : "Cerca su Spotify"}</a></p></div>{bottone(s)}<Nascondi da={da} feed={s.feed} nome={s.nome} /></li>)}</ul></section>}
    <section><h2 className="sezione">Podcast che segui</h2>{seguiti.length ? <ul className="trovati">{seguiti.map(s =>
      <li key={s.id}><Copertina url={s.immagine} /><div><h3>{s.nome}</h3><p className="tenue">{s.autore} · <a href={aSpotify({ cosa: "shows", titolo: s.nome })} target="_blank" rel="noreferrer">{haSpotify() ? "Apri in Spotify" : "Cerca su Spotify"}</a></p></div><Bottone da={da} feed={s.feed} id={s.id} nome={s.nome} /></li>)}</ul>
      : <p className="nota">Non segui ancora nessun podcast. Cercane uno o scegli un tema qui sopra.</p>}</section>
    {nuovi.length > 0 && <section><h2 className="sezione">Ultimi episodi</h2><Episodi episodi={nuovi} tipo="episodi" /></section>}
  </>
}

// eslint-disable-next-line @next/next/no-img-element
const Copertina = ({ url }: { url: string | null }) => url ? <img className="copertina" src={url.replace(/^http:/, "https:")} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <span className="copertina" />

function Bottone({ da, feed, id, nome }: { da: string; feed: string; id?: number; nome: string }) {
  return <form action={podcast}><input type="hidden" name="da" value={da} /><input type="hidden" name="feed" value={feed} />{id && <input type="hidden" name="id" value={id} />}
    <Invia className="lieve" testo={id ? "Smetti di seguire" : "Segui"} attesa={id ? "Tolgo…" : "Aggiungo…"} etichetta={id ? `Smetti di seguire ${nome}` : `Segui ${nome}`} /></form>
}

const Nascondi = ({ da, feed, nome }: { da: string; feed: string; nome: string }) =>
  <form action={podcast}><input type="hidden" name="da" value={da} /><input type="hidden" name="feed" value={feed} /><input type="hidden" name="nascondi" value="si" /><button className="lieve" aria-label={`${nome} non mi interessa`}>Non mi interessa</button></form>
