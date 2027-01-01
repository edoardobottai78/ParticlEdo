import type { Metadata } from "next"
import Link from "next/link"
import { segui } from "@/app/azioni"
import { q } from "@/lib/db"
import { quando } from "@/lib/formato"

export const metadata: Metadata = { title: "Seguiti" }
export const dynamic = "force-dynamic"

export default async function Seguiti() {
  const [fonti, giornalisti, articoli] = await Promise.all([
    q<{ id: string; nome: string }>(`SELECT id, nome FROM fonti WHERE seguita ORDER BY nome`),
    q<{ nome: string; quanti: number }>(`SELECT g.nome, (SELECT count(*)::int FROM articoli a WHERE strpos(lower(a.autore), lower(g.nome)) > 0) AS quanti FROM giornalisti g ORDER BY g.nome`),
    q<{ id: number; notizia_id: number; titolo: string; autore: string; fonte: string; data: string }>(`SELECT a.id, a.notizia_id, a.titolo, a.autore, f.nome AS fonte, a.data
      FROM articoli a JOIN fonti f ON f.id = a.fonte_id WHERE a.notizia_id IS NOT NULL AND (f.seguita OR EXISTS (SELECT 1 FROM giornalisti g WHERE strpos(lower(a.autore), lower(g.nome)) > 0)) ORDER BY a.data DESC LIMIT 100`),
  ])
  return <>
    <h1>Seguiti</h1>
    <div className="seguiti">{[...fonti.map(f => ({ tipo: "fonte", valore: f.id, nome: f.nome, assente: false })), ...giornalisti.map(g => ({ tipo: "giornalista", valore: g.nome, nome: g.nome, assente: !g.quanti }))].map(s =>
      <form action={segui} key={s.tipo + s.valore}><input type="hidden" name="tipo" value={s.tipo} /><input type="hidden" name="valore" value={s.valore} /><input type="hidden" name="stato" value="no" /><span>{s.nome}{s.assente && <span className="problema avviso">Nessun articolo trovato per questo nome nell'ultimo mese. Controlla come è scritto: si trova solo chi firma nelle testate attive.</span>}</span><button className="lieve">Smetti di seguire</button></form>)}</div>
    <form action={segui} className="modulo"><input type="hidden" name="tipo" value="giornalista" /><input type="hidden" name="stato" value="si" />
      <label htmlFor="valore">Segui un giornalista</label><div className="riga"><input id="valore" name="valore" required minLength={3} maxLength={100} placeholder="Nome e cognome" /><button className="primario">Segui</button></div>
      <p className="tenue">Trova gli articoli delle testate attive che riportano la firma. ANSA, BBC e Al Jazeera non la mettono nel feed. Le testate si seguono dalla pagina Fonti.</p></form>
    {articoli.length ? <ul className="elenco">{articoli.map(a => <li key={a.id}><Link href={`/notizia/${a.notizia_id}`}>{a.titolo}</Link><span className="tenue">{a.fonte}{a.autore && ` · ${a.autore}`} · {quando(a.data)}</span></li>)}</ul>
      : <p className="nota">{fonti.length + giornalisti.length ? "Nessun articolo recente da chi segui." : "Non segui ancora nessuno."}</p>}
  </>
}
