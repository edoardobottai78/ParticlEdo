import { decodifica, pulisci, USER_AGENT } from "./feed.ts"

// Testo dell'articolo dalla pagina. Gli articoli dichiarati a pagamento non si leggono:
// per quelli resta il sommario del feed.
export function testoPagina(html: string): string {
  let corpo = ""
  for (const [, grezzo] of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const dati = JSON.parse(grezzo)
      for (const x of [dati].flat().flatMap(d => [d, ...(d?.["@graph"] ?? [])])) {
        if (x?.isAccessibleForFree === false || /^false$/i.test(String(x?.isAccessibleForFree))) return ""
        if (typeof x?.articleBody === "string" && x.articleBody.length > corpo.length) corpo = x.articleBody
      }
    } catch { /* blocco non valido */ }
  }
  const pulita = html.replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style|noscript|svg|nav|header|footer|aside|form|figure)\b[\s\S]*?<\/\1>/gi, " ")
  const articolo = [...pulita.matchAll(/<article\b[^>]*>([\s\S]*?)<\/article>/gi)].map(m => m[1]).sort((a, b) => b.length - a.length)[0] ?? pulita
  const testo = [...articolo.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)].map(m => pulisci(decodifica(m[1]))).filter(p => p.length > 40).join("\n")
  // Il testo della pagina conserva i paragrafi: si preferisce, se non è molto più corto
  if (corpo.length > 400 && testo.length < corpo.length * 0.8) return pulisci(corpo).slice(0, 12_000)
  return testo.length > 400 ? testo.slice(0, 12_000) : ""
}

export async function scaricaTesto(url: string): Promise<string> {
  const res = await fetch(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(10_000) })
  if (!res.ok || !/html/.test(res.headers.get("content-type") ?? "")) return ""
  return testoPagina(await res.text())
}
