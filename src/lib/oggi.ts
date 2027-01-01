import { assegnaTemi, haClaude, scegliNotizie, scriviInBreve } from "./ai.ts"
import { leggi, q } from "./db.ts"
import { eTema, ID_TEMI, oreDaLeggere, TEMI, type Tema } from "./temi.ts"

// La pagina Oggi: poche notizie per tema, scelte una volta e fisse per la giornata.
// Le già lette restano al loro posto, le altre possono cedere il posto a notizie più importanti.
export const PER_TEMA = 3
const CANDIDATE = 40, ORE = 3600_000
export type Sezione = Tema | "primo"
export const SEZIONI: Sezione[] = ["primo", ...ID_TEMI]
export const nomeSezione = (s: Sezione) => s === "primo" ? "In primo piano" : TEMI[s].nome
export const giornoDi = (d = new Date()) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Rome" }).format(d)

type Riga = { id: number; notizia_id: number | null; fonte: string; lingua: string; titolo: string; tradotto: string | null; testo: string; tema: string | null; data: string; seguito: boolean
  analisi: { titolo: string; sintesi: string; temi?: string[] } | null; scartata: boolean | null; letta: string | null; giorno: string | null; creata: string | null }
export type Candidata = { notizia: number | null; articolo: number; sezione: Sezione; titolo: string; testo: string; testate: number; seguito: boolean; data: number; ultimi: string[] }

export function candidate(righe: Riga[], oggi: string, adesso = Date.now()): Candidata[] {
  const gruppi = new Map<string, Riga[]>()
  for (const r of righe) { const k = r.notizia_id ? `n${r.notizia_id}` : `a${r.id}`; gruppi.set(k, [...(gruppi.get(k) ?? []), r]) }
  const esito: Candidata[] = []
  for (const g of gruppi.values()) {
    const prima = g[0], data = Math.max(...g.map(r => +new Date(r.data))), testate = new Set(g.map(r => r.fonte)).size
    if (prima.scartata || prima.letta) continue
    // Già proposta in un altro giorno: torna solo se nel frattempo è cresciuta
    if (prima.giorno && prima.giorno !== oggi && g.filter(r => +new Date(r.data) > +new Date(prima.creata!)).length < 2) continue
    const conteggio = (t: string) => g.filter(r => r.tema === t).length
    const tema = prima.analisi?.temi ? prima.analisi.temi.find(eTema) : [...new Set(g.map(r => r.tema))].filter(eTema).sort((a, b) => conteggio(b) - conteggio(a))[0]
    if (!tema && testate < 2) continue
    if (data < adesso - oreDaLeggere(tema) * ORE) continue
    const ultimi = testate > 1 ? [...g].sort((a, b) => +new Date(b.data) - +new Date(a.data)).slice(0, 5).map(x => x.tradotto?.split("\n")[0] || x.titolo) : []
    const r = g.find(x => x.lingua === "it") ?? prima, [tradotto, ...resto] = r.tradotto?.split("\n") ?? []
    esito.push({ notizia: prima.notizia_id, articolo: r.id, sezione: tema ?? "primo", titolo: prima.analisi?.titolo ?? (tradotto || r.titolo),
      testo: prima.analisi?.sintesi.replace(/\s*\[[\d,\s]+\]/g, "") ?? (resto.join(" ") || r.testo), testate, seguito: g.some(x => x.seguito), data, ultimi })
  }
  return esito.sort((a, b) => Number(b.seguito) - Number(a.seguito) || b.testate - a.testate || b.data - a.data)
}

// Una volta per articolo: '' vuol dire controllato e senza tema
export async function dividiPerTema(assegna: typeof assegnaTemi | null = haClaude() ? assegnaTemi : null): Promise<string[]> {
  if (!assegna) return []
  const righe = await q<{ id: number; titolo: string; testo: string }>(`SELECT id, titolo, left(testo, 200) AS testo FROM articoli WHERE tema IS NULL AND data > now() - interval '48 hours' ORDER BY data DESC LIMIT 600`)
  const lotti = Array.from({ length: Math.ceil(righe.length / 100) }, (_, i) => righe.slice(i * 100, (i + 1) * 100)), avvisi = new Set<string>()
  await Promise.all(lotti.map(async lotto => {
    try {
      const temi = await assegna(lotto.map(r => `${r.titolo}. ${r.testo}`))
      await q(`UPDATE articoli a SET tema = x.tema FROM unnest($1::int[], $2::text[]) AS x(id, tema) WHERE a.id = x.id`, [lotto.map(r => r.id), lotto.map((_, i) => temi.get(i + 1) ?? "")])
    } catch (e) { avvisi.add(`Temi: ${String((e as Error).message).slice(0, 150)}`) }
  }))
  return [...avvisi]
}

