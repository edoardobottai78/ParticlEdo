import test from "node:test"
import assert from "node:assert/strict"
process.env.DATI_LOCALI = "memory://"
delete process.env.DATABASE_URL; delete process.env.ANTHROPIC_API_KEY
const { q } = await import("../src/lib/db.ts")
const { simili } = await import("../src/lib/gruppi.ts")
const { aggiornaPodcast, cercaEpisodi, cercaPodcast, daCercare, episodiSu, leggiPodcast, secondi, seguiPodcast } = await import("../src/lib/podcast.ts")

const ora = new Date().toUTCString()
const ep = (titolo: string, testo: string, data = ora, audio = "http://cdn.it/a.mp3?x=1&amp;utm_source=s") => `<item><title>${titolo}</title><description>${testo}</description><pubDate>${data}</pubDate><itunes:duration>1:02:03</itunes:duration><enclosure url="${audio}" type="audio/mpeg"/></item>`
const xml = (...e: string[]) => `<rss><channel><title>Mondo &amp; Co</title><language>it-IT</language><itunes:author>Ada</itunes:author><itunes:image href="https://img.it/c.jpg"/>${e.join("")}</channel></rss>`

test("legge feed e durate", () => {
  assert.deepEqual(["3723", "62:03", "1:02:03", "", "boh"].map(secondi), [3723, 3723, 3723, null, null])
  const p = leggiPodcast(xml(ep("Uno", "testo"), "<item><title>Senza audio</title></item>"))
  assert.equal(p.nome, "Mondo & Co"); assert.equal(p.immagine, "https://img.it/c.jpg"); assert.equal(p.episodi.length, 1)
  assert.equal(p.episodi[0].audio, "https://cdn.it/a.mp3?x=1&utm_source=s"); assert.equal(p.episodi[0].durata, 3723)
  assert.throws(() => leggiPodcast("<html></html>"), /non è il feed/)
  assert.equal(daCercare("Valanga in Kashmir, villaggio sepolto"), "Kashmir villaggio")
})

test("la notizia non si confonde col primo candidato", () => {
  const a = (id: number, titolo: string) => ({ id, fonte: "", titolo, testo: "", data: new Date() })
  assert.deepEqual(simili(a(0, "Valanga in Kashmir"), [a(0, "Ricette"), a(1, "Kashmir, la valanga")]), [1])
})

test("cerca, segue, aggiorna e collega alle notizie", async () => {
  const pod = { collectionName: "Mondo", artistName: "Ada", feedUrl: "https://pod.it/rss", artworkUrl100: "https://img.it/1.jpg" }
  let risposta: unknown[] = [pod, { collectionName: "Senza feed" }], feed = xml(ep("Valanga in Kashmir, cosa sappiamo", "Il villaggio sepolto"), ep("Ricette", "La carbonara"), ep("Vecchio", "x", "Mon, 06 Jan 2020 10:00:00 GMT")), giu = false
  globalThis.fetch = (async (u: string) => u.startsWith("https://itunes") ? Response.json({ results: risposta }) : giu ? new Response("", { status: 500 }) : new Response(feed)) as typeof fetch
  assert.deepEqual((await cercaPodcast("x")).map(p => p.nome), ["Mondo"])
  risposta = [{ ...pod, trackName: "E1", episodeUrl: "https://cdn/1.mp3", releaseDate: "2026-12-30T10:00:00Z", trackTimeMillis: 60000, description: "d" }]
  assert.equal((await cercaEpisodi("x"))[0].durata, 60)
  await seguiPodcast("https://pod.it/rss"); await seguiPodcast("https://pod.it/rss")
  assert.equal((await q(`SELECT 1 FROM podcast`)).length, 1); assert.equal((await q(`SELECT 1 FROM episodi`)).length, 2)
  feed = xml(ep("Nuovo", "n"), ep("Ricette", "La carbonara"))
  assert.deepEqual(await aggiornaPodcast(), []); assert.equal((await q(`SELECT 1 FROM episodi`)).length, 3)
  giu = true; assert.deepEqual(await aggiornaPodcast(), ["Mondo & Co: Il podcast ha risposto 500"])
  assert.deepEqual((await episodiSu({ titolo: "Valanga sul villaggio in Kashmir", testo: "", data: new Date() })).map(e => e.titolo), ["Valanga in Kashmir, cosa sappiamo"])
  await assert.rejects(seguiPodcast("file:///etc/passwd"), /https/)
})

