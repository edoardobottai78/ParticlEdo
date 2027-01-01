// Cerca subito i podcast da suggerire, senza aspettare Aggiorna. Fa una sola chiamata a Claude.
// Ad app ferma: node --env-file=.env.local scripts/prova-podcast.ts
import { q } from "../src/lib/db.ts"
import { daCercare } from "../src/lib/podcast.ts"
import { episodiSuggeriti, podcastSuggeriti, suggerisci } from "../src/lib/suggerimenti.ts"

await q(`DELETE FROM impostazioni WHERE chiave = 'suggeriti_giorno'`)
console.log("Avvisi:", await suggerisci())
for (const e of await episodiSuggeriti()) console.log(`\n${e.notizia}\n  ricerca: ${daCercare(e.notizia ?? "")}\n  [${e.podcast}] ${e.titolo}${e.trascrizione ? " (con trascrizione)" : ""}\n  ${e.perche}`)
console.log("\nDa scoprire:")
for (const p of await podcastSuggeriti()) console.log(`  ${p.tema}: ${p.nome} (${p.autore})`)
process.exit(0)
