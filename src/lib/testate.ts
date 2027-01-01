import type { Tema } from "./temi.ts"

// Testate di partenza. Nascono spente quelle quasi tutte a pagamento e quelle che rifiutano la lettura (Il Post, Politico Europe).
// Si attivano, disattivano e aggiungono dalla pagina Fonti. Un feed senza tema è generalista: il tema lo assegna Claude.
export type Feed = { url: string; tema?: Tema }
export type Testata = { id: string; nome: string; lingua: "it" | "en"; feed: Feed[]; spenta?: true }

const f = (url: string, tema?: Tema): Feed => ({ url, tema })
const sole = (s: string, tema?: Tema) => f(`https://www.ilsole24ore.com/rss/${s}.xml`, tema)
const ansa = (s: string, tema?: Tema) => f(`https://www.ansa.it/sito/notizie/${s}/${s}_rss.xml`, tema)
const nyt = (s: string, tema?: Tema) => f(`https://rss.nytimes.com/services/xml/rss/nyt/${s}.xml`, tema)
const bbc = (s: string, tema?: Tema) => f(`https://feeds.bbci.co.uk/news/${s}/rss.xml`, tema)

export const TESTATE: Testata[] = [
  { id: "ansa", nome: "ANSA", lingua: "it", feed: [ansa("mondo", "geopolitica"), ansa("economia", "finanza"), ansa("politica"), f("https://www.ansa.it/sito/ansait_rss.xml")] },
  { id: "sole", nome: "Il Sole 24 Ore", lingua: "it", feed: [sole("mondo", "geopolitica"), sole("finanza", "finanza"), sole("economia", "finanza"), sole("tecnologia", "ai"), sole("italia")] },
  { id: "giornale", nome: "Il Giornale", lingua: "it", feed: [f("https://www.ilgiornale.it/arc/outboundfeeds/rss/")] },
  { id: "foglio", nome: "Il Foglio", lingua: "it", feed: [f("https://naxos.ilfoglio.it/api/v5/rss/stories/latest")] },
  { id: "post", nome: "Il Post", lingua: "it", feed: [f("https://www.ilpost.it/feed/")], spenta: true },
  { id: "repubblica", nome: "la Repubblica", lingua: "it", feed: [f("https://www.repubblica.it/rss/homepage/rss2.0.xml")] },
  { id: "bbc", nome: "BBC", lingua: "en", feed: [bbc("world", "geopolitica"), bbc("business", "finanza"), bbc("technology", "ai")] },
  { id: "guardian", nome: "The Guardian", lingua: "en", feed: [f("https://www.theguardian.com/world/rss", "geopolitica")] },
  { id: "nyt", nome: "The New York Times", lingua: "en", feed: [nyt("World", "geopolitica"), nyt("Business", "finanza"), nyt("Technology", "ai")], spenta: true },
  { id: "ft", nome: "Financial Times", lingua: "en", feed: [f("https://www.ft.com/rss/home", "finanza")], spenta: true },
  { id: "economist", nome: "The Economist", lingua: "en", feed: [f("https://www.economist.com/latest/rss.xml")], spenta: true },
  { id: "politico", nome: "Politico Europe", lingua: "en", feed: [f("https://www.politico.eu/feed/", "geopolitica")], spenta: true },
  { id: "aljazeera", nome: "Al Jazeera", lingua: "en", feed: [f("https://www.aljazeera.com/xml/rss/all.xml")] },
  { id: "ars", nome: "Ars Technica", lingua: "en", feed: [f("https://feeds.arstechnica.com/arstechnica/index", "ai")] },
  { id: "mittr", nome: "MIT Technology Review", lingua: "en", feed: [f("https://www.technologyreview.com/feed/", "ai")] },
  { id: "stratechery", nome: "Stratechery", lingua: "en", feed: [f("https://stratechery.com/feed/", "ai")] },
  { id: "techcrunch", nome: "TechCrunch", lingua: "en", feed: [f("https://techcrunch.com/category/startups/feed/", "startup"), f("https://techcrunch.com/category/artificial-intelligence/feed/", "ai")] },
  { id: "eustartups", nome: "EU-Startups", lingua: "en", feed: [f("https://www.eu-startups.com/feed/", "startup")] },
  { id: "hdblog", nome: "HDblog", lingua: "it", feed: [f("https://www.hdblog.it/feed/", "consumer")] },
  { id: "verge", nome: "The Verge", lingua: "en", feed: [f("https://www.theverge.com/rss/index.xml", "consumer")] },
  { id: "ecommercenews", nome: "Ecommerce News Europe", lingua: "en", feed: [f("https://ecommercenews.eu/feed/", "ecommerce")] },
  { id: "dc360", nome: "Digital Commerce 360", lingua: "en", feed: [f("https://www.digitalcommerce360.com/feed/", "ecommerce")] },
  { id: "internetretailing", nome: "InternetRetailing", lingua: "en", feed: [f("https://internetretailing.net/feed/", "retail")] },
  { id: "distribuzione", nome: "Distribuzione Moderna", lingua: "it", feed: [f("https://distribuzionemoderna.info/comunicazione-marketing?format=feed&type=atom", "retail")] },
  { id: "gambero", nome: "Gambero Rosso", lingua: "it", feed: [f("https://www.gamberorosso.it/feed/", "food")] },
  { id: "fooddive", nome: "Food Dive", lingua: "en", feed: [f("https://www.fooddive.com/feeds/news/", "food")] },
  { id: "boxrox", nome: "BOXROX", lingua: "en", feed: [f("https://www.boxrox.com/feed/", "crossfit")] },
  { id: "leadershipfreak", nome: "Leadership Freak", lingua: "en", feed: [f("https://leadershipfreak.blog/feed/", "coaching")] },
]
