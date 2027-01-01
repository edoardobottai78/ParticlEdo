import { sintetizza } from "@/app/azioni"
import { haClaude, type SintesiArticolo } from "@/lib/ai"
import { Invia } from "./pezzi"

// Un articolo ha la sua sintesi; una notizia di più testate ha sintesi e confronto insieme
export function ChiediSintesi({ tipo, id, torna, errore }: { tipo: "articolo" | "notizia"; id: number; torna: string; errore?: string }) {
  if (!haClaude()) return null
  return <form action={sintetizza} className="riga"><input type="hidden" name="tipo" value={tipo} /><input type="hidden" name="id" value={id} /><input type="hidden" name="torna" value={torna} />
    <Invia testo={tipo === "articolo" ? "Sintesi AI" : "Sintesi AI e confronto"} attesa="Leggo e riassumo…" />
    {typeof errore === "string" && errore && <span role="alert" className="problema">{errore.slice(0, 200)}</span>}</form>
}

export const Sintesi = ({ s }: { s: SintesiArticolo }) => <section><h2 className="sezione">Sintesi AI</h2><p className="sintesi">{s.sintesi}</p>
  {s.punti.length > 0 && <ul>{s.punti.map(p => <li key={p}>{p}</li>)}</ul>}{s.per_te && <p><strong>Per te:</strong> {s.per_te}</p>}</section>
