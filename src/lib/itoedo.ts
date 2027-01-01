import { q } from "./db.ts"
import { testoReport, type Salvato } from "./report.ts"
import { eTema, TEMI } from "./temi.ts"

// Notizie e report diventano note di ItoEdo attraverso il suo server MCP, che chiede una chiave.
// Il testo è semplice perché ItoEdo non mostra il Markdown.
export const haItoedo = () => Boolean(process.env.ITOEDO_URL && process.env.ITOEDO_CHIAVE)
const base = () => process.env.ITOEDO_URL!.replace(/\/+$/, "")
export const linkNota = (nota: number) => process.env.ITOEDO_URL ? `${base()}/nota/${nota}` : null

type Nota = { title: string; body: string; tags: string[]; url?: string }

export async function creaNota(nota: Nota): Promise<{ id: number; nuova: boolean }> {
  if (!haItoedo()) throw new Error("Mancano ITOEDO_URL e ITOEDO_CHIAVE")
  if (!/^https:\/\/|^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(`${base()}/`)) throw new Error("ITOEDO_URL deve iniziare con https://")
  const res = await fetch(`${base()}/api/mcp`, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(45_000),
    headers: { Authorization: `Bearer ${process.env.ITOEDO_CHIAVE}`, "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "crea_nota", arguments: { ...nota, source: "import" } } }),
  }).catch(e => { throw new Error((e as Error).name === "TimeoutError" ? "ItoEdo non ha risposto in tempo: prima di riprovare controlla se la nota c'è già" : "ItoEdo non è raggiungibile") })
  if (res.status === 401) throw new Error("ItoEdo rifiuta la chiave: controlla ITOEDO_CHIAVE")
  if (!res.ok) throw new Error(`ItoEdo ha risposto ${res.status}`)
  const d = await res.json().catch(() => null) as { result?: { isError?: boolean; content?: { text?: string }[] } } | null
  let esito: { ok?: boolean; noteId?: unknown } = {}
  try { esito = JSON.parse(d?.result?.content?.[0]?.text ?? "") } catch { /* gli errori arrivano come testo semplice */ }
  const id = Number(esito.noteId)
  if (d?.result?.isError || !Number.isInteger(id) || id < 1) throw new Error("ItoEdo non ha salvato la nota")
  return { id, nuova: esito.ok === true }
}

// Torna false se ItoEdo aveva già una nota con lo stesso link
export async function salvaNotizia(id: number): Promise<boolean> {
  const [n] = await q<{ titolo: string; nota: number | null; analisi: { sintesi: string; per_te?: string; temi?: string[]; prospettive: { fonte: string; taglio: string }[]; differenze: string[]; fonti: { url: string; fonte: string; titolo: string }[] } | null }>(`SELECT titolo, nota, analisi FROM notizie WHERE id = $1`, [id])
  if (!n) throw new Error("Notizia non trovata")
  if (n.nota) return true
  const articoli = n.analisi?.fonti?.length ? n.analisi.fonti : await q<{ url: string; fonte: string; titolo: string }>(`SELECT a.url, a.titolo, f.nome AS fonte FROM articoli a JOIN fonti f ON f.id = a.fonte_id WHERE a.notizia_id = $1 ORDER BY a.data, a.id`, [id])
  if (!articoli.length) throw new Error("La notizia non ha articoli")
  const domande = await q<{ domanda: string; risposta: string }>(`SELECT domanda, risposta FROM domande WHERE notizia_id = $1 ORDER BY id`, [id])
  const a = n.analisi
  const singole = a ? [] : await q<{ sintesi: { sintesi: string; punti: string[] } }>(`SELECT sintesi FROM articoli WHERE notizia_id = $1 AND sintesi IS NOT NULL ORDER BY data, id`, [id])
  const body = [
    ...singole.map(({ sintesi: s }) => [s.sintesi, ...s.punti.map(p => `- ${p}`)].join("\n")),
    ...(a ? [a.sintesi] : []), ...(a?.per_te ? [`PER TE\n${a.per_te}`] : []),
    ...(a && a.prospettive.length > 1 ? [`COME LA RACCONTANO\n${a.prospettive.map(p => `- ${p.fonte}: ${p.taglio}`).join("\n")}`] : []),
    ...(a?.differenze.length ? [`DOVE NON COINCIDONO\n${a.differenze.map(d => `- ${d}`).join("\n")}`] : []),
    ...(domande.length ? [`DOMANDE\n${domande.map(d => `${d.domanda}\n${d.risposta}`).join("\n\n")}`] : []),
    `ARTICOLI\n${articoli.map((x, i) => `[${i + 1}] ${x.fonte}: ${x.titolo}\n${x.url}`).join("\n")}`,
  ].join("\n\n")
  const nota = await creaNota({ title: n.titolo, body, url: articoli[0].url, tags: ["particledo", ...(a?.temi ?? []).filter(eTema).map(t => TEMI[t].nome)] })
  await q(`UPDATE notizie SET nota = $1 WHERE id = $2`, [nota.id, id])
  return nota.nuova
}

export async function salvaReport(id: number): Promise<boolean> {
  const [r] = await q<{ titolo: string; nota: number | null; contenuto: Salvato }>(`SELECT titolo, nota, contenuto FROM report WHERE id = $1`, [id])
  if (!r) throw new Error("Report non trovato")
  if (r.nota) return true
  const nota = await creaNota({ title: r.titolo, body: testoReport(r.contenuto), tags: ["particledo", "report"] })
  await q(`UPDATE report SET nota = $1 WHERE id = $2`, [nota.id, id])
  return nota.nuova
}
