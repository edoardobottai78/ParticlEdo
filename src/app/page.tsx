import Link from "next/link"
import { scarta } from "@/app/azioni"
import { leggi } from "@/lib/db"
import { quando } from "@/lib/formato"
import { giornoDi, nomeSezione, selezione, SEZIONI } from "@/lib/oggi"
import { Aggiorna } from "./pezzi"

export const dynamic = "force-dynamic"

export default async function Oggi() {
  const [{ giorno, scelte }, ultimo] = await Promise.all([selezione(), leggi("ultimo_aggiornamento")])
  const restano = scelte.filter(s => !s.letta).length
  return <>
    <div className="apertura"><h1>{giorno && giorno !== giornoDi() ? "L'ultima selezione" : "Oggi"}</h1>
      <p className="tenue">{!scelte.length ? "Premi Aggiorna per scegliere le notizie del giorno." : restano ? `${restano} da leggere su ${scelte.length}` : "Hai finito per oggi."}{ultimo && ` · Aggiornate ${quando(ultimo)}`}</p><Aggiorna /></div>
    {SEZIONI.map(sezione => { const sue = scelte.filter(s => s.tema === sezione); return sue.length > 0 && <section key={sezione}>
      <div className="intesta"><h2 className="sezione">{nomeSezione(sezione)}</h2>{sezione !== "primo" && <Link className="tenue" href={`/tutte?tema=${sezione}`} prefetch={false}>Tutte su questo tema</Link>}</div>
      <ul className="oggi">{sue.map(s => <li key={s.id} className={s.letta ? "letta" : ""}>
        <div><h3><Link href={`/notizia/${s.id}`} prefetch={false}>{s.titolo}</Link></h3>{s.riga && <p>{s.riga}</p>}
          <p className="tenue">{s.letta && "Letta · "}{s.testate.length > 2 ? `${s.testate.length} testate` : s.testate.join(", ")} · {quando(s.data)}</p></div>
        {!s.letta && <form action={scarta}><input type="hidden" name="id" value={s.id} /><button className="lieve" aria-label={`Non mi interessa: ${s.titolo}`}>Non mi interessa</button></form>}
      </li>)}</ul></section> })}
    <p><Link href="/tutte" prefetch={false}>Tutte le altre notizie</Link></p>
  </>
}
