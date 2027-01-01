import test from "node:test"
import assert from "node:assert/strict"
import { ripulisci, senzaTrilioni } from "../src/lib/ai.ts"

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
