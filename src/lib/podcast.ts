import { q } from "./db.ts"
import { indirizzo, lista, parser, pulisci, stringa, USER_AGENT } from "./feed.ts"
import { simili } from "./gruppi.ts"
import type { Tema } from "./temi.ts"

// Il catalogo è quello di Apple Podcasts, aperto e senza chiave. Gli episodi arrivano dal feed di ogni podcast.
export type Episodio = { titolo: string; testo: string; audio: string; pagina: string | null; durata: number | null; data: Date; trascrizione: string | null }
export type Trovato = { nome: string; autore: string; feed: string; immagine: string | null; ultimo?: Date }
export type EpisodioTrovato = Episodio & { podcast: Trovato }

const GIORNI = 60, MASSIMO = 50
export const DA_CERCARE: Record<Tema, string> = {
  ai: "intelligenza artificiale", geopolitica: "geopolitica", finanza: "finanza", startup: "startup", ecommerce: "ecommerce",
  retail: "retail", consumer: "tecnologia", food: "food", crossfit: "crossfit", coaching: "coaching",
}

type Nodo = Record<string, unknown>
// Il formato migliore fra quelli offerti: con i minuti prima, poi il solo testo
const FORMATI = [/vtt/i, /srt|subrip/i, /json/i, /html|plain/i]
function trascrizioneDi(n: Nodo): string | null {
  const offerte = lista(n["podcast:transcript"] as Nodo | Nodo[] | undefined).map(t => ({ url: indirizzo(stringa(t?.["@url"])), tipo: `${stringa(t?.["@type"])} ${stringa(t?.["@url"])}` }))
  for (const f of FORMATI) { const t = offerte.find(o => o.url && f.test(o.tipo)); if (t) return t.url }
  return null
}
const attributo = (x: unknown, nome: string) => stringa((lista(x as Nodo)[0] as Nodo | undefined)?.[nome])
// Un audio in http non parte dentro una pagina https
const sicuro = (url: string) => url.replace(/^http:\/\//, "https://")

// "1:02:03", "62:03" oppure secondi
export function secondi(durata: string): number | null {
  if (!/^\d+(:\d{1,2}){0,2}$/.test(durata.trim())) return null
  return durata.trim().split(":").reduce((t, p) => t * 60 + Number(p), 0) || null
}

export function leggiPodcast(xml: string, adesso = new Date()): Trovato & { lingua: string; descrizione: string; episodi: Episodio[] } {
  const canale = (parser.parse(xml) as { rss?: { channel?: Nodo } }).rss?.channel
  if (!canale) throw new Error("L'indirizzo non è il feed di un podcast")
  const immagine = attributo(canale["itunes:image"], "@href") || attributo(canale.image, "url")
  const episodi = lista(canale.item as Nodo | Nodo[] | undefined).flatMap(n => {
    const audio = lista(n.enclosure as Nodo | Nodo[] | undefined).find(e => /^audio\//.test(stringa(e?.["@type"])) || /\.(mp3|m4a)(\?|$)/i.test(stringa(e?.["@url"])))
    // L'indirizzo dell'audio resta intero: i parametri possono servire per ascoltarlo
    const url = pulisci(stringa(audio?.["@url"])), titolo = pulisci(stringa(n.title)), data = new Date(stringa(n.pubDate))
    if (!/^https?:\/\//.test(url) || !titolo || isNaN(+data)) return []
    const testi = [n["content:encoded"], n.description, n["itunes:summary"]].map(t => pulisci(stringa(t)))
    return [{ titolo, testo: testi.sort((a, b) => b.length - a.length)[0].slice(0, 5000), audio: sicuro(url), pagina: indirizzo(stringa(n.link)), durata: secondi(stringa(n["itunes:duration"])), data: +data > +adesso ? adesso : data, trascrizione: trascrizioneDi(n) }]
  }).sort((a, b) => +b.data - +a.data)
  return { nome: pulisci(stringa(canale.title)), autore: pulisci(stringa(canale["itunes:author"])), feed: "", immagine: indirizzo(immagine), lingua: stringa(canale.language).slice(0, 2).toLowerCase(), descrizione: pulisci(stringa(canale.description) || stringa(canale["itunes:summary"])), episodi }
}

export async function scaricaPodcast(feed: string, attesa = 45_000) {
  const res = await fetch(feed, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(attesa) }).catch(() => { throw new Error("Podcast non raggiungibile") })
  if (!res.ok) throw new Error(`Il podcast ha risposto ${res.status}`)
  return leggiPodcast(await res.text())
}

async function apple(termine: string, entita: string, paese: string, limite = 20): Promise<Nodo[]> {
  const url = `https://itunes.apple.com/search?${new URLSearchParams({ media: "podcast", entity: entita, country: paese, limit: String(limite), term: termine })}`
  const res = await fetch(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(15_000) }).catch(() => { throw new Error("Il catalogo dei podcast non è raggiungibile") })
  if (res.status === 403 || res.status === 429) throw new Error("Troppe ricerche ravvicinate nel catalogo: riprova fra un minuto")
  if (!res.ok) throw new Error(`Il catalogo dei podcast ha risposto ${res.status}`)
  return ((await res.json()) as { results?: Nodo[] }).results ?? []
}
const trovato = (r: Nodo): Trovato => ({ nome: stringa(r.collectionName), autore: stringa(r.artistName), feed: stringa(r.feedUrl), immagine: indirizzo(stringa(r.artworkUrl160 ?? r.artworkUrl100 ?? r.artworkUrl60)), ultimo: new Date(stringa(r.releaseDate)) })
const valido = (t: Trovato) => Boolean(t.nome) && /^https?:\/\//.test(t.feed)

export const cercaPodcast = async (termine: string, paese = "IT") => (await apple(termine, "podcast", paese)).map(trovato).filter(valido)
export async function cercaEpisodi(termine: string, limite = 20): Promise<EpisodioTrovato[]> {
  return (await apple(termine, "podcastEpisode", "IT", limite)).flatMap(r => {
    const podcast = trovato(r), audio = stringa(r.episodeUrl), data = new Date(stringa(r.releaseDate))
    if (!valido(podcast) || !/^https?:\/\//.test(audio) || isNaN(+data)) return []
    const millis = Number(r.trackTimeMillis)
    return [{ podcast, titolo: stringa(r.trackName), testo: pulisci(stringa(r.description)).slice(0, 5000), audio: sicuro(audio), pagina: indirizzo(stringa(r.trackViewUrl)), durata: millis > 0 ? Math.round(millis / 1000) : null, data, trascrizione: null }]
  }).sort((a, b) => +b.data - +a.data)
}

async function salvaEpisodi(id: number, episodi: Episodio[]) {
  const recenti = episodi.filter(e => +e.data > Date.now() - GIORNI * 86400_000).slice(0, MASSIMO)
  for (const e of recenti) await q(`INSERT INTO episodi (podcast_id, titolo, testo, audio, pagina, durata, data, trascrizione) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    ON CONFLICT (podcast_id, titolo, data) DO UPDATE SET audio = EXCLUDED.audio, testo = EXCLUDED.testo, trascrizione = EXCLUDED.trascrizione`, [id, e.titolo, e.testo, e.audio, e.pagina, e.durata, e.data.toISOString(), e.trascrizione])
}

export async function seguiPodcast(feed: string) {
  if (!/^https?:\/\//.test(feed)) throw new Error("L'indirizzo del feed deve iniziare con https://")
  const p = await scaricaPodcast(feed)
  if (!p.nome || !p.episodi.length) throw new Error("Nel feed non ci sono episodi da ascoltare")
  const [{ id }] = await q<{ id: number }>(`INSERT INTO podcast (feed, nome, autore, immagine) VALUES ($1, $2, $3, $4) ON CONFLICT (feed) DO UPDATE SET nome = EXCLUDED.nome RETURNING id`, [feed, p.nome, p.autore, p.immagine])
  await salvaEpisodi(id, p.episodi)
}

export async function aggiornaPodcast(): Promise<string[]> {
  const avvisi: string[] = []
  const seguiti = await q<{ id: number; nome: string; feed: string }>(`SELECT id, nome, feed FROM podcast`)
  const letti = await Promise.allSettled(seguiti.map(p => scaricaPodcast(p.feed)))
  for (const [i, l] of letti.entries()) {
    if (l.status === "fulfilled") await salvaEpisodi(seguiti[i].id, l.value.episodi)
    else avvisi.push(`${seguiti[i].nome}: ${String(l.reason?.message ?? l.reason).slice(0, 150)}`)
  }
  await q(`DELETE FROM episodi WHERE data < now() - make_interval(days => $1::int)`, [GIORNI])
  return avvisi
}

export type Salvato = { id: number; titolo: string; testo: string; audio: string; pagina: string | null; durata: number | null; data: string; podcast: string; trascrizione: string | null }
export const episodiSeguiti = (limite = 40) => q<Salvato>(`SELECT e.id, e.titolo, e.testo, e.audio, e.pagina, e.durata, e.data, e.trascrizione, p.nome AS podcast FROM episodi e JOIN podcast p ON p.id = e.podcast_id ORDER BY e.data DESC LIMIT $1`, [limite])

// Episodi dei podcast seguiti che parlano della notizia
export async function episodiSu(notizia: { titolo: string; testo: string; data: string | Date }): Promise<Salvato[]> {
  const vicini = (await episodiSeguiti(400)).filter(e => Math.abs(+new Date(e.data) - +new Date(notizia.data)) < 10 * 86400_000)
  const scelti = simili({ fonte: "", ...notizia, data: new Date(notizia.data) }, vicini.map(e => ({ id: e.id, fonte: e.podcast, titolo: e.titolo, testo: e.testo, data: new Date(e.data) })))
  return scelti.slice(0, 4).map(id => vicini.find(e => e.id === id)!)
}

// Dal titolo di una notizia alle parole da cercare: prima i nomi propri, poi le parole lunghe
export function daCercare(titolo: string): string {
  const parole = titolo.match(/[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*/gu) ?? []
  const nomi = parole.filter((p, i) => i > 0 && /^\p{Lu}/u.test(p))
  const lunghe = parole.filter(p => p.length > 5 && !nomi.includes(p)).sort((a, b) => b.length - a.length)
  return [...new Set([...nomi, ...lunghe])].slice(0, 2).join(" ")
}
