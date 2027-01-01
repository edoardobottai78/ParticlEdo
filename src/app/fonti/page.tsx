import type { Metadata } from "next"
import { aggiornaFonte, aggiungiFonte, segui } from "@/app/azioni"
import { q } from "@/lib/db"
import { POSIZIONI, quando } from "@/lib/formato"
import { ID_TEMI, TEMI } from "@/lib/temi"
import type { Feed } from "@/lib/testate"

export const metadata: Metadata = { title: "Fonti" }
export const dynamic = "force-dynamic"
type Fonte = { id: string; nome: string; lingua: string; posizione: number | null; attiva: boolean; seguita: boolean; feed: Feed[] }

export default async function Fonti({ searchParams }: { searchParams: Promise<{ errore?: string }> }) {
  const { errore } = await searchParams
  const [fonti, letture] = await Promise.all([
    q<Fonte>(`SELECT id, nome, lingua, posizione, attiva, seguita, feed FROM fonti ORDER BY attiva DESC, lingua DESC, nome`),
    q<{ url: string; fonte_id: string; quando: string; ok: boolean; dettaglio: string }>(`SELECT * FROM letture ORDER BY url`),
  ])
  return <>
    <h1>Fonti</h1><p>La posizione politica è una tua valutazione: serve solo a ordinare il confronto fra testate.</p>
    <ul className="fonti">{fonti.map(f => {
      const sue = letture.filter(l => l.fonte_id === f.id), rotte = sue.filter(l => !l.ok)
      return <li key={f.id} className={f.attiva ? "" : "spenta"}>
        <div><h2>{f.nome}</h2><p className="tenue">{[...new Set(f.feed.map(x => x.tema ? TEMI[x.tema].nome : "Generalista"))].join(", ")}</p><p className={rotte.length ? "problema" : "tenue"}>{!sue.length ? "Mai letta" : rotte.length ? `${rotte.length} feed su ${sue.length} non funziona: ${rotte[0].dettaglio}` : `Funziona, letta ${quando(sue[0].quando)}`}</p></div>
        <form action={aggiornaFonte} className="riga"><input type="hidden" name="id" value={f.id} /><label className="nascosta" htmlFor={`p-${f.id}`}>Posizione di {f.nome}</label>
          <select id={`p-${f.id}`} name="posizione" defaultValue={f.posizione ?? ""} key={String(f.posizione)}><option value="">Non indicata</option>{["-2", "-1", "0", "1", "2"].map(p => <option key={p} value={p}>{POSIZIONI[p]}</option>)}</select>
          <button className="lieve" name="azione" value="posizione">Salva</button><button className="lieve" name="azione" value="attiva">{f.attiva ? "Disattiva" : "Attiva"}</button>
          {f.id.startsWith("mia-") && <button className="lieve" name="azione" value="elimina">Elimina</button>}</form>
        <form action={segui}><input type="hidden" name="tipo" value="fonte" /><input type="hidden" name="valore" value={f.id} /><input type="hidden" name="stato" value={f.seguita ? "no" : "si"} /><button className="lieve" aria-pressed={f.seguita}>{f.seguita ? "Segui già" : "Segui"}</button></form>
      </li> })}</ul>
    <form action={aggiungiFonte} className="modulo"><h2 className="sezione">Aggiungi una testata</h2>{errore && <p className="problema" role="alert">{errore}</p>}
      <label htmlFor="nome">Nome</label><input id="nome" name="nome" required maxLength={60} /><label htmlFor="url">Indirizzo del feed RSS</label><input id="url" name="url" type="url" required placeholder="https://" />
      <label htmlFor="lingua">Lingua</label><select id="lingua" name="lingua"><option value="it">Italiano</option><option value="en">Inglese</option></select>
      <label htmlFor="tema">Tema</label><select id="tema" name="tema"><option value="">Generalista</option>{ID_TEMI.map(t => <option key={t} value={t}>{TEMI[t].nome}</option>)}</select><button className="primario">Prova e aggiungi</button></form>
  </>
}
