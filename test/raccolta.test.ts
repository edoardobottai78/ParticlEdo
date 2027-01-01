import test from "node:test"
import assert from "node:assert/strict"
process.env.DATI_LOCALI = "memory://"
delete process.env.DATABASE_URL; delete process.env.VOYAGE_API_KEY
process.env.MAX_ANALISI_GIORNO = "2"
const { q, leggi } = await import("../src/lib/db.ts")
const { raccogli, collega, analizzaNuove, unisci } = await import("../src/lib/raccolta.ts")

const voce = (sito: string, n: number, titolo: string) => `<item><title>${titolo}</title><link>https://${sito}/${n}</link><description>${"testo ".repeat(300)}</description><pubDate>${new Date(Date.now() - 3600_000).toUTCString()}</pubDate></item>`
const feed: Record<string, string> = {}
globalThis.fetch = (async (u: string) => feed[u] ? new Response(`<rss><channel>${feed[u]}</channel></rss>`) : new Response("", { status: 503 })) as typeof fetch
const finta = (estranei: number[] = []) => async (a: { fonte: string }[]) => ({ titolo: "Titolo", sintesi: "S [1]", per_te: "", temi: [], punti_comuni: "", prospettive: a.map(x => ({ fonte: x.fonte, taglio: "t" })), differenze: [], estranei })

test("raccoglie, raggruppa, analizza, toglie gli estranei e rispetta il tetto", async () => {
  await q(`DELETE FROM fonti`)
  for (const id of ["a", "b", "c", "rotta"]) await q(`INSERT INTO fonti (id, nome, lingua, feed) VALUES ($1, $1, 'it', $2::jsonb)`, [id, JSON.stringify([{ url: `https://${id}/rss` }])])
  const altri = (s: string) => Array.from({ length: 8 }, (_, i) => voce(s, 50 + i, `Tema${s}${i} vario${s}${i}`)).join("")
  feed["https://a/rss"] = voce("a", 1, "Valanga travolge villaggio nel Kashmir") + voce("a", 2, "Valanga travolge villaggio nel Kashmir!") + altri("a")
  feed["https://b/rss"] = voce("b", 1, "Valanga travolge un villaggio nel Kashmir, 40 morti") + altri("b")
  feed["https://c/rss"] = voce("c", 1, "Kashmir, valanga travolge villaggio: soccorsi") + altri("c")

  const r = await raccogli()
  assert.equal(r.nuovi, 27, "il titolo ripetuto dalla stessa testata si scarta")
  assert.deepEqual(r.avvisi, ["rotta: Il sito ha risposto 503"])
  assert.equal((await raccogli()).nuovi, 0)
  await collega()
  const [n] = await q(`SELECT notizia_id AS id, count(*)::int AS quanti FROM articoli GROUP BY 1 ORDER BY 2 DESC`)
  assert.equal(n.quanti, 3)

  assert.equal((await analizzaNuove(30, finta([3]) as never)).analizzate, 1)
  assert.equal((await q(`SELECT 1 FROM articoli WHERE notizia_id = $1`, [n.id])).length, 2)
  await collega()
  assert.equal((await q(`SELECT 1 FROM articoli WHERE notizia_id = $1`, [n.id])).length, 2, "l'estraneo non rientra")
  assert.equal((await analizzaNuove(30, finta() as never)).analizzate, 0, "senza novità non si paga di nuovo")

  // Con due soli articoli l'estraneo si separa e il confronto sparisce
  await q(`UPDATE notizie SET firma = NULL`)
  process.env.MAX_ANALISI_GIORNO = "3"
  await analizzaNuove(30, finta([2]) as never)
  assert.equal((await q(`SELECT analisi FROM notizie WHERE id = $1`, [n.id]))[0].analisi, null)
  assert.equal((await q(`SELECT 1 FROM articoli WHERE notizia_id = $1`, [n.id])).length, 1)
  await q(`UPDATE articoli SET notizia_id = $1, escluso = false WHERE titolo LIKE '%Kashmir%'`, [n.id])
  const guasta = (async () => { throw new Error("giù") }) as never
  assert.deepEqual(await analizzaNuove(30, guasta), { analizzate: 0, avvisi: ["giù", "Raggiunto il tetto di 3 analisi per oggi: le altre notizie arrivano domani"] })
  // Un feed con un tema lento si legge per due settimane
  const vecchio = `<item><title>Ricetta</title><link>https://cibo/1</link><pubDate>${new Date(Date.now() - 9 * 86400_000).toUTCString()}</pubDate></item>`
  feed["https://cibo/rss"] = vecchio; feed["https://gen/rss"] = vecchio.replace("cibo", "gen")
  await q(`INSERT INTO fonti (id, nome, lingua, feed) VALUES ('cibo', 'cibo', 'it', '[{"url":"https://cibo/rss","tema":"food"}]'), ('gen', 'gen', 'it', '[{"url":"https://gen/rss"}]')`)
  assert.equal((await raccogli()).nuovi, 1)
  assert.equal((await q(`SELECT tema FROM articoli WHERE fonte_id = 'cibo'`))[0].tema, "food")
  await collega()
  const due = await q<{ id: number; titolo: string }>(`SELECT n.id, min(a.titolo) AS titolo FROM notizie n JOIN articoli a ON a.notizia_id = n.id WHERE NOT a.escluso GROUP BY n.id HAVING count(*) = 1 ORDER BY n.id LIMIT 2`)
  const prima = (await q(`SELECT 1 FROM notizie`)).length
  const trova = async (titoli: string[]) => [[...due.map(d => titoli.indexOf(d.titolo) + 1), 9999]]
  assert.equal(await unisci(trova), 1)
  assert.equal((await q(`SELECT 1 FROM notizie`)).length, prima - 1)
  assert.equal((await q(`SELECT 1 FROM articoli WHERE notizia_id = $1`, [due[0].id])).length, 2)
  assert.equal(await unisci(async () => { throw new Error("non si richiama senza notizie nuove") }), 0)
  assert.ok((await leggi("analisi_giorno"))?.endsWith(" 3"))
  assert.equal((await analizzaNuove(30, finta() as never)).analizzate, 0, "tetto raggiunto")
})
