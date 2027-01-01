import test from "node:test"
import assert from "node:assert/strict"
process.env.DATI_LOCALI = "memory://"
delete process.env.DATABASE_URL; delete process.env.ANTHROPIC_API_KEY
process.env.MAX_ANALISI_GIORNO = "2"
const { q, leggi } = await import("../src/lib/db.ts")
const { estraneo } = await import("../src/lib/db.ts")
const { raccogli, collega, analizzaNuove, decidiDubbi, articoloDaLeggere, sintetizzaArticolo } = await import("../src/lib/raccolta.ts")

const voce = (sito: string, n: number, titolo: string) => `<item><title>${titolo}</title><link>https://${sito}/${n}</link><description>${"testo ".repeat(300)}</description><pubDate>${new Date(Date.now() - 3600_000).toUTCString()}</pubDate></item>`
const feed: Record<string, string> = {}
globalThis.fetch = (async (u: string) => feed[u] ? new Response(`<rss><channel>${feed[u]}</channel></rss>`) : new Response("", { status: 503 })) as typeof fetch
const finta = (estranei: number[] = []) => async (a: { fonte: string }[]) => ({ titolo: "Titolo", sintesi: "S [1]", per_te: "", temi: [], punti_comuni: "", prospettive: a.map(x => ({ fonte: x.fonte, taglio: "t" })), differenze: [], estranei })

test("fonde solo le coppie dubbie confermate, anche a catena", async () => {
  const g = (id: number, fonte: string, titolo: string) => ({ id, articoli: [{ id, fonte, titolo, testo: "", data: new Date() }] })
  const gruppi = [g(1, "A", "Tregua violata presso Kharkiv lunedì mattina"), g(2, "B", "Kharkiv, accuse reciproche dopo colpi notturni"), g(3, "C", "Colpi notturni: inchiesta aperta dalla procura"), g(4, "D", "Saldi invernali")]
  let viste = 0
  const esito = await decidiDubbi(gruppi, async c => { viste = c.length; return c.map((_, i) => i) })
  assert.equal(viste, 2); assert.deepEqual(esito.map(x => x.articoli.length).sort(), [1, 3])
  assert.equal((await decidiDubbi([g(1, "A", "Uno"), g(2, "B", "Due")], async () => { throw new Error("nessuna coppia") })).length, 2)
})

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
  // Un articolo inglese entra nella notizia italiana grazie alla traduzione
  await q(`INSERT INTO fonti (id, nome, lingua, feed) VALUES ('en', 'en', 'en', '[{"url":"https://en/rss"}]')`)
  feed["https://en/rss"] = voce("en", 1, "Deadly avalanche buries village")
  await raccogli()
  await collega(async t => t.map(() => "Valanga travolge villaggio nel Kashmir\ntesto"))
  assert.equal((await q(`SELECT notizia_id FROM articoli WHERE fonte_id = 'en'`))[0].notizia_id, n.id)
  const [{ id: uno }] = await q<{ id: number }>(`SELECT id FROM articoli LIMIT 1`)
  const sintesi = async (a: { titolo: string }) => ({ sintesi: a.titolo, punti: [] })
  await q(`UPDATE articoli SET integrale = '', testo = 'breve' WHERE id = $1`, [uno])
  await assert.rejects(sintetizzaArticolo(uno, sintesi), /solo il sommario/)
  await q(`UPDATE articoli SET integrale = repeat('testo ', 200) WHERE id = $1`, [uno])
  await sintetizzaArticolo(uno, sintesi)
  assert.equal((await articoloDaLeggere(uno)).sintesi?.sintesi, (await articoloDaLeggere(uno)).titolo)
  assert.ok((await leggi("analisi_giorno"))?.endsWith(" 3"))
  assert.equal((await analizzaNuove(30, finta() as never)).analizzate, 0, "tetto raggiunto")
})

test("non scrive nel database di un'altra app", () => {
  assert.equal(estraneo([]), false)
  assert.equal(estraneo(["notes", "chunks"]), true)
  assert.equal(estraneo(["fonti", "impostazioni", "notizie"]), false)
})
