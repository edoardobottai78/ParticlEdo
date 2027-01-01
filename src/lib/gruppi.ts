// Raggruppa gli articoli che parlano dello stesso evento. Funzioni pure, senza rete né database.
export type Articolo = { id: number; fonte: string; titolo: string; testo: string; data: Date }
// assorbiti: notizie già note che sono confluite in questa
export type Gruppo = { id: number | null; articoli: Articolo[]; assorbiti?: number[] }

const FINESTRA = 48 * 3600_000
export const SOGLIA_PAROLE = 0.2

const VUOTE = new Set(("a ad al allo alla ai agli alle all anche ancora c che chi ci come con contro cosa cui da dal dallo dalla dai dagli dalle dall degli dei del dell della delle dello di dopo dove due e ed era essere fa fino fra gia gli ha hanno i il in io l la le lo loro ma mai meno mentre nei nel nell nella nelle nello no noi non nostro o ogni oggi ora per perche piu po poi primo prima quando quanto quella quelle quello questa queste questo qui se senza si sia solo sono sta stato stata su sua sue sul sull sulla sulle sullo suo suoi tra tre tutti tutto un una uno video foto ecco anni anno nuovo nuova cosi " +
  "about after all also an and are as at be been before but by can could for from had has have he her his how if into is it its just like may more most new news no not now of off on one or our out over said say says she so some than that the their them then there these they this to two up us was we were what when where which who why will with would year years you your first last people").split(" "))

export const chiaveTitolo = (t: string) => t.normalize("NFD").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "")

export function parole(a: Pick<Articolo, "titolo" | "testo" | "fonte">): Map<string, number> {
  const pesi = new Map<string, number>()
  // Una testata che parla di sé non va confusa con le notizie che la citano
  const propria = new Set((a.fonte.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []))
  const aggiungi = (testo: string, peso: number) => {
    for (const [p] of testo.normalize("NFD").replace(/\p{M}/gu, "").matchAll(/[\p{L}\p{N}]+/gu)) {
      const m = p.toLowerCase()
      if (m.length < 3 || VUOTE.has(m) || propria.has(m)) continue
      const radice = m.slice(0, 6) // unisce singolari, plurali e coniugazioni
      const nome = /^\p{Lu}/u.test(p) ? 1.5 : 1 // i nomi propri distinguono un evento dall'altro
      pesi.set(radice, Math.max(pesi.get(radice) ?? 0, peso * nome))
    }
  }
  aggiungi(a.titolo, 2)
  aggiungi(a.testo.slice(0, 300), 1)
  return pesi
}

type Sparso = Map<string, number>
function normalizza(v: Sparso): Sparso {
  const n = Math.sqrt([...v.values()].reduce((s, x) => s + x * x, 0)) || 1
  return new Map([...v].map(([k, x]) => [k, x / n]))
}
function prodotto(a: Sparso, b: Sparso) {
  if (a.size > b.size) [a, b] = [b, a]
  let s = 0
  for (const [k, x] of a) s += x * (b.get(k) ?? 0)
  return s
}
// Ogni articolo nuovo entra nel gruppo a cui somiglia di più in media, oppure ne apre uno.
// La media, e non il singolo più vicino, evita catene di notizie diverse.
export function raggruppa(nuovi: Articolo[], esistenti: Gruppo[] = []): Gruppo[] {
  const gruppi = esistenti.map(g => ({ id: g.id, articoli: [...g.articoli] }))
  const tutti = [...gruppi.flatMap(g => g.articoli), ...nuovi]
  const grezze = new Map(tutti.map(a => [a.id, parole(a)]))
  const presenze = new Map<string, number>()
  for (const v of grezze.values()) for (const k of v.keys()) presenze.set(k, (presenze.get(k) ?? 0) + 1)
  const pesate = new Map([...grezze].map(([id, v]) =>
    [id, normalizza(new Map([...v].map(([k, x]) => [k, x * Math.log(1 + tutti.length / presenze.get(k)!)])))]))

  const vicinanza = (a: Articolo, b: Articolo) => prodotto(pesate.get(a.id)!, pesate.get(b.id)!)
  const vicini = (g: Gruppo, h: Gruppo) => g.articoli.some(a => h.articoli.some(b => Math.abs(+a.data - +b.data) <= FINESTRA))
  const media = (g: Gruppo, h: Gruppo) => g.articoli.reduce((s, a) => s + h.articoli.reduce((t, b) => t + vicinanza(a, b), 0), 0) / (g.articoli.length * h.articoli.length)

  for (const a of [...nuovi].sort((x, y) => +x.data - +y.data)) {
    const solo = { id: null, articoli: [a] }
    let migliore: Gruppo | null = null, punti = SOGLIA_PAROLE
    for (const g of gruppi) {
      const m = media(solo, g)
      if (m >= punti && vicini(solo, g)) { punti = m; migliore = g }
    }
    if (migliore) migliore.articoli.push(a)
    else gruppi.push(solo)
  }
  return fondi(gruppi, media, vicini)
}

// L'ordine di arrivo può lasciare due gruppi sullo stesso evento: si uniscono, partendo dai più simili
function fondi(gruppi: Gruppo[], media: (g: Gruppo, h: Gruppo) => number, vicini: (g: Gruppo, h: Gruppo) => boolean): Gruppo[] {
  const punti = new Map<Gruppo, Map<Gruppo, number>>()
  const confronta = (g: Gruppo, h: Gruppo) => {
    const m = media(g, h), ok = m >= SOGLIA_PAROLE && vicini(g, h)
    for (const [x, y] of [[g, h], [h, g]]) {
      if (!punti.has(x)) punti.set(x, new Map())
      if (ok) punti.get(x)!.set(y, m); else punti.get(x)!.delete(y)
    }
  }
  gruppi.forEach((g, i) => gruppi.slice(i + 1).forEach(h => confronta(g, h)))
  const vivi = new Set(gruppi)
  for (;;) {
    let coppia: [Gruppo, Gruppo] | null = null, migliore = 0
    for (const [g, altri] of punti) for (const [h, m] of altri) if (m > migliore) { migliore = m; coppia = [g, h] }
    if (!coppia) return [...vivi]
    // Resta la notizia già nota, e fra due note quella con più articoli
    const [resta, via] = coppia.sort((a, b) => Number(b.id !== null) - Number(a.id !== null) || b.articoli.length - a.articoli.length)
    resta.articoli.push(...via.articoli)
    resta.assorbiti = [...(resta.assorbiti ?? []), ...(via.assorbiti ?? []), ...(via.id === null ? [] : [via.id])]
    vivi.delete(via); punti.delete(via)
    for (const altri of punti.values()) altri.delete(via)
    for (const h of vivi) if (h !== resta) confronta(resta, h)
  }
}
