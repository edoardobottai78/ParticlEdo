import test from "node:test"
import assert from "node:assert/strict"
import { inMiliardi, ripulisci, soloFatti, senzaTrilioni } from "../src/lib/ai.ts"

const d = (a: number, b: number, incompatibili: boolean) => ({ fatto: "Morti", a: { n: a, dato: "28" }, b: { n: b, dato: "40" }, spiegazione: "", incompatibili })
const base = { estranei: [], titolo: "T", sintesi: "S", temi: [], punti_comuni: "", prospettive: [] }

test("tiene solo contraddizioni vere fra testate diverse e legami diretti col profilo", () => {
  const r = ripulisci({ ...base, interesse: { diretto: false, per_te: "Non ti tocca" }, differenze: [d(1, 2, true), d(1, 2, false), d(1, 3, true), d(1, 9, true)] }, ["ANSA", "BBC", "ANSA"], "retail")
  assert.deepEqual(r.differenze, ["Morti: 28 [1], 40 [2]"]); assert.equal(r.per_te, "")
  const con = (profilo: string) => ripulisci({ ...base, interesse: { diretto: true, per_te: "Cambia X" }, differenze: [] }, [], profilo).per_te
  assert.equal(con("retail"), "Cambia X"); assert.equal(con(""), "")
})

test("i trilioni inglesi diventano miliardi", () => {
  assert.equal(senzaTrilioni("da 900 miliardi a 1,2 trilioni di dollari, poi 2 trilioni"), "da 900 miliardi a 1.200 miliardi di dollari, poi 2.000 miliardi")
  assert.equal(senzaTrilioni("circa 0.5 trilioni"), "circa 500 miliardi")
})

test("i trillion si convertono prima di arrivare al modello", () => {
  assert.equal(inMiliardi("$1.2tn vs $900bn, 2 trillion, £1.35trn, a $3-trillion plan"), "$1,200 billion vs $900bn, 2,000 billion, £1,350 billion, a $3,000-billion plan")
  assert.equal(inMiliardi("10 tnt, 5 tons, 1,2 miliardi"), "10 tnt, 5 tons, 1,2 miliardi")
})

test("le righe che parlano del testo si scartano", () => {
  for (const r of ["Secondo la voce, è così", "Il testo indica un calo", "L'articolo spiega come", "Un calo; il post invita a provare"]) assert.equal(soloFatti(r), "")
  for (const r of ["Il testo della legge cambia", "Lo scrive Il Post oggi", "Calano i prezzi"]) assert.equal(soloFatti(r), r)
})
