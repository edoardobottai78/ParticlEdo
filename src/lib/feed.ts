import { XMLParser } from "fast-xml-parser"

export const USER_AGENT = "ParticlEdo/0.1 (personal RSS reader)"
export type Voce = { url: string; titolo: string; testo: string; autore: string; data: Date }

export const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@", processEntities: false, parseTagValue: false })
export const lista = <T,>(x: T | T[] | undefined): T[] => (x === undefined ? [] : Array.isArray(x) ? x : [x])
export const stringa = (x: unknown): string =>
  typeof x === "string" ? x : Array.isArray(x) ? stringa(x[0]) : x && typeof x === "object" ? stringa((x as Record<string, unknown>)["#text"] ?? "") : ""

const ENTITA: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", egrave: "è", eacute: "é", agrave: "à", ograve: "ò", ugrave: "ù", igrave: "ì",
  Egrave: "È", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", hellip: "…", ndash: "–", mdash: "—", laquo: "«", raquo: "»", euro: "€",
}
export const decodifica = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (tutto, e: string) => {
    if (e[0] !== "#") return ENTITA[e] ?? tutto
    const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : tutto
  })

// Due passaggi: nei feed l'HTML può arrivare già codificato (&lt;p&gt;)
export const pulisci = (s: string) =>
  decodifica(decodifica(s).replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim()

export function indirizzo(grezzo: string): string | null {
  try {
    const u = new URL(decodifica(grezzo.trim()))
    if (u.protocol !== "https:" && u.protocol !== "http:") return null
    for (const k of [...u.searchParams.keys()]) if (/^(utm_|at_|traffic_source|smid)/.test(k)) u.searchParams.delete(k)
    u.hash = ""
    return u.toString()
  } catch { return null }
}

type Nodo = Record<string, unknown>

export function leggiFeed(xml: string, adesso = new Date()): Voce[] {
  const d = parser.parse(xml) as { rss?: { channel?: Nodo }; feed?: Nodo; "rdf:RDF"?: Nodo }
  const nodi = lista((d.rss?.channel?.item ?? d.feed?.entry ?? d["rdf:RDF"]?.item) as Nodo | Nodo[] | undefined)
  return nodi.flatMap(n => {
    const link = lista(n.link as Nodo | string | undefined)
    const atom = link.find((l): l is Nodo => l !== null && typeof l === "object" && ((l as Nodo)["@rel"] ?? "alternate") === "alternate")
    const url = indirizzo(stringa(link.find(l => typeof l === "string")) || stringa(atom?.["@href"]))
    const titolo = pulisci(stringa(n.title))
    if (!url || !titolo) return []
    const testi = [n["content:encoded"], n.content, n.description, n.summary].map(t => pulisci(stringa(t)))
    const autori = [...lista(n["dc:creator"]), ...lista(n.author)].map(a => pulisci(stringa(a) || stringa((a as Nodo)?.name)))
    const letta = new Date(stringa(n.pubDate ?? n.published ?? n.updated ?? n["dc:date"]))
    // Senza data, o con una data futura, vale il momento della lettura
    const data = isNaN(+letta) || +letta > +adesso ? adesso : letta
    return [{ url, titolo, testo: testi.sort((a, b) => b.length - a.length)[0].slice(0, 20_000), autore: autori.filter(Boolean).join(", "), data }]
  })
}

export const ASSENTE = "Sito non raggiungibile"
export async function scaricaFeed(url: string): Promise<Voce[]> {
  const res = await fetch(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(15_000) })
    .catch(() => { throw new Error(ASSENTE) })
  if (!res.ok) throw new Error(`Il sito ha risposto ${res.status}`)
  const voci = leggiFeed(await res.text())
  if (!voci.length) throw new Error("Nessun articolo nel feed")
  return voci
}
