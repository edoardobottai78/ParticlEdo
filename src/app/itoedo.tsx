import { inItoedo } from "@/app/azioni"
import { haItoedo, linkNota } from "@/lib/itoedo"
import { Invia } from "./pezzi"

export function Itoedo({ tipo, id, nota, esito }: { tipo: "notizia" | "report"; id: number; nota: number | null; esito?: string }) {
  if (!haItoedo() && !nota) return null
  const link = nota && linkNota(nota)
  return <div id="itoedo" className="riga">
    {nota ? link ? <a href={link} target="_blank" rel="noreferrer">Apri in ItoEdo</a> : <span className="tenue">Salvata in ItoEdo</span>
      : <form action={inItoedo}><input type="hidden" name="tipo" value={tipo} /><input type="hidden" name="id" value={id} /><Invia className="lieve" testo="Salva in ItoEdo" attesa="Salvo…" /></form>}
    {typeof esito === "string" && esito && <span role="status" className="tenue">{esito.slice(0, 200)}</span>}
  </div>
}
