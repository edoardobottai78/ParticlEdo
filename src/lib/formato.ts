export const quando = (d: string | Date) =>
  new Date(d).toLocaleString("it-IT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" })
export const POSIZIONI: Record<string, string> = { "-2": "Sinistra", "-1": "Centrosinistra", "0": "Centro", "1": "Centrodestra", "2": "Destra" }
