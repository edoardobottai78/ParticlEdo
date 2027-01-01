// Rifà le analisi delle notizie recenti di almeno due testate, per esempio dopo una modifica alle istruzioni per Claude.
// Usa crediti e non passa dal tetto giornaliero. Ad app ferma e dopo aver copiato .dati:
// node --env-file=.env.local scripts/rianalizza.ts [massimo]
import { q } from "../src/lib/db.ts"
import { analizzaNotizia } from "../src/lib/raccolta.ts"

const massimo = Number(process.argv[2] ?? 5)
if (!Number.isInteger(massimo) || massimo < 1) { console.error("Il massimo deve essere un numero intero, almeno 1"); process.exit(1) }
const coda = await q<{ id: number }>(`SELECT notizia_id AS id FROM articoli WHERE notizia_id IS NOT NULL AND data > now() - interval '48 hours'
  GROUP BY notizia_id HAVING count(DISTINCT fonte_id) > 1 ORDER BY count(DISTINCT fonte_id) DESC, notizia_id LIMIT $1`, [massimo])
let errori = 0
for (let i = 0; i < coda.length; i += 5) {
  const gruppo = coda.slice(i, i + 5)
  const esiti = await Promise.allSettled(gruppo.map(n => analizzaNotizia(n.id)))
  esiti.forEach((e, k) => {
    if (e.status === "rejected") { errori++; return console.log(`[${gruppo[k].id}] ERRORE ${e.reason?.message ?? e.reason}`) }
    console.log(`[${gruppo[k].id}] ${e.value.titolo}\n  Per te: ${e.value.per_te || "-"}\n  Non coincidono: ${e.value.differenze.join(" | ") || "-"}`)
  })
  if (esiti.every(e => e.status === "rejected")) break
}
console.log(`\nNotizie: ${coda.length}, errori: ${errori}`)
process.exit(errori ? 1 : 0)
