// Legge i feed veri e stampa stato e raggruppamento, senza database né chiavi: npm run prova-feed
import { TESTATE } from "../src/lib/testate.ts"
import { scaricaFeed, type Voce } from "../src/lib/feed.ts"
import { traduci } from "../src/lib/ai.ts"
import { chiaveTitolo, raggruppa, type Articolo } from "../src/lib/gruppi.ts"

const articoli: Articolo[] = []
const visti = new Set<string>()
const limite = Date.now() - 48 * 3600_000
const esiti = await Promise.all(TESTATE.filter(t => !t.spenta).flatMap(t => t.feed.map(async ({ url }) => {
  try { return { t, url, voci: await scaricaFeed(url), errore: "" } }
  catch (e) { return { t, url, voci: [] as Voce[], errore: String((e as Error).message) } }
})))
for (const { t, url, voci, errore } of esiti) {
  const recenti = voci.filter(v => +v.data > limite)
  console.log(errore ? "NO" : "ok", t.nome.padEnd(20), errore || `${recenti.length} in 48 ore su ${voci.length}, con firma ${voci.filter(v => v.autore).length}`, url)
  for (const v of recenti) {
    const chiave = t.id + chiaveTitolo(v.titolo)
    if (visti.has(v.url) || visti.has(chiave)) continue
    visti.add(v.url).add(chiave); articoli.push({ id: articoli.length, fonte: t.nome, ...v }) }
}
if (process.argv.includes("--traduci")) {
  const inglesi = articoli.filter(a => TESTATE.find(t => t.nome === a.fonte)?.lingua === "en")
  const esito = await traduci(inglesi)
  inglesi.forEach((a, i) => { const [titolo, ...resto] = esito[i]?.split("\n") ?? [a.titolo, a.testo]; Object.assign(a, { titolo, testo: resto.join(" ") }) })
  console.log(`\n${esito.filter(Boolean).length} articoli tradotti su ${inglesi.length}`)
}
const gruppi = raggruppa(articoli).filter(g => g.articoli.length > 1).sort((a, b) => b.articoli.length - a.articoli.length)
console.log(`\n${articoli.length} articoli, ${gruppi.length} notizie con almeno 2 articoli`)
gruppi.forEach((g, i) => console.log(`\n#${i + 1}\n` + g.articoli.map(a => `  [${a.fonte}] ${a.titolo}`).join("\n")))
