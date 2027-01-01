"use client"
import { useFormStatus } from "react-dom"
import { useRouter } from "next/navigation"
import { useRef, useState } from "react"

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

// Ricorda su questo dispositivo dove hai interrotto l'ascolto. Un solo audio alla volta.
export function Ascolta({ audio, titolo, riassumi }: { audio: string; titolo: string; riassumi?: { tipo: string; id: number } }) {
  const ref = useRef<HTMLAudioElement>(null), salvato = useRef(0), [rotto, setRotto] = useState(false)
  const [sintesi, setSintesi] = useState<{ sintesi: string; passaggi: { da: number | null; testo: string }[] } | null>(null), [stato, setStato] = useState("")
  async function leggi() {
    setStato("Leggo la trascrizione…")
    try {
      const res = await fetch("/api/riassumi", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(riassumi) })
      const d = await res.json()
      if (!res.ok) throw new Error(d.errore)
      setSintesi(d); setStato("")
    } catch (e) { setStato((e as Error).message || "Sintesi non riuscita") }
  }
  function vaiA(t: number) {
    const a = ref.current
    if (!a) return
    const parti = () => { a.currentTime = t; void a.play().catch(() => {}) }
    if (a.readyState > 0) parti(); else { a.addEventListener("loadedmetadata", parti, { once: true }); a.load() }
  }
  const minuti = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`
  const chiave = `ascolto:${audio}`
  const ricorda = (t: number) => { try { if (t > 5) localStorage.setItem(chiave, String(Math.floor(t))); else localStorage.removeItem(chiave) } catch { /* memoria non disponibile */ } }
  return <div className="ascolta">
    <audio ref={ref} controls preload="none" src={audio} aria-label={`Ascolta ${titolo}`}
      onLoadedMetadata={e => { try { const t = Number(localStorage.getItem(chiave)); if (t > 5) e.currentTarget.currentTime = t } catch { /* memoria non disponibile */ } }}
      onPlay={() => { setRotto(false); document.querySelectorAll("audio").forEach(a => { if (a !== ref.current) a.pause() }) }}
      onTimeUpdate={e => { const t = e.currentTarget.currentTime; if (Math.abs(t - salvato.current) > 5) { salvato.current = t; ricorda(t) } }}
      onEnded={() => ricorda(0)} onError={() => setRotto(true)} />
    {rotto && <p className="problema">L'audio non si apre: prova dalla pagina dell'episodio.</p>}
    {riassumi && !sintesi && <div className="riga"><button className="lieve" onClick={leggi} disabled={stato.endsWith("…")}>Riassumi l'episodio</button><span role="status" className="tenue">{stato}</span></div>}
    {sintesi && <div className="passaggi"><p>{sintesi.sintesi}</p>{sintesi.passaggi.length > 0 && <ul>{sintesi.passaggi.map((p, i) =>
      <li key={i}>{p.da !== null && <button className="lieve" onClick={() => vaiA(p.da!)} aria-label={`Ascolta dal minuto ${minuti(p.da)}`}>{minuti(p.da)}</button>} {p.testo}</li>)}</ul>}</div>}
  </div>
}

// Pulsante di un modulo che impiega qualche secondo: resta spento finché non risponde
export function Invia({ testo, attesa, className = "primario", etichetta }: { testo: string; attesa: string; className?: string; etichetta?: string }) {
  const { pending } = useFormStatus()
  return <button className={className} disabled={pending} aria-label={pending ? undefined : etichetta}>{pending ? attesa : testo}</button>
}
