// Scioglie i gruppi attuali: al prossimo Aggiorna le notizie si riformano con le regole nuove.
// Restano articoli, traduzioni, impostazioni e le notizie su cui hai fatto domande.
// Da usare ad app ferma e dopo aver copiato .dati: node --env-file=.env.local scripts/rifai-gruppi.ts
import { q } from "../src/lib/db.ts"

const senzaDomande = "NOT EXISTS (SELECT 1 FROM domande d WHERE d.notizia_id = notizie.id)"
await q(`UPDATE articoli SET escluso = false WHERE notizia_id IN (SELECT id FROM notizie WHERE ${senzaDomande})`)
const sciolte = await q(`DELETE FROM notizie WHERE ${senzaDomande} RETURNING id`)
const [{ n }] = await q<{ n: number }>(`SELECT count(*)::int AS n FROM notizie`)
console.log(`Notizie sciolte: ${sciolte.length}. Conservate perché hanno domande: ${n}`)
process.exit(0)
