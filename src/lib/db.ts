import { neon } from "@neondatabase/serverless"
import { TESTATE } from "./testate.ts"

type Riga = Record<string, any>
type Esegui = (sql: string, parametri?: unknown[]) => Promise<Riga[]>

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS fonti (id text PRIMARY KEY, nome text NOT NULL, lingua text NOT NULL, feed jsonb NOT NULL, posizione int, attiva boolean NOT NULL DEFAULT true, seguita boolean NOT NULL DEFAULT false)`,
  `CREATE TABLE IF NOT EXISTS letture (url text PRIMARY KEY, fonte_id text NOT NULL REFERENCES fonti(id) ON DELETE CASCADE, quando timestamptz NOT NULL, ok boolean NOT NULL, dettaglio text NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS notizie (id serial PRIMARY KEY, titolo text NOT NULL, aggiornata timestamptz NOT NULL, analisi jsonb, firma text)`,
  `CREATE TABLE IF NOT EXISTS articoli (id serial PRIMARY KEY, fonte_id text NOT NULL REFERENCES fonti(id) ON DELETE CASCADE, notizia_id int REFERENCES notizie(id) ON DELETE SET NULL, url text NOT NULL UNIQUE, titolo text NOT NULL, chiave text NOT NULL, testo text NOT NULL, integrale text, tema text, autore text NOT NULL, data timestamptz NOT NULL, tradotto text, escluso boolean NOT NULL DEFAULT false)`,
  `ALTER TABLE articoli ADD COLUMN IF NOT EXISTS tradotto text`,
  `CREATE INDEX IF NOT EXISTS articoli_data ON articoli (data DESC)`,
  `CREATE INDEX IF NOT EXISTS articoli_notizia ON articoli (notizia_id)`,
  `CREATE TABLE IF NOT EXISTS giornalisti (nome text PRIMARY KEY)`,
  `CREATE TABLE IF NOT EXISTS impostazioni (chiave text PRIMARY KEY, valore text NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS domande (id serial PRIMARY KEY, notizia_id int NOT NULL REFERENCES notizie(id) ON DELETE CASCADE, domanda text NOT NULL, risposta text NOT NULL, quando timestamptz NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS podcast (id serial PRIMARY KEY, feed text NOT NULL UNIQUE, nome text NOT NULL, autore text NOT NULL, immagine text)`,
  `CREATE TABLE IF NOT EXISTS episodi (id serial PRIMARY KEY, podcast_id int NOT NULL REFERENCES podcast(id) ON DELETE CASCADE, titolo text NOT NULL, testo text NOT NULL, audio text NOT NULL, pagina text, durata int, data timestamptz NOT NULL, trascrizione text, UNIQUE (podcast_id, titolo, data))`,
  // chiave: l'audio per un episodio, il feed per un podcast. Nascosto: non mi interessa, non si ripropone
  `CREATE TABLE IF NOT EXISTS suggeriti (id serial PRIMARY KEY, chiave text NOT NULL UNIQUE, feed text NOT NULL, nome text NOT NULL, autore text NOT NULL, immagine text, tema text, notizia_id int REFERENCES notizie(id) ON DELETE SET NULL, perche text NOT NULL DEFAULT '', titolo text, testo text, audio text, pagina text, durata int, data timestamptz, trascrizione text, nascosto boolean NOT NULL DEFAULT false, creato timestamptz NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS report (id serial PRIMARY KEY, titolo text NOT NULL, contenuto jsonb NOT NULL, nota int, creato timestamptz NOT NULL DEFAULT now())`,
  `ALTER TABLE articoli ADD COLUMN IF NOT EXISTS sintesi jsonb`,
  // scelte: la pagina Oggi. creata dice se una notizia già proposta è cresciuta dopo
  `ALTER TABLE notizie ADD COLUMN IF NOT EXISTS scartata boolean NOT NULL DEFAULT false`,
  `ALTER TABLE notizie ADD COLUMN IF NOT EXISTS letta timestamptz`,
  `CREATE TABLE IF NOT EXISTS scelte (notizia_id int PRIMARY KEY REFERENCES notizie(id) ON DELETE CASCADE, giorno text NOT NULL, tema text NOT NULL, posto int NOT NULL, titolo text NOT NULL, riga text NOT NULL, creata timestamptz NOT NULL DEFAULT now())`,
  // nota: il numero della nota in ItoEdo, quando è stata salvata
  `ALTER TABLE notizie ADD COLUMN IF NOT EXISTS nota int`,
  `CREATE TABLE IF NOT EXISTS ascolti (trascrizione text PRIMARY KEY, sintesi jsonb NOT NULL)`,
]

async function apri(): Promise<Esegui> {
  const url = process.env.DATABASE_URL
  let esegui: Esegui
  if (url) {
    const sql = neon(url)
    esegui = async (q, p = []) => (await sql.query(q, p)) as Riga[]
  } else {
    if (process.env.VERCEL) throw new Error("Manca DATABASE_URL: online serve un database Postgres")
    const { PGlite } = await import("@electric-sql/pglite")
    const locale = new PGlite(process.env.DATI_LOCALI || ".dati")
    esegui = async (q, p = []) => (await locale.query(q, p)).rows as Riga[]
  }
  const tabelle = (await esegui(`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`)).map(r => r.table_name as string)
  if (estraneo(tabelle)) throw new Error("DATABASE_URL punta al database di un'altra app: ParticlEdo non ci scrive. Serve un database nuovo")
  for (const s of SCHEMA) await esegui(s)
  for (const t of TESTATE)
    await esegui(`INSERT INTO fonti (id, nome, lingua, feed, attiva) VALUES ($1, $2, $3, $4::jsonb, $5) ON CONFLICT (id) DO NOTHING`, [t.id, t.nome, t.lingua, JSON.stringify(t.feed), !t.spenta])
  return esegui
}

// Un database con tabelle di altri e senza le nostre non si tocca
export const estraneo = (tabelle: string[]) => tabelle.length > 0 && !(tabelle.includes("fonti") && tabelle.includes("impostazioni"))

// Una sola connessione anche quando Next ricarica i moduli in sviluppo
const globale = globalThis as unknown as { particledo?: Promise<Esegui> }
export async function q<T = Riga>(sql: string, parametri: unknown[] = []): Promise<T[]> {
  globale.particledo ??= apri().catch(e => { globale.particledo = undefined; throw e })
  return (await (await globale.particledo)(sql, parametri)) as T[]
}

export async function leggi(chiave: string) {
  return (await q<{ valore: string }>(`SELECT valore FROM impostazioni WHERE chiave = $1`, [chiave]))[0]?.valore ?? null
}
export async function scrivi(chiave: string, valore: string) {
  await q(`INSERT INTO impostazioni (chiave, valore) VALUES ($1, $2) ON CONFLICT (chiave) DO UPDATE SET valore = EXCLUDED.valore`, [chiave, valore])
}
