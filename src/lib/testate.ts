// Testate di partenza. Quelle quasi tutte a pagamento nascono spente. Si attivano, disattivano e aggiungono dalla pagina Fonti.
export type Testata = { id: string; nome: string; lingua: "it" | "en"; feed: string[]; spenta?: true }

const sole = (s: string) => `https://www.ilsole24ore.com/rss/${s}.xml`
const ansa = (s: string) => `https://www.ansa.it/sito/notizie/${s}/${s}_rss.xml`
const nyt = (s: string) => `https://rss.nytimes.com/services/xml/rss/nyt/${s}.xml`

export const TESTATE: Testata[] = [
  { id: "ansa", nome: "ANSA", lingua: "it", feed: ["https://www.ansa.it/sito/ansait_rss.xml", ansa("mondo"), ansa("economia"), ansa("politica")] },
  { id: "sole", nome: "Il Sole 24 Ore", lingua: "it", feed: [sole("mondo"), sole("economia"), sole("finanza"), sole("italia"), sole("tecnologia")] },
  { id: "giornale", nome: "Il Giornale", lingua: "it", feed: ["https://www.ilgiornale.it/arc/outboundfeeds/rss/"] },
  { id: "foglio", nome: "Il Foglio", lingua: "it", feed: ["https://naxos.ilfoglio.it/api/v5/rss/stories/latest"] },
  { id: "post", nome: "Il Post", lingua: "it", feed: ["https://www.ilpost.it/feed/"] },
  { id: "repubblica", nome: "la Repubblica", lingua: "it", feed: ["https://www.repubblica.it/rss/homepage/rss2.0.xml"] },
  { id: "bbc", nome: "BBC", lingua: "en", feed: ["https://feeds.bbci.co.uk/news/world/rss.xml", "https://feeds.bbci.co.uk/news/business/rss.xml", "https://feeds.bbci.co.uk/news/technology/rss.xml"] },
  { id: "guardian", nome: "The Guardian", lingua: "en", feed: ["https://www.theguardian.com/world/rss"] },
  { id: "nyt", nome: "The New York Times", lingua: "en", feed: [nyt("World"), nyt("Business"), nyt("Technology")], spenta: true },
  { id: "ft", nome: "Financial Times", lingua: "en", feed: ["https://www.ft.com/rss/home"], spenta: true },
  { id: "economist", nome: "The Economist", lingua: "en", feed: ["https://www.economist.com/latest/rss.xml"], spenta: true },
  { id: "politico", nome: "Politico Europe", lingua: "en", feed: ["https://www.politico.eu/feed/"] },
  { id: "aljazeera", nome: "Al Jazeera", lingua: "en", feed: ["https://www.aljazeera.com/xml/rss/all.xml"] },
  { id: "ars", nome: "Ars Technica", lingua: "en", feed: ["https://feeds.arstechnica.com/arstechnica/index"] },
  { id: "verge", nome: "The Verge", lingua: "en", feed: ["https://www.theverge.com/rss/index.xml"] },
  { id: "stratechery", nome: "Stratechery", lingua: "en", feed: ["https://stratechery.com/feed/"] },
]
