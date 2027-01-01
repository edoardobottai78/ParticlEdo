export const quando = (d: string | Date) =>
  new Date(d).toLocaleString("it-IT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" })
export const POSIZIONI: Record<string, string> = { "-2": "Sinistra", "-1": "Centrosinistra", "0": "Centro", "1": "Centrodestra", "2": "Destra" }

// Alcune pagine danno il testo in un blocco solo: si va a capo ogni tre frasi
export const paragrafi = (testo: string) => testo.split("\n").filter(Boolean).flatMap(p =>
  p.length < 900 ? [p] : (p.split(/(?<=[.!?][”"»]?)\s+(?=[A-ZÀ-Ý“"«])/).reduce<string[][]>((g, f) => {
    if (g.at(-1)!.length === 3) g.push([])
    g.at(-1)!.push(f)
    return g
  }, [[]]).map(g => g.join(" "))))