export async function scegliOggi(scegli: typeof scegliNotizie | null = haClaude() ? scegliNotizie : null, scrivi: typeof scriviInBreve = scriviInBreve): Promise<string[]> {
  const oggi = giornoDi()
  const [righe, lette, scartate, profilo] = await Promise.all([
    q<Riga>(`SELECT a.id, a.notizia_id, f.nome AS fonte, f.lingua, a.titolo, a.tradotto, left(a.testo, 1200) AS testo, a.tema, a.data, n.analisi, n.scartata, n.letta, s.giorno, s.creata,
        f.seguita OR EXISTS (SELECT 1 FROM giornalisti g WHERE strpos(lower(a.autore), lower(g.nome)) > 0) AS seguito
      FROM articoli a JOIN fonti f ON f.id = a.fonte_id LEFT JOIN notizie n ON n.id = a.notizia_id LEFT JOIN scelte s ON s.notizia_id = n.id
      WHERE a.data > now() - interval '14 days' ORDER BY a.data, a.id`),
    q<{ tema: string; quante: number }>(`SELECT s.tema, count(*)::int AS quante FROM scelte s JOIN notizie n ON n.id = s.notizia_id WHERE s.giorno = $1 AND n.letta IS NOT NULL GROUP BY s.tema`, [oggi]),
    q<{ titolo: string }>(`SELECT titolo FROM notizie WHERE scartata ORDER BY aggiornata DESC LIMIT 20`),
    leggi("profilo"),
  ])
  const tutte = candidate(righe, oggi), avvisi = new Set<string>()
  const prese = new Set<number | null>(), inPrimoPiano: string[] = []
  const riempi = async (sezione: Sezione) => {
    const posti = PER_TEMA - (lette.find(l => l.tema === sezione)?.quante ?? 0)
    const voci = tutte.filter(c => sezione === "primo" ? c.testate > 1 : c.sezione === sezione && !prese.has(c.notizia)).slice(0, CANDIDATE)
    let scelte: number[] = []
    if (posti > 0 && voci.length) try {
      scelte = scegli ? await scegli(nomeSezione(sezione), posti, voci, scartate.map(s => s.titolo), profilo ?? "", inPrimoPiano) : voci.slice(0, posti).map((_, i) => i + 1)
      // Un posto in primo piano va al fatto senza tema più ripreso, che altrimenti non avrebbe una sezione
      const orfana = voci.findIndex(c => c.sezione === "primo" && c.testate > 2) + 1
      if (sezione === "primo" && posti === PER_TEMA && orfana && !scelte.some(n => voci[n - 1].sezione === "primo")) scelte = [...scelte.slice(0, PER_TEMA - 1), orfana]
    } catch (e) { avvisi.add(`Pagina Oggi, ${nomeSezione(sezione)}: ${String((e as Error).message).slice(0, 150)}`); return }
    const tenute: number[] = []
    await Promise.all(scelte.map(async (n, posto) => {
      const c = voci[n - 1]
      // Se la scrittura non riesce la notizia resta, con il titolo originale e senza riga
      const breve = scegli ? await scrivi(c).catch(e => { avvisi.add(`Pagina Oggi: ${String((e as Error).message).slice(0, 150)}`); return { titolo: c.titolo, riga: "" } }) : { titolo: c.titolo, riga: "" }
      if (!breve) return
      const { titolo, riga } = breve
      // Gli articoli vecchi dei temi lenti non hanno ancora una notizia
      if (!c.notizia) {
        c.notizia = (await q<{ id: number }>(`INSERT INTO notizie (titolo, aggiornata) VALUES ($1, $2) RETURNING id`, [titolo, new Date(c.data).toISOString()]))[0].id
        await q(`UPDATE articoli SET notizia_id = $1 WHERE id = $2`, [c.notizia, c.articolo])
      }
      tenute.push(c.notizia)
      await q(`INSERT INTO scelte (notizia_id, giorno, tema, posto, titolo, riga) VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT (notizia_id) DO UPDATE SET giorno = EXCLUDED.giorno, tema = EXCLUDED.tema, posto = EXCLUDED.posto, titolo = EXCLUDED.titolo, riga = EXCLUDED.riga, creata = now()`, [c.notizia, oggi, sezione, posto, titolo, riga])
    }))
    await q(`DELETE FROM scelte s USING notizie n WHERE n.id = s.notizia_id AND n.letta IS NULL AND s.giorno = $1 AND s.tema = $2 AND NOT s.notizia_id = ANY($3::int[])`, [oggi, sezione, tenute])
  }
  // Il primo piano sceglie fra tutti i temi, poi i temi si riempiono con il resto
  await riempi("primo")
  for (const r of await q<{ id: number; titolo: string }>(`SELECT notizia_id AS id, titolo FROM scelte WHERE giorno = $1 AND tema = 'primo'`, [oggi])) { prese.add(r.id); inPrimoPiano.push(r.titolo) }
  await Promise.all(ID_TEMI.map(riempi))
  return [...avvisi]
}

export type Scelta = { id: number; tema: Sezione; titolo: string; riga: string; letta: boolean; testate: string[]; data: string }
// Fino al primo aggiornamento della mattina resta la selezione del giorno prima
export async function selezione(): Promise<{ giorno: string | null; scelte: Scelta[] }> {
  const [{ giorno }] = await q<{ giorno: string | null }>(`SELECT max(giorno) AS giorno FROM scelte`)
  return { giorno, scelte: await q<Scelta>(`SELECT n.id, s.tema, s.titolo, s.riga, n.letta IS NOT NULL AS letta, array_agg(DISTINCT f.nome) AS testate, n.aggiornata AS data
    FROM scelte s JOIN notizie n ON n.id = s.notizia_id JOIN articoli a ON a.notizia_id = n.id JOIN fonti f ON f.id = a.fonte_id
    WHERE s.giorno = $1 AND NOT n.scartata GROUP BY n.id, s.notizia_id ORDER BY (n.letta IS NOT NULL) DESC, s.posto`, [giorno]) }
}
