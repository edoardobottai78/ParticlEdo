// I temi che arrivano da MyFeed. "lento" = si pubblica poco: si leggono due settimane invece di due giorni.
export const TEMI = {
  ai: { nome: "AI & Tech" },
  geopolitica: { nome: "Geopolitica" },
  finanza: { nome: "Finanza" },
  startup: { nome: "Startup", lento: true },
  ecommerce: { nome: "E-commerce", lento: true },
  retail: { nome: "Retail", lento: true },
  consumer: { nome: "Consumer tech" },
  food: { nome: "Food & Bev", lento: true },
  crossfit: { nome: "CrossFit", lento: true },
  coaching: { nome: "Coaching", lento: true },
} satisfies Record<string, { nome: string; lento?: true }>

export type Tema = keyof typeof TEMI
export const ID_TEMI = Object.keys(TEMI) as [Tema, ...Tema[]]
export const eTema = (x: unknown): x is Tema => typeof x === "string" && Object.hasOwn(TEMI, x)
export const oreDaLeggere = (tema?: string) => eTema(tema) && "lento" in TEMI[tema] ? 14 * 24 : 48
