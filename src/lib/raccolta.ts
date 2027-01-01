import { q, leggi, scrivi } from "./db.ts"
import { ASSENTE, scaricaFeed } from "./feed.ts"
import { scaricaTesto } from "./pagina.ts"
import { chiaveTitolo, raggruppa, type Articolo, type Gruppo } from "./gruppi.ts"
import type { Feed } from "./testate.ts"
import { oreDaLeggere } from "./temi.ts"
import { analizza, doppioni, haClaude, vettori, STILE_BASE, type Analisi } from "./ai.ts"

type Fonte = { id: string; nome: string; feed: Feed[] }
export type Esito = { nuovi: number; notizie: number; analizzate: number; avvisi: string[] }

const ORE = 3600_000
const errore = (e: unknown) => String((e as Error)?.message ?? e).slice(0, 200)

export async function raccogli(): Promise<{ nuovi: number; avvisi: string[] }> {
  const fonti = await q<Fonte>(`SELECT id, nome, feed FROM fonti WHERE attiva`)
  let nuovi = 0
  const avvisi: string[] = []
  const letture = await Promise.all(fonti.flatMap(f => f.feed.map(async ({ url, tema }) => {
    try { return { f, url, tema, voci: await scaricaFeed(url).catch(e => { if (e.message !== ASSENTE) throw e; return scaricaFeed(url) }), errore: "" } }
    catch (e) { return { f, url, tema, voci: [], errore: errore(e) } }
  })))
  for (const { f, url, tema, voci, errore: problema } of letture) {
    const ore = oreDaLeggere(tema), recenti = voci.filter(v => +v.data > Date.now() - ore * ORE)
    if (problema) avvisi.push(`${f.nome}: ${problema}`)
    await q(`INSERT INTO letture (url, fonte_id, quando, ok, dettaglio) VALUES ($1, $2, now(), $3, $4)
      ON CONFLICT (url) DO UPDATE SET quando = now(), ok = EXCLUDED.ok, dettaglio = EXCLUDED.dettaglio`,
      [url, f.id, !problema, problema || `${recenti.length} articoli negli ultimi ${ore / 24} giorni`])
    for (const v of recenti) {
      const righe = await q(`INSERT INTO articoli (fonte_id, url, titolo, chiave, testo, autore, data, tema)
        SELECT $1::text, $2::text, $3::text, $4::text, $5::text, $6::text, $7::timestamptz, $8::text
        WHERE NOT EXISTS (SELECT 1 FROM articoli WHERE fonte_id = $1 AND chiave = $4 AND data > now() - interval '15 days')
        ON CONFLICT (url) DO NOTHING RETURNING id`,
        [f.id, v.url, v.titolo, chiaveTitolo(v.titolo), v.testo, v.autore, v.data.toISOString(), tema ?? null])
      nuovi += righe.length
    }
  }
  return { nuovi, avvisi }
}

type RigaArticolo = { id: number; notizia_id: number | null; fonte: string; titolo: string; testo: string; data: string; vettore: number[] | null }

export async function collega(): Promise<string[]> {
  const avvisi: string[] = []
  const righe = await q<RigaArticolo>(`SELECT a.id, a.notizia_id, f.nome AS fonte, a.titolo, a.testo, a.data, a.vettore
    FROM articoli a JOIN fonti f ON f.id = a.fonte_id WHERE a.data > now() - interval '4 days' AND NOT a.escluso ORDER BY a.data`)
  if (process.env.VOYAGE_API_KEY) {
    const senza = righe.filter(r => !r.vettore)
    try {
      const v = await vettori(senza.map(r => `${r.titolo}\n${r.testo.slice(0, 1000)}`))
      for (const [i, r] of senza.entries()) {
        r.vettore = v[i]
        await q(`UPDATE articoli SET vettore = $1::jsonb WHERE id = $2`, [JSON.stringify(v[i]), r.id])
      }
    } catch (e) { avvisi.push(`Raggruppamento fra lingue non disponibile: ${errore(e)}`) }
  }
  const articolo = (r: RigaArticolo): Articolo => ({ ...r, data: new Date(r.data) })
  const esistenti = new Map<number, Gruppo>()
  for (const r of righe) if (r.notizia_id) {
    const g = esistenti.get(r.notizia_id) ?? { id: r.notizia_id, articoli: [] }
    g.articoli.push(articolo(r)); esistenti.set(r.notizia_id, g)
  }
  const liberi = righe.filter(r => !r.notizia_id).map(articolo)
  const nuovi = new Set(liberi.map(a => a.id))
  for (const g of raggruppa(liberi, [...esistenti.values()])) {
    const aggiunti = g.articoli.filter(a => nuovi.has(a.id))
    if (!aggiunti.length) continue
    const ultima = new Date(Math.max(...g.articoli.map(a => +a.data))).toISOString()
    const id = g.id ?? (await q<{ id: number }>(`INSERT INTO notizie (titolo, aggiornata) VALUES ($1, $2) RETURNING id`, [g.articoli[0].titolo, ultima]))[0].id
    if (g.id) await q(`UPDATE notizie SET aggiornata = $1 WHERE id = $2`, [ultima, id])
    for (const a of aggiunti) await q(`UPDATE articoli SET notizia_id = $1 WHERE id = $2`, [id, a.id])
  }
  return avvisi
}

