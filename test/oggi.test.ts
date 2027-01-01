import test from "node:test"
import assert from "node:assert/strict"
process.env.DATI_LOCALI = "memory://"
delete process.env.DATABASE_URL
const { q } = await import("../src/lib/db.ts")
const { dividiPerTema, scegliOggi, selezione } = await import("../src/lib/oggi.ts")

const visti: Record<string, string[]> = {}
let primo: string[] = []
const finta = (async (tema: string, massimo: number, voci: { titolo: string }[], _s: string[], _p: string, inPrimoPiano: string[]) => {
  if (tema === "Geopolitica") primo = [...inPrimoPiano]
  visti[tema] = voci.map(v => v.titolo)
  return voci.slice(0, massimo).map((_, i) => i + 1)
}) as never
const breve = async (v: { titolo: string }) => ({ titolo: `IT ${v.titolo}`, riga: `riga di ${v.titolo}` })

test("sceglie fino a 3 notizie per tema, tiene le lette e non ripropone quelle viste", async () => {
  await q(`DELETE FROM fonti`)
  for (const [id, lingua] of [["a", "it"], ["b", "it"], ["en", "en"]]) await q(`INSERT INTO fonti (id, nome, lingua, feed) VALUES ($1, $1, $2, '[]')`, [id, lingua])
  let n = 0
  const articolo = async (fonte: string, titolo: string, tema: string | null, ore: number, notizia: number | null) =>
    q(`INSERT INTO articoli (fonte_id, url, titolo, chiave, testo, autore, tema, data, notizia_id) VALUES ($1, $2, $3, $2, 'testo', '', $4, $5, $6)`, [fonte, `https://x/${++n}`, titolo, tema, new Date(Date.now() - ore * 3600_000).toISOString(), notizia])
  const notizia = async (t: string) => (await q(`INSERT INTO notizie (titolo, aggiornata) VALUES ($1, now()) RETURNING id`, [t]))[0].id as number
  for (let i = 1; i <= 5; i++) await articolo("a", `Geo ${i}`, "geopolitica", i, await notizia(`Geo ${i}`))
  const doppia = await notizia("Doppia"); await articolo("a", "Doppia", "geopolitica", 20, doppia); await articolo("b", "Doppia", null, 20, doppia)
  const cronaca = await notizia("Cronaca"); await articolo("a", "Cronaca", null, 2, cronaca); await articolo("b", "Cronaca", null, 2, cronaca)
  await articolo("a", "Generica", null, 2, await notizia("Generica"))
  await articolo("a", "Vecchia", "geopolitica", 60, await notizia("Vecchia"))
  await articolo("en", "Recipe", "food", 24 * 9, null)

  assert.deepEqual(await scegliOggi(finta, breve), [])
  assert.deepEqual(visti, { "In primo piano": ["Cronaca", "Doppia"], Geopolitica: ["Geo 1", "Geo 2", "Geo 3", "Geo 4", "Geo 5"], "Food & Bev": ["Recipe"] })
  const prima = await selezione(), di = (t: string, s = prima) => s.scelte.filter(x => x.tema === t).map(x => x.titolo)
  assert.deepEqual(di("primo"), ["IT Cronaca", "IT Doppia"], "il primo piano sceglie fra tutti i temi")
  assert.deepEqual(di("geopolitica"), ["IT Geo 1", "IT Geo 2", "IT Geo 3"], "senza ripetere quelle in primo piano")
  assert.deepEqual(di("food"), ["IT Recipe"], "il titolo inglese si mostra in italiano e l'articolo riceve una notizia")

  assert.ok(prima.scelte.every(x => x.titolo === `IT ${x.riga.slice(8)}`), "titolo e riga sono della stessa notizia")
  for (const x of prima.scelte) assert.ok((await q(`SELECT 1 FROM articoli WHERE notizia_id = $1 AND titolo = $2`, [x.id, x.riga.slice(8)])).length, "e portano alla notizia giusta")

  assert.deepEqual(primo.sort(), ["IT Cronaca", "IT Doppia"], "ogni tema sa cosa c'è in primo piano")

  // Una letta resta, una scartata sparisce e libera il posto
  await q(`UPDATE notizie SET letta = now() WHERE id = $1`, [doppia])
  await q(`UPDATE notizie SET scartata = true WHERE titolo = 'Geo 1'`)
  await q(`UPDATE notizie SET letta = now() WHERE titolo = 'Geo 2'`)
  await scegliOggi(finta, breve)
  assert.deepEqual(di("geopolitica", await selezione()), ["IT Geo 2", "IT Geo 3", "IT Geo 4"])

  // Se Claude non risponde la selezione resta com'era
  assert.equal((await scegliOggi((async () => { throw new Error("giù") }) as never, breve)).length > 0, true)
  assert.deepEqual(di("geopolitica", await selezione()), ["IT Geo 2", "IT Geo 3", "IT Geo 4"])

  // Il giorno dopo non tornano, salvo quelle cresciute
  await q(`UPDATE scelte SET giorno = '2000-01-01', creata = now() - interval '30 minutes'`)
  const [{ id: geo3 }] = await q(`SELECT id FROM notizie WHERE titolo = 'Geo 3'`)
  await articolo("b", "Geo 3 bis", "geopolitica", 0.1, geo3); await articolo("en", "Geo 3 ter", "geopolitica", 0.1, geo3)
  await scegliOggi(finta, breve)
  assert.deepEqual(visti["In primo piano"], ["Geo 3"])
  assert.deepEqual(visti.Geopolitica, ["Geo 5"])

  // Una voce senza notizia non si pubblica
  await scegliOggi(finta, async v => v.titolo === "Geo 5" ? null : breve(v))
  assert.deepEqual(di("geopolitica", await selezione()), [])

  // Gli articoli senza tema si controllano una volta sola
  await dividiPerTema((async (v: string[]) => new Map(v.flatMap((t, i) => t.startsWith("Generica") ? [[i + 1, "finanza"]] : []))) as never)
  assert.deepEqual((await q(`SELECT tema FROM articoli WHERE titolo IN ('Generica', 'Cronaca') ORDER BY titolo`)).map(r => r.tema), ["", "", "finanza"])
  await dividiPerTema((async () => { throw new Error("non deve richiamare") }) as never).then(a => assert.deepEqual(a, []))
})