test("suggerisce episodi e podcast una volta al giorno e riassume dalla trascrizione", async () => {
  const { episodiSuggeriti, leggiTrascrizione, podcastSuggeriti, riassumi, suggerisci } = await import("../src/lib/suggerimenti.ts")
  const { ID_TEMI } = await import("../src/lib/temi.ts")
  await q(`DELETE FROM podcast`)
  const [{ id }] = await q<{ id: number }>(`INSERT INTO notizie (titolo, aggiornata, analisi) VALUES ('Valanga sepolge villaggio in Kashmir', now(), '{"sintesi":"Valanga nel Kashmir"}') RETURNING id`)
  const [f] = await q(`SELECT id FROM fonti LIMIT 1`)
  await q(`INSERT INTO articoli (fonte_id, notizia_id, url, titolo, chiave, testo, autore, data) VALUES ($1, $2, 'https://x/1', 't', 't', '', '', now() - interval '1 hour')`, [f.id, id])
  const vtt = "WEBVTT\n\n00:00:01.000 --> 00:00:04.000\n<v Ada>Ciao\n\n00:00:05.000 --> 00:00:09.000\na tutti\n\n00:01:00.000 --> 00:01:04.000\nLa valanga"
  const feed = xml(ep("Kashmir sotto la valanga", "d").replace("</item>", '<podcast:transcript url="https://t.it/a.srt" type="application/srt"/><podcast:transcript url="https://t.it/a.vtt" type="text/vtt"/></item>'))
  let ricerche = 0
  const pod = (n: string, data: string) => ({ collectionName: n, artistName: "A", feedUrl: `https://${n}.it/rss`, releaseDate: data })
  globalThis.fetch = (async (u: string) => {
    if (!u.startsWith("https://itunes")) return new Response(u.includes("t.it") ? vtt : feed)
    ricerche++
    return Response.json({ results: u.includes("podcastEpisode") ? [{ ...pod("mondo", new Date().toISOString()), trackName: "Kashmir sotto la valanga", description: "Valanga", episodeUrl: "https://cdn/k.mp3" }, { ...pod("altro", new Date().toISOString()), trackName: "Ricette", episodeUrl: "https://cdn/r.mp3" }, { ...pod("breve", new Date().toISOString()), trackName: "Valanga in Kashmir", trackTimeMillis: 60000, episodeUrl: "https://cdn/b.mp3" }, { ...pod("prima", new Date(Date.now() - 3 * 86400_000).toISOString()), trackName: "Valanga in Kashmir", episodeUrl: "https://cdn/v.mp3" }] : [pod("vivo", new Date().toISOString()), pod("fermo", "2021-01-01T00:00:00Z")] })
  }) as typeof fetch
  const ai = {
    paroleDaCercare: async () => [{ n: 1, it: "valanga Kashmir", en: "Kashmir avalanche" }],
    scegliEpisodi: async (c: unknown[]) => { assert.equal(c.length, 1, "fuori i brevi, i vecchi e quelli su altro"); return [{ n: 1, perche: "" }] },
    descriviEpisodi: async () => [{ n: 1, perche: "Spiega" }],
    scegliPodcast: async (c: { nome: string }[]) => { assert.deepEqual(c.map(x => x.nome), ["vivo"]); return [{ n: 1, perche: "Racconta" }] },
  }
  assert.deepEqual(await suggerisci(ai), [])
  const temi = ID_TEMI.filter((_, i) => i % 3 === Math.floor(Date.now() / 86400_000) % 3).length
  assert.equal(ricerche, 2 + temi * 2)
  const [s] = await episodiSuggeriti(id)
  assert.equal(s.perche, "Spiega"); assert.equal(s.trascrizione, "https://t.it/a.vtt")
  assert.deepEqual((await podcastSuggeriti()).map(p => p.nome), ["vivo"])
  await suggerisci(null); assert.equal(ricerche, 2 + temi * 2, "una volta al giorno")
  assert.deepEqual(leggiTrascrizione(vtt), [{ da: 1, testo: "Ciao a tutti" }, { da: 60, testo: "La valanga" }])
  assert.deepEqual(leggiTrascrizione('{"segments":[{"startTime":3,"body":"Uno"}]}'), [{ da: 3, testo: "Uno" }])
  const finto = async () => ({ sintesi: "S", passaggi: [{ riga: 2, testo: "P" }, { riga: 9, testo: "inventato" }] })
  assert.deepEqual(await riassumi("suggeriti", s.id, finto), { sintesi: "S", passaggi: [{ da: 60, testo: "P" }] })
  await riassumi("suggeriti", s.id, async () => { throw new Error("già pronta") })
})
