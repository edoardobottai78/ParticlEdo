import { descriviEpisodi, haClaude, paroleDaCercare, riassumiEpisodio, scegliEpisodi, scegliPodcast } from "./ai.ts"
import { leggi, q, scrivi } from "./db.ts"
import { pulisci, USER_AGENT } from "./feed.ts"
import { simili } from "./gruppi.ts"
import { cercaEpisodi, cercaPodcast, DA_CERCARE, daCercare, scaricaPodcast, type EpisodioTrovato, type Salvato, type Trovato } from "./podcast.ts"
import { ID_TEMI, TEMI, type Tema } from "./temi.ts"

// Suggerimenti di podcast, una volta al giorno: episodi sulle notizie principali e podcast attivi sui temi.
// Il catalogo accetta circa 20 ricerche al minuto: 5 notizie e al massimo 4 temi, in due lingue.
const NOTIZIE = 5, GIORNO = 86400_000, MINIMO = 6 * 60
const IN_INGLESE: Record<Tema, string> = {
  ai: "artificial intelligence", geopolitica: "geopolitics", finanza: "finance markets", startup: "startup founders", ecommerce: "ecommerce",
  retail: "retail industry", consumer: "consumer technology", food: "food industry", crossfit: "crossfit", coaching: "leadership coaching",
}

