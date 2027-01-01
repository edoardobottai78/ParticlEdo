import type { Metadata, Viewport } from "next"
import Link from "next/link"
import "./stile.css"

export const metadata: Metadata = { title: { default: "ParticlEdo", template: "%s · ParticlEdo" }, description: "Le notizie, viste da più testate", robots: { index: false } }
export const viewport: Viewport = { themeColor: [{ media: "(prefers-color-scheme: light)", color: "#f6f7f5" }, { media: "(prefers-color-scheme: dark)", color: "#12161a" }] }

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="it"><body>
    <header className="testa"><Link href="/" className="nome">Particl<b>Edo</b></Link>
      <nav><Link href="/">Oggi</Link><Link href="/tutte">Tutte</Link><Link href="/podcast">Podcast</Link><Link href="/report">Report</Link><Link href="/seguiti">Seguiti</Link><Link href="/fonti">Fonti</Link><Link href="/stile">Stile</Link></nav></header>
    <main>{children}</main>
  </body></html>
}
