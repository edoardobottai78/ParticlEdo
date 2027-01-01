import test from "node:test"
import assert from "node:assert/strict"
import { indirizzo, leggiFeed } from "../src/lib/feed.ts"
import { raggruppa, type Articolo } from "../src/lib/gruppi.ts"
import { testoPagina } from "../src/lib/pagina.ts"
import { paragrafi } from "../src/lib/formato.ts"

const adesso = new Date("2027-01-01T12:00:00Z")

test("legge RSS: CDATA, entità, firma, testo più lungo, parametri di tracciamento", () => {
  const [v] = leggiFeed(`<rss><channel><item><title><![CDATA[L&#39;accordo <b>c'è</b>]]></title><link>https://a.it/x?utm_source=rss&amp;id=2</link>
    <description>breve</description><content:encoded><![CDATA[<p>Testo molto più lungo</p>]]></content:encoded><dc:creator>Ada Rossi</dc:creator><pubDate>Fri, 01 Jan 2027 10:00:00 GMT</pubDate></item></channel></rss>`, adesso)
  assert.deepEqual(v, { url: "https://a.it/x?id=2", titolo: "L'accordo c'è", testo: "Testo molto più lungo", autore: "Ada Rossi", data: new Date("2027-01-01T10:00:00Z") })
})
test("legge Atom e corregge date future", () => {
  const [v] = leggiFeed(`<feed><entry><title type="html">Uno</title><link rel="self" href="https://a.it/s"/><link rel="alternate" href="https://a.it/1"/><author><name>Bo</name></author><published>2030-01-01T00:00:00Z</published><summary>s</summary></entry></feed>`, adesso)
  assert.equal(v.url, "https://a.it/1"); assert.equal(v.autore, "Bo"); assert.equal(+v.data, +adesso)
})
test("rifiuta indirizzi non web", () => { assert.equal(indirizzo("javascript:alert(1)"), null) })

const art = (id: number, fonte: string, titolo: string, ore = 0, vettore?: number[]): Articolo => ({ id, fonte, titolo, testo: "", data: new Date(+adesso - ore * 3600_000), vettore })
const riempi = Array.from({ length: 12 }, (_, i) => art(100 + i, "Z", `Argomento${i} diverso${i} qualunque${i}`))
const insieme = (g: ReturnType<typeof raggruppa>, a: number, b: number) => g.some(x => x.articoli.some(y => y.id === a) && x.articoli.some(y => y.id === b))

test("unisce lo stesso evento e separa gli altri", () => {
  const g = raggruppa([art(1, "ANSA", "Strage di migranti al largo della Tunisia"), art(2, "Il Giornale", "Strage di migranti al largo della Tunisia, 25 morti"), art(3, "ANSA", "Saldi al via il 5 gennaio"), ...riempi])
  assert.ok(insieme(g, 1, 2)); assert.ok(!insieme(g, 1, 3))
})
test("non unisce titoli simili lontani nel tempo", () => {
  assert.ok(!insieme(raggruppa([art(1, "A", "Terremoto in Turchia"), art(2, "B", "Terremoto in Turchia", 90), ...riempi]), 1, 2))
})
test("unisce lingue diverse con i vettori", () => {
  const g = raggruppa([art(1, "ANSA", "Valanga su un villaggio", 0, [1, 0, 0.1]), art(2, "NYT", "Deadly avalanche smothers village", 0, [1, 0.1, 0]), art(3, "BBC", "Energy bills rise", 0, [0, 1, 0])])
  assert.ok(insieme(g, 1, 2)); assert.ok(!insieme(g, 1, 3))
})
test("conserva l'id delle notizie già note", () => {
  const g = raggruppa([art(2, "B", "Strage di migranti in Tunisia")], [{ id: 7, articoli: [art(1, "A", "Strage di migranti in Tunisia"), ...riempi.slice(0, 0)] }])
  assert.equal(g.length, 1); assert.equal(g[0].id, 7)
})
test("dalla pagina: legge i paragrafi, non gli articoli a pagamento", () => {
  const p = `<p>${"Frase di prova abbastanza lunga. ".repeat(20)}</p>`
  assert.ok(testoPagina(`<nav><p>${"menu ".repeat(50)}</p></nav><article>${p}</article>`).startsWith("Frase"))
  assert.equal(testoPagina(`<script type="application/ld+json">{"isAccessibleForFree":"False"}</script><article>${p}</article>`), "")
  // Restano i paragrafi della pagina, non il blocco unico dei metadati
  assert.equal(testoPagina(`<script type="application/ld+json">{"articleBody":"${"Frase intera di prova. ".repeat(20)}"}</script><article>${p}${p}</article>`).includes("\n"), true)
  const blocco = Array(40).fill("Una frase di prova abbastanza lunga.").join(" ")
  assert.equal(paragrafi(blocco).length, 14)
  assert.equal(paragrafi(blocco).join(" "), blocco)
})
