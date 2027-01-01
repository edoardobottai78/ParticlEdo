import { suSpotify } from "./formato.ts"
import { chiaveTitolo } from "./gruppi.ts"

// Trova la pagina Spotify di un episodio o di un podcast. Senza chiavi, o senza una corrispondenza sicura, si apre la ricerca.
export const haSpotify = () => Boolean(process.env.SPOTIFY_CLIENT_ID && process.env.SPOTIFY_CLIENT_SECRET)
export type Richiesta = { cosa: "episodes" | "shows"; titolo: string; podcast?: string; data?: string }

const pagina = (cosa: Richiesta["cosa"], ...parole: string[]) => suSpotify(cosa === "shows" ? "podcastAndEpisodes" : "episodes", ...parole)

let gettone: { valore: string; scade: number } | null = null
async function accesso(): Promise<string> {
  if (gettone && gettone.scade > Date.now()) return gettone.valore
  const res = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST", signal: AbortSignal.timeout(8000), body: new URLSearchParams({ grant_type: "client_credentials" }),
    headers: { Authorization: `Basic ${Buffer.from(`${process.env.SPOTIFY_CLIENT_ID}:${process.env.SPOTIFY_CLIENT_SECRET}`).toString("base64")}` },
  })
  if (!res.ok) throw new Error(`Spotify rifiuta l'accesso: ${res.status}`)
  const d = await res.json() as { access_token: string; expires_in: number }
  gettone = { valore: d.access_token, scade: Date.now() + (d.expires_in - 60) * 1000 }
  return gettone.valore
}

type Voce = { name?: string; release_date?: string; external_urls?: { spotify?: string } } | null
const noti = new Map<string, string>()

export async function linkSpotify({ cosa, titolo, podcast = "", data }: Richiesta): Promise<string> {
  const ricerca = pagina(cosa, titolo, podcast)
  if (!haSpotify()) return ricerca
  const chiave = JSON.stringify([cosa, titolo, podcast, data])
  if (noti.has(chiave)) return noti.get(chiave)!
  try {
    const cerca = async (q: string): Promise<Voce[]> => {
      const res = await fetch(`https://api.spotify.com/v1/search?${new URLSearchParams({ q: q.slice(0, 200), type: cosa === "shows" ? "show" : "episode", market: "IT", limit: "10" })}`,
        { headers: { Authorization: `Bearer ${await accesso()}` }, signal: AbortSignal.timeout(8000) })
      if (res.status === 401) gettone = null
      if (!res.ok) throw new Error(`Spotify ha risposto ${res.status}`)
      return ((await res.json()) as Record<string, { items?: Voce[] }>)[cosa]?.items ?? []
    }
    // Stesso titolo e, per un episodio, uscito negli stessi giorni
    const giusto = (v: Voce) => chiaveTitolo(v?.name ?? "") === chiaveTitolo(titolo)
      && (cosa === "shows" || !data || !v?.release_date || Math.abs(+new Date(v.release_date) - +new Date(data)) < 4 * 86400_000)
    const url = ((await cerca(`${titolo} ${podcast}`.trim())).find(giusto) ?? (podcast ? (await cerca(titolo)).find(giusto) : undefined))?.external_urls?.spotify
    if (!url?.startsWith("https://open.spotify.com/")) return ricerca
    noti.set(chiave, url)
    return url
  } catch (e) { console.error("[spotify]", (e as Error).message); return ricerca }
}

// Con le chiavi il link passa dall'app, che cerca l'episodio solo quando lo premi
export const aSpotify = (r: Richiesta) => haSpotify()
  ? `/api/spotify?${new URLSearchParams({ cosa: r.cosa, titolo: r.titolo, podcast: r.podcast ?? "", data: r.data ?? "" })}` : pagina(r.cosa, r.titolo, r.podcast ?? "")
