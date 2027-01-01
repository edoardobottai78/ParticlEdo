import test from "node:test"
import assert from "node:assert/strict"
process.env.DATI_LOCALI = "memory://"
delete process.env.DATABASE_URL
const { q } = await import("../src/lib/db.ts")
const { creaReport } = await import("../src/lib/report.ts")
const { creaNota, haItoedo, linkNota, salvaNotizia, salvaReport } = await import("../src/lib/itoedo.ts")

test("crea un report e salva notizie e report in ItoEdo", async () => {
  const analisi = (t: string) => JSON.stringify({ sintesi: `${t} [1]`, punti_comuni: "", temi: ["ai"], prospettive: [], differenze: [], fonti: [{ url: `https://x/${t}`, fonte: "ANSA", titolo: t }] })
  for (const t of ["Uno", "Due"]) {
    const [{ id }] = await q<{ id: number }>(`INSERT INTO notizie (titolo, aggiornata, analisi) VALUES ($1, now(), $2::jsonb) RETURNING id`, [t, analisi(t)])
    await q(`INSERT INTO articoli (fonte_id, notizia_id, url, titolo, chiave, testo, autore, data) VALUES ((SELECT min(id) FROM fonti), $1, $2, 't', $2, '', '', now())`, [id, `https://x/${t}`])
  }
  const id = await creaReport([2, 1], async n => { assert.deepEqual(n.map(x => [x.titolo, x.testo.trim()]), [["Due", "Due"], ["Uno", "Uno"]]); return { titolo: "R", panoramica: "P [1]", temi: [], punti: ["A"], implicazioni: "I" } })
  await assert.rejects(creaReport([1, 1]), /da 2 a 12/)

  assert.equal(haItoedo(), false); await assert.rejects(salvaNotizia(1), /Mancano/)
  process.env.ITOEDO_URL = "https://ito.it/"; process.env.ITOEDO_CHIAVE = "k"
  const inviate: { title: string; body: string; url?: string; tags: string[] }[] = []
  let esito: () => Response = () => Response.json({ result: { content: [{ text: JSON.stringify({ ok: true, noteId: 7 }) }] } })
  globalThis.fetch = (async (u: string, o: RequestInit) => {
    assert.equal(u, "https://ito.it/api/mcp"); assert.equal((o.headers as Record<string, string>).Authorization, "Bearer k")
    inviate.push(JSON.parse(String(o.body)).params.arguments); return esito()
  }) as typeof fetch
  assert.equal(await salvaNotizia(1), true); assert.equal(await salvaNotizia(1), true)
  assert.equal(inviate.length, 1, "già salvata: non si ripete")
  assert.equal(inviate[0].url, "https://x/Uno"); assert.deepEqual(inviate[0].tags, ["particledo", "AI & Tech"])
  assert.equal(linkNota(7), "https://ito.it/nota/7")
  esito = () => Response.json({ result: { content: [{ text: JSON.stringify({ ok: false, errore: "Link già salvato", noteId: 3 }) }] } })
  assert.equal(await salvaNotizia(2), false); assert.equal((await q(`SELECT nota FROM notizie WHERE id = 2`))[0].nota, 3)
  esito = () => Response.json({ result: { isError: true, content: [{ text: "errore" }] } })
  await assert.rejects(salvaReport(id), /non ha salvato/)
  esito = () => Response.json({ error: "Non autorizzato" }, { status: 401 })
  await assert.rejects(salvaReport(id), /rifiuta la chiave/)
  process.env.ITOEDO_URL = "http://altrove.it"
  await assert.rejects(creaNota({ title: "a", body: "b", tags: [] }), /https/)
})
