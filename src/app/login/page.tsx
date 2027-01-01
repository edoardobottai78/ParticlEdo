import { entra } from "@/app/azioni"
import { configurata } from "@/lib/accesso"

export const dynamic = "force-dynamic"
export default async function Login({ searchParams }: { searchParams: Promise<{ errore?: string }> }) {
  if (!configurata()) return <p className="nota">Imposta la variabile APP_PASSWORD per aprire ParticlEdo.</p>
  return <form action={entra} className="modulo"><h1>Entra</h1><label htmlFor="password">Password</label><input id="password" name="password" type="password" required autoComplete="current-password" />
    {(await searchParams).errore && <p className="problema" role="alert">Password non corretta.</p>}<button className="primario">Entra</button></form>
}