// Il confronto per parole non unisce italiano e inglese: lo fa Claude, leggendo solo i titoli
export async function unisci(trova = doppioni): Promise<number> {
  const notizie = await q<{ id: number; titolo: string; articoli: number; pronta: boolean }>(`SELECT n.id, min(a.titolo) AS titolo, count(*)::int AS articoli, n.analisi IS NOT NULL AS pronta
    FROM notizie n JOIN articoli a ON a.notizia_id = n.id WHERE n.aggiornata > now() - interval '48 hours'
    GROUP BY n.id HAVING NOT bool_or(a.escluso) ORDER BY n.id DESC LIMIT 800`)
  const ultima = notizie[0]?.id ?? 0
  if (notizie.length < 2 || ultima <= Number(await leggi("unione_fino_a"))) return 0
  let unite = 0
  const usate = new Set<number>()
  for (const numeri of await trova(notizie.map(n => n.titolo))) {
    const gruppo = [...new Set(numeri)].map(n => notizie[n - 1]).filter(n => n && !usate.has(n.id))
    if (gruppo.length < 2) continue
    gruppo.forEach(n => usate.add(n.id))
    const [resta, ...altre] = gruppo.sort((a, b) => Number(b.pronta) - Number(a.pronta) || b.articoli - a.articoli || a.id - b.id)
    for (const n of altre) {
      await q(`UPDATE articoli SET notizia_id = $1 WHERE notizia_id = $2`, [resta.id, n.id])
      await q(`UPDATE domande SET notizia_id = $1 WHERE notizia_id = $2`, [resta.id, n.id])
      await q(`UPDATE notizie SET aggiornata = greatest(aggiornata, (SELECT aggiornata FROM notizie WHERE id = $2)) WHERE id = $1`, [resta.id, n.id])
      await q(`DELETE FROM notizie WHERE id = $1`, [n.id])
      unite++
    }
  }
  await scrivi("unione_fino_a", String(ultima))
  return unite
}

type RigaTesto = { id: number; url: string; fonte: string; titolo: string; testo: string; integrale: string | null; data: string }

const SELEZIONE = `SELECT a.id, a.url, f.nome AS fonte, a.titolo, a.testo, a.integrale, a.data FROM articoli a JOIN fonti f ON f.id = a.fonte_id`

// integrale: null se non ancora cercato, vuoto se la pagina non lo permette
async function completa(r: RigaTesto) {
  if (r.integrale !== null) return
  r.integrale = r.testo.length > 1200 ? r.testo : await scaricaTesto(r.url).catch(() => "")
  await q(`UPDATE articoli SET integrale = $1 WHERE id = $2`, [r.integrale, r.id])
}

export async function articoloDaLeggere(id: number) {
  const [r] = await q<RigaTesto & { notizia_id: number | null }>(`${SELEZIONE.replace("a.data FROM", "a.data, a.notizia_id FROM")} WHERE a.id = $1`, [id])
  if (r) await completa(r)
  return r
}

// Gli articoli di una notizia, con il testo completo dove la pagina lo permette
export async function articoliConTesto(notizia: number) {
  const righe = await q<RigaTesto>(`${SELEZIONE} WHERE a.notizia_id = $1 ORDER BY a.data, a.id LIMIT 12`, [notizia])
  await Promise.all(righe.map(completa))
  return righe.map(r => ({ id: r.id, url: r.url, fonte: r.fonte, titolo: r.titolo, data: new Date(r.data), testo: r.integrale || r.testo }))
}

const oggi = () => new Date().toISOString().slice(0, 10)
async function analisiDiOggi() {
  const [giorno, n] = ((await leggi("analisi_giorno")) ?? "").split(" ")
  return giorno === oggi() ? Number(n) : 0
}