const CLAUDE = { descriviEpisodi, paroleDaCercare, scegliEpisodi, scegliPodcast }
export async function suggerisci(ai: typeof CLAUDE | null = haClaude() ? CLAUDE : null): Promise<string[]> {
  const giorno = Math.floor(Date.now() / GIORNO)
  if ((await leggi("suggeriti_giorno")) === String(giorno)) return []
  const avvisi = new Set<string>()
  const prova = async <T,>(f: () => Promise<T[]>): Promise<T[]> => f().catch(e => { avvisi.add(`Podcast suggeriti: ${(e as Error).message}`); return [] })
  const nascosti = new Set((await q<{ feed: string }>(`SELECT feed FROM suggeriti WHERE nascosto`)).map(r => r.feed))
  const fuori = new Set([...nascosti, ...(await q<{ feed: string }>(`SELECT feed FROM podcast`)).map(r => r.feed)])
  const profilo = (await leggi("profilo")) ?? ""

  // Episodi sulle notizie con più testate, usciti dopo il primo articolo e più lunghi di un notiziario
  const notizie = await q<{ id: number; titolo: string; sintesi: string | null; inizio: string }>(`SELECT n.id, n.titolo, n.analisi->>'sintesi' AS sintesi, min(a.data) AS inizio FROM notizie n JOIN articoli a ON a.notizia_id = n.id
    WHERE n.aggiornata > now() - interval '48 hours' AND n.analisi IS NOT NULL GROUP BY n.id ORDER BY count(DISTINCT a.fonte_id) DESC, n.aggiornata DESC LIMIT $1`, [NOTIZIE])
  const parole = ai && notizie.length ? await prova(() => ai.paroleDaCercare(notizie.map(n => n.titolo))) : []
  const candidati: { notizia: (typeof notizie)[number]; e: EpisodioTrovato }[] = []
  await Promise.all(notizie.map(async (n, i) => {
    const p = parole.find(x => x.n === i + 1)
    const esiti = await Promise.all([...new Set(p ? [p.it, p.en] : [daCercare(n.titolo)])].filter(Boolean).map(t => prova(() => cercaEpisodi(t, 50))))
    const trovati = [...new Map(esiti.flat().map(e => [e.audio, e])).values()].filter(e => +e.data > +new Date(n.inizio) && (e.durata === null || e.durata >= MINIMO) && !nascosti.has(e.podcast.feed))
    // Con Claude a scegliere basta l'ordine di somiglianza; senza, serve una soglia
    const vicini = simili({ fonte: "", titolo: `${n.titolo} ${p?.en ?? ""}`, testo: n.sintesi ?? "", data: new Date() }, trovati.map((e, id) => ({ id, fonte: e.podcast.nome, titolo: e.titolo, testo: e.testo, data: e.data })), ai ? 0.02 : 0.15)
    for (const k of vicini.slice(0, 8)) candidati.push({ notizia: n, e: trovati[k] })
  }))
  const scelti = !candidati.length ? [] : ai
    ? await prova(() => ai.scegliEpisodi(candidati.map(({ notizia, e }) => ({ notizia: notizia.titolo, podcast: e.podcast.nome, titolo: e.titolo, testo: e.testo, data: e.data })), profilo))
    : candidati.slice(0, 8).map((_, i) => ({ n: i + 1, perche: "" }))
  const frasi = ai && scelti.length ? await prova(() => ai.descriviEpisodi(scelti.map(s => candidati[s.n - 1].e))) : []
  await Promise.all(scelti.map(async ({ n }, i) => {
    const { notizia, e } = candidati[n - 1], perche = frasi.find(f => f.n === i + 1)?.perche ?? ""
    // Solo il feed del podcast dice se c'è una trascrizione
    const trascrizione = (await scaricaPodcast(e.podcast.feed, 20_000).catch(() => null))?.episodi.find(x => x.titolo === e.titolo)?.trascrizione ?? null
    await salva(e.audio, e.podcast, { notizia: notizia.id, perche, e: { ...e, trascrizione } })
  }))

  // Podcast da scoprire: un terzo dei temi al giorno, solo in italiano o inglese e ancora attivi
  const temi = ID_TEMI.filter((_, i) => i % 3 === giorno % 3)
  const scoperti = new Map<string, { p: Trovato; tema: Tema; testo: string }>()
  await Promise.all(temi.flatMap(t => [[DA_CERCARE[t], "IT"], [IN_INGLESE[t], "US"]].map(async ([termine, paese]) => {
    const attivi = (await prova(() => cercaPodcast(termine, paese))).filter(p => p.ultimo && +p.ultimo > Date.now() - 30 * GIORNO && !fuori.has(p.feed))
    await Promise.all(attivi.slice(0, 5).map(async p => {
      const letto = await scaricaPodcast(p.feed, 20_000).catch(() => null)
      if (letto?.episodi.length && ["it", "en"].includes(letto.lingua)) scoperti.set(p.feed, { p, tema: t, testo: letto.descrizione })
    }))
  })))
  const lista = [...scoperti.values()]
  const buoni = !lista.length ? [] : ai
    ? await prova(() => ai.scegliPodcast(lista.map(x => ({ tema: TEMI[x.tema].nome, nome: x.p.nome, testo: x.testo })), profilo))
    : lista.map((_, i) => ({ n: i + 1, perche: "" }))
  for (const { n, perche } of buoni) await salva(lista[n - 1].p.feed, lista[n - 1].p, { tema: lista[n - 1].tema, perche })
  await q(`DELETE FROM suggeriti WHERE NOT nascosto AND creato < now() - interval '5 days'`)
  if (!avvisi.size) await scrivi("suggeriti_giorno", String(giorno))
  return [...avvisi]
}

async function salva(chiave: string, p: Trovato, x: { tema?: string; notizia?: number; perche: string; e?: EpisodioTrovato }) {
  const e = x.e
  await q(`INSERT INTO suggeriti (chiave, feed, nome, autore, immagine, tema, notizia_id, perche, titolo, testo, audio, pagina, durata, data, trascrizione)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15) ON CONFLICT (chiave) DO UPDATE SET creato = now(), notizia_id = EXCLUDED.notizia_id, perche = EXCLUDED.perche, trascrizione = EXCLUDED.trascrizione`,
    [chiave, p.feed, p.nome, p.autore, p.immagine, x.tema ?? null, x.notizia ?? null, x.perche, e?.titolo ?? null, e?.testo ?? null, e?.audio ?? null, e?.pagina ?? null, e?.durata ?? null, e?.data.toISOString() ?? null, e?.trascrizione ?? null])
}

