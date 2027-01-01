import { createHash, createHmac, timingSafeEqual } from "node:crypto"
import { cookies } from "next/headers"

export const COOKIE = "particledo"
const uguali = (a: string, b: string) =>
  timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest())

// Senza APP_PASSWORD l'app si apre solo in sviluppo sul proprio computer
export const configurata = () => Boolean(process.env.APP_PASSWORD) || process.env.NODE_ENV === "development"
export const gettone = () => createHmac("sha256", process.env.APP_PASSWORD!).update("particledo-accesso-v1").digest("hex")
export const passwordGiusta = (p: string) => Boolean(process.env.APP_PASSWORD) && uguali(p, process.env.APP_PASSWORD!)

export function valido(cookie: string | undefined) {
  if (!process.env.APP_PASSWORD) return process.env.NODE_ENV === "development"
  return Boolean(cookie) && uguali(cookie!, gettone())
}
export const dentro = async () => valido((await cookies()).get(COOKIE)?.value)
export async function richiediAccesso() {
  if (!(await dentro())) throw new Error("Accesso richiesto")
}
export const daCron = (intestazione: string | null) =>
  Boolean(process.env.CRON_SECRET) && uguali(intestazione ?? "", `Bearer ${process.env.CRON_SECRET}`)