export async function analizzaNotizia(id: number, analizzatore = analizza): Promise<Analisi> {
  const articoli = await articoliConTesto(id)
  const analisi = await analizzatore(articoli, (await leggi("stile")) || STILE_BASE, (await leggi("profilo")) ?? "")
  // Un articolo fuori posto esce dalla notizia e ne apre una sua, senza rientrare al giro dopo
  const estranei = new Set(analisi.estranei.filter(n => n >= 1 && n <= articoli.length))
  if (estranei.size < articoli.length) for (const n of estranei) {
    const a = articoli[n - 1]
    const [nuova] = await q<{ id: number }>(`INSERT INTO notizie (titolo, aggiornata) VALUES ($1, $2) RETURNING id`, [a.titolo, a.data.toISOString()])
    await q(`UPDATE articoli SET notizia_id = $1, escluso = true WHERE id = $2`, [nuova.id, a.id])
  }
  const rimasti = articoli.filter((_, i) => !estranei.has(i + 1))
  if (estranei.size && rimasti.length && new Set(rimasti.map(a => a.fonte)).size < 2) {
    // Resta una sola testata: non c'è più niente da confrontare
    await q(`UPDATE notizie SET titolo = $1, analisi = NULL, firma = NULL WHERE id = $2`, [rimasti[0].titolo, id])
    return analisi
  }
  // I numeri [n] nei testi valgono per questo elenco: si salva insieme all'analisi
  const fonti = articoli.map(a => ({ url: a.url, fonte: a.fonte, titolo: a.titolo }))
  await q(`UPDATE notizie SET titolo = $1, analisi = $2::jsonb, firma = (SELECT string_agg(id::text, ',' ORDER BY id) FROM articoli WHERE notizia_id = $3) WHERE id = $3`,
    [analisi.titolo, JSON.stringify({ ...analisi, fonti }), id])
  return analisi
}

export async function analizzaNuove(massimo = 30, analizzatore = analizza) {
  const avvisi: string[] = []
  const tetto = Number(process.env.MAX_ANALISI_GIORNO) || 30
  let fatte = await analisiDiOggi(), analizzate = 0
  // Solo notizie di almeno due testate, cambiate dall'ultima analisi
  const coda = await q<{ id: number }>(`SELECT n.id FROM notizie n JOIN articoli a ON a.notizia_id = n.id
    WHERE n.aggiornata > now() - interval '36 hours' GROUP BY n.id
    HAVING count(DISTINCT a.fonte_id) > 1 AND n.firma IS DISTINCT FROM string_agg(a.id::text, ',' ORDER BY a.id)
    ORDER BY (n.analisi IS NULL) DESC, count(DISTINCT a.fonte_id) DESC, n.aggiornata DESC LIMIT $1`, [Math.max(0, Math.min(massimo, tetto - fatte))])
  for (let i = 0; i < coda.length; i += 5) {
    const gruppo = coda.slice(i, i + 5)
    // Il conteggio sale prima della chiamata: un errore non fa superare il tetto
    await scrivi("analisi_giorno", `${oggi()} ${(fatte += gruppo.length)}`)
    const esiti = await Promise.allSettled(gruppo.map(n => analizzaNotizia(n.id, analizzatore)))
    for (const e of esiti) if (e.status === "fulfilled") analizzate++; else avvisi.push(errore(e.reason))
    if (esiti.every(e => e.status === "rejected")) break
  }
  if (fatte >= tetto) avvisi.push(`Raggiunto il tetto di ${tetto} analisi per oggi: le altre notizie arrivano domani`)
  return { analizzate, avvisi: [...new Set(avvisi)] }
}

export async function aggiorna(): Promise<Esito> {
  const { nuovi, avvisi } = await raccogli()
  avvisi.push(...await collega())
  if (haClaude()) await unisci().catch(e => avvisi.push(errore(e)))
  const ai = haClaude() ? await analizzaNuove() : { analizzate: 0, avvisi: ["Manca ANTHROPIC_API_KEY: niente sintesi e confronto"] }
  // Restano un mese di notizie e tutte quelle su cui hai fatto domande
  await q(`DELETE FROM articoli a WHERE a.data < now() - interval '30 days' AND NOT EXISTS (SELECT 1 FROM domande d WHERE d.notizia_id = a.notizia_id)`)
  await q(`DELETE FROM notizie n WHERE NOT EXISTS (SELECT 1 FROM articoli a WHERE a.notizia_id = n.id)`)
  await scrivi("ultimo_aggiornamento", new Date().toISOString())
  const [{ n }] = await q<{ n: number }>(`SELECT count(*)::int AS n FROM (SELECT 1 FROM articoli WHERE notizia_id IS NOT NULL AND data > now() - interval '48 hours' GROUP BY notizia_id HAVING count(DISTINCT fonte_id) > 1) x`)
  return { nuovi, notizie: n, analizzate: ai.analizzate, avvisi: [...avvisi, ...ai.avvisi] }
}
