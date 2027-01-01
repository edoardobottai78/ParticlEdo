"use client"
import { useRouter } from "next/navigation"
import { useState } from "react"

export function Aggiorna() {
  const router = useRouter()
  const [stato, setStato] = useState(""), [attivo, setAttivo] = useState(false), [avvisi, setAvvisi] = useState<string[]>([])
  async function vai() {
    setAttivo(true); setAvvisi([]); setStato("Leggo le testate e preparo le sintesi…")
    try {
      const res = await fetch("/api/aggiorna", { method: "POST" })
      const d = await res.json()
      if (!res.ok) throw new Error(d.errore)
      setStato(`${d.nuovi} articoli nuovi, ${d.analizzate} notizie analizzate`); setAvvisi(d.avvisi)
      router.refresh()
    } catch (e) { setStato((e as Error).message || "Aggiornamento non riuscito") }
    setAttivo(false)
  }
  return <div className="aggiorna">
    <button className="primario" onClick={vai} disabled={attivo}>{attivo ? "Aggiorno…" : "Aggiorna"}</button>
    <span role="status" className="tenue">{stato}</span>
    {avvisi.length > 0 && <details><summary>{avvisi.length === 1 ? "1 avviso" : `${avvisi.length} avvisi`}</summary><ul>{avvisi.map(a => <li key={a}>{a}</li>)}</ul></details>}
  </div>
}

export function Chiedi({ notizia }: { notizia: number }) {
  const router = useRouter()
  const [domanda, setDomanda] = useState(""), [risposta, setRisposta] = useState(""), [attivo, setAttivo] = useState(false)
  async function invia(e: React.FormEvent) {
    e.preventDefault()
    if (!domanda.trim() || attivo) return
    setAttivo(true); setRisposta("")
    try {
      const res = await fetch("/api/chiedi", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ notizia, domanda }) })
      if (!res.ok || !res.body) throw new Error((await res.json()).errore)
      const lettore = res.body.pipeThrough(new TextDecoderStream()).getReader()
      let testo = ""
      for (let p = await lettore.read(); !p.done; p = await lettore.read()) setRisposta(testo += p.value)
      // La risposta riuscita è salvata e compare nell'elenco; quella interrotta resta qui
      if (!testo.endsWith("riprova.)")) { setRisposta(""); setDomanda(""); router.refresh() }
    } catch (e) { setRisposta((e as Error).message || "Risposta non riuscita") }
    setAttivo(false)
  }
  return <form onSubmit={invia} className="chiedi">
    <label htmlFor="domanda">Fai una domanda su questa notizia</label>
    <div className="riga"><input id="domanda" value={domanda} onChange={e => setDomanda(e.target.value)} maxLength={1000} placeholder="Chi è coinvolto e cosa succede adesso?" />
      <button className="primario" disabled={attivo || !domanda.trim()}>{attivo ? "Cerco…" : "Chiedi"}</button></div>
    {risposta && <p className="risposta" aria-live="polite">{risposta}</p>}
  </form>
}