export type Suggerito = Salvato & { feed: string; perche: string; notizia_id: number | null; notizia: string | null }
export const episodiSuggeriti = (notizia?: number) => q<Suggerito>(`SELECT s.id, s.titolo, s.testo, s.audio, s.pagina, s.durata, s.data, s.trascrizione, s.nome AS podcast, s.feed, s.perche, s.notizia_id, n.titolo AS notizia
  FROM suggeriti s LEFT JOIN notizie n ON n.id = s.notizia_id WHERE s.audio IS NOT NULL AND NOT s.nascosto AND ($1::int IS NULL OR s.notizia_id = $1)
  ORDER BY EXISTS (SELECT 1 FROM podcast p WHERE p.feed = s.feed) DESC, s.creato DESC, s.id LIMIT 12`, [notizia ?? null])
export const podcastSuggeriti = () => q<{ id: number; feed: string; nome: string; autore: string; immagine: string | null; tema: string; perche: string }>(`SELECT id, feed, nome, autore, immagine, tema, perche FROM suggeriti s
  WHERE audio IS NULL AND NOT nascosto AND NOT EXISTS (SELECT 1 FROM podcast p WHERE p.feed = s.feed) ORDER BY creato DESC, tema, id LIMIT 20`)

// Righe di circa mezzo minuto, con il secondo d'inizio quando la trascrizione lo riporta
export type Riga = { da: number | null; testo: string }
export function leggiTrascrizione(grezza: string): Riga[] {
  const pezzi: Riga[] = []
  const tempo = (t: string) => t.replace(",", ".").split(":").reduce((s, p) => s * 60 + Number(p), 0)
  if (/^\s*\{/.test(grezza)) {
    const d = JSON.parse(grezza) as { segments?: { startTime?: number; body?: string }[] }
    for (const s of d.segments ?? []) if (s.body) pezzi.push({ da: typeof s.startTime === "number" ? s.startTime : null, testo: pulisci(s.body) })
  } else if (/-->/.test(grezza)) {
    for (const blocco of grezza.replace(/\r/g, "").split(/\n\s*\n/)) {
      const m = blocco.match(/((?:\d+:)?\d{1,2}:\d{2}[.,]\d+)\s*-->[^\n]*\n([\s\S]+)/)
      if (m) pezzi.push({ da: tempo(m[1]), testo: pulisci(m[2]) })
    }
  } else for (const p of pulisci(grezza).match(/.{1,500}(?:\s|$)/g) ?? []) pezzi.push({ da: null, testo: p.trim() })
  const righe: Riga[] = []
  for (const p of pezzi) {
    const u = righe.at(-1)
    if (u && u.da !== null && p.da !== null && p.da - u.da < 30) u.testo += ` ${p.testo}`
    else righe.push({ ...p })
  }
  return righe.filter(r => r.testo)
}

export type Sintesi = { sintesi: string; passaggi: { da: number | null; testo: string }[] }
export async function riassumi(tipo: "episodi" | "suggeriti", id: number, riassunto = riassumiEpisodio): Promise<Sintesi> {
  const [e] = await q<{ titolo: string; trascrizione: string | null }>(`SELECT titolo, trascrizione FROM ${tipo === "episodi" ? "episodi" : "suggeriti"} WHERE id = $1`, [id])
  if (!e?.trascrizione) throw new Error("Questo episodio non ha una trascrizione")
  const [pronta] = await q<{ sintesi: Sintesi }>(`SELECT sintesi FROM ascolti WHERE trascrizione = $1`, [e.trascrizione])
  if (pronta) return pronta.sintesi
  const res = await fetch(e.trascrizione, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(20_000) }).catch(() => null)
  if (!res?.ok) throw new Error("La trascrizione non è raggiungibile")
  // Circa tre ore di parlato: oltre, si riassume solo la prima parte
  let spazio = 180_000
  const righe = leggiTrascrizione(await res.text()).filter(r => (spazio -= r.testo.length) > 0)
  if (!righe.length) throw new Error("La trascrizione è vuota")
  const r = await riassunto(e.titolo, righe.map(x => x.testo))
  const sintesi = { sintesi: r.sintesi, passaggi: r.passaggi.filter(p => righe[p.riga - 1]).map(p => ({ da: righe[p.riga - 1].da, testo: p.testo })) }
  await q(`INSERT INTO ascolti (trascrizione, sintesi) VALUES ($1, $2::jsonb) ON CONFLICT DO NOTHING`, [e.trascrizione, JSON.stringify(sintesi)])
  return sintesi
}
