import { scriviReport, type Report } from "./ai.ts"
import { leggi, q } from "./db.ts"

export type Salvato = Report & { notizie: { id: number; titolo: string; url: string }[] }

// Da 2 a 12 notizie già analizzate. Ogni [n] rimanda a una notizia, conservata col suo link.
export async function creaReport(scelte: number[], scrittore = scriviReport): Promise<number> {
  const ids = [...new Set(scelte)].filter(Number.isInteger)
  if (ids.length < 2 || ids.length > 12) throw new Error("Scegli da 2 a 12 notizie")
  const notizie = await q<{ id: number; titolo: string; url: string; analisi: { sintesi: string; punti_comuni: string; differenze: string[] } }>(`SELECT n.id, n.titolo, n.analisi, (SELECT url FROM articoli a WHERE a.notizia_id = n.id ORDER BY a.data, a.id LIMIT 1) AS url
    FROM notizie n WHERE n.id = ANY($1::int[]) AND n.analisi IS NOT NULL ORDER BY array_position($1::int[], n.id)`, [ids])
  if (notizie.length < 2) throw new Error("Servono almeno 2 notizie già analizzate")
  // I [n] delle singole analisi indicano gli articoli: qui confonderebbero
  const senza = (s: string) => s.replace(/\s*\[\d+(?:\s*,\s*\d+)*\]/g, "")
  const r = await scrittore(notizie.map(n => ({ titolo: n.titolo, testo: [n.analisi.sintesi, n.analisi.punti_comuni, ...n.analisi.differenze].map(senza).join("\n") })), (await leggi("profilo")) ?? "")
  const contenuto: Salvato = { ...r, notizie: notizie.map(({ id, titolo, url }) => ({ id, titolo, url })) }
  return (await q<{ id: number }>(`INSERT INTO report (titolo, contenuto) VALUES ($1, $2::jsonb) RETURNING id`, [r.titolo, JSON.stringify(contenuto)]))[0].id
}

export const testoReport = (r: Salvato) => [
  r.panoramica,
  ...(r.temi.length ? [`TEMI\n${r.temi.map(t => `- ${t}`).join("\n")}`] : []),
  `PUNTI CHIAVE\n${r.punti.map(t => `- ${t}`).join("\n")}`,
  `IMPLICAZIONI\n${r.implicazioni}`,
  `NOTIZIE\n${r.notizie.map((n, i) => `[${i + 1}] ${n.titolo}\n${n.url}`).join("\n")}`,
].join("\n\n")
