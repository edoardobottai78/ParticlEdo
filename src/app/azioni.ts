"use server"
import { revalidatePath } from "next/cache"
import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { COOKIE, gettone, passwordGiusta, richiediAccesso } from "@/lib/accesso"
import { creaReport } from "@/lib/report"
import { q, scrivi } from "@/lib/db"
import { scaricaFeed } from "@/lib/feed"
import { salvaNotizia, salvaReport } from "@/lib/itoedo"
import { seguiPodcast } from "@/lib/podcast"
import { analizzaNotizia, sintetizzaArticolo } from "@/lib/raccolta"
import { eTema } from "@/lib/temi"

const campo = (f: FormData, nome: string) => String(f.get(nome) ?? "").trim()

export async function entra(f: FormData) {
  if (!passwordGiusta(String(f.get("password") ?? ""))) {
    await new Promise(r => setTimeout(r, 1000))
    redirect("/login?errore=1")
  }
  ;(await cookies()).set(COOKIE, gettone(), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 60 * 86400, path: "/" })
  redirect("/")
}

export async function salvaStile(f: FormData) {
  await richiediAccesso()
  await scrivi("stile", campo(f, "stile").slice(0, 1500))
  await scrivi("profilo", campo(f, "profilo").slice(0, 1000))
  // Le notizie già analizzate si riscrivono nel nuovo stile, entro il tetto giornaliero
  await q(`UPDATE notizie SET firma = NULL WHERE aggiornata > now() - interval '36 hours'`)
  redirect("/stile?salvato=1")
}

export async function segui(f: FormData) {
  await richiediAccesso()
  const si = campo(f, "stato") === "si"
  if (campo(f, "tipo") === "fonte") await q(`UPDATE fonti SET seguita = $1 WHERE id = $2`, [si, campo(f, "valore")])
  else {
    const nome = campo(f, "valore").slice(0, 100)
    if (nome.length >= 3) await q(si ? `INSERT INTO giornalisti (nome) VALUES ($1) ON CONFLICT DO NOTHING` : `DELETE FROM giornalisti WHERE nome = $1`, [nome])
  }
  revalidatePath("/", "layout")
}

export async function aggiornaFonte(f: FormData) {
  await richiediAccesso()
  const id = campo(f, "id")
  if (campo(f, "azione") === "elimina") await q(`DELETE FROM fonti WHERE id = $1 AND id LIKE 'mia-%'`, [id])
  else if (campo(f, "azione") === "attiva") await q(`UPDATE fonti SET attiva = NOT attiva WHERE id = $1`, [id])
  else {
    const p = campo(f, "posizione")
    await q(`UPDATE fonti SET posizione = $1 WHERE id = $2`, [/^-?[012]$/.test(p) ? Number(p) : null, id])
  }
  revalidatePath("/", "layout")
}

export async function aggiungiFonte(f: FormData) {
  await richiediAccesso()
  const nome = campo(f, "nome").slice(0, 60), url = campo(f, "url"), tema = campo(f, "tema")
  let problema = ""
  try {
    if (!nome) throw new Error("Scrivi il nome della testata")
    if (!/^https:\/\//.test(url)) throw new Error("L'indirizzo del feed deve iniziare con https://")
    await scaricaFeed(url)
    await q(`INSERT INTO fonti (id, nome, lingua, feed) VALUES ($1, $2, $3, $4::jsonb)`,
      [`mia-${crypto.randomUUID().slice(0, 8)}`, nome, campo(f, "lingua") === "en" ? "en" : "it", JSON.stringify([eTema(tema) ? { url, tema } : { url }])])
  } catch (e) { problema = String((e as Error).message).slice(0, 150) }
  redirect(problema ? `/fonti?errore=${encodeURIComponent(problema)}` : "/fonti")
}

export async function podcast(f: FormData) {
  await richiediAccesso()
  const id = Number(campo(f, "id")), da = campo(f, "da")
  let problema = ""
  if (campo(f, "nascondi")) await q(`UPDATE suggeriti SET nascosto = true WHERE feed = $1`, [campo(f, "feed")])
  else if (id) await q(`DELETE FROM podcast WHERE id = $1`, [id])
  else try { await seguiPodcast(campo(f, "feed")) } catch (e) { problema = String((e as Error).message).slice(0, 150) }
  revalidatePath("/", "layout")
  const parametri = new URLSearchParams(da)
  parametri.delete("errore")
  if (problema) parametri.set("errore", problema)
  redirect(`/podcast${parametri.size ? `?${parametri}` : ""}`)
}

export async function nuovoReport(f: FormData) {
  await richiediAccesso()
  let dove = "/report"
  try { dove = `/report/${await creaReport(f.getAll("notizia").map(Number))}` }
  catch (e) { dove = `/report?errore=${encodeURIComponent(String((e as Error).message).slice(0, 150))}` }
  redirect(dove)
}

export async function inItoedo(f: FormData) {
  await richiediAccesso()
  const id = Number(campo(f, "id")), report = campo(f, "tipo") === "report"
  const pagina = report ? `/report/${id}` : `/notizia/${id}`
  let esito = ""
  try { esito = (report ? await salvaReport(id) : await salvaNotizia(id)) ? "" : "C'era già una nota con questo link: l'ho collegata." }
  catch (e) { esito = String((e as Error).message).slice(0, 200) }
  revalidatePath(pagina)
  redirect(`${pagina}${esito ? `?esito=${encodeURIComponent(esito)}` : ""}#itoedo`)
}

export async function sintetizza(f: FormData) {
  await richiediAccesso()
  const id = Number(campo(f, "id")), torna = /^\/(notizia|leggi)\/\d{1,9}$/.exec(campo(f, "torna"))?.[0] ?? "/"
  let problema = ""
  try { if (campo(f, "tipo") === "notizia") await analizzaNotizia(id); else await sintetizzaArticolo(id) }
  catch (e) { console.error("[sintesi]", e); problema = String((e as Error).message).slice(0, 200) }
  revalidatePath(torna)
  redirect(problema ? `${torna}?errore=${encodeURIComponent(problema)}` : torna)
}

export async function scarta(f: FormData) {
  await richiediAccesso()
  await q(`UPDATE notizie SET scartata = true WHERE id = $1`, [Number(campo(f, "id"))])
  revalidatePath("/")
}

export async function segnaLetta(id: number) {
  await richiediAccesso()
  if (Number.isInteger(id) && (await q(`UPDATE notizie SET letta = now() WHERE id = $1 AND letta IS NULL RETURNING id`, [id])).length) revalidatePath("/")
}
