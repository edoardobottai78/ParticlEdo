"use server"
import { revalidatePath } from "next/cache"
import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { COOKIE, gettone, passwordGiusta, richiediAccesso } from "@/lib/accesso"
import { q, scrivi } from "@/lib/db"
import { scaricaFeed } from "@/lib/feed"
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
