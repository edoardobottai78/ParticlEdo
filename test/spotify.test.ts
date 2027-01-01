import test from "node:test"
import assert from "node:assert/strict"
const { linkSpotify } = await import("../src/lib/spotify.ts")

test("apre l'episodio giusto, altrimenti la ricerca", async () => {
  const r = { cosa: "episodes" as const, titolo: "Cosa succede a Cuba?", podcast: "Mondo", data: "2027-01-01T08:00:00Z" }, ricerca = "https://open.spotify.com/search/Cosa%20succede%20a%20Cuba%3F%20Mondo/episodes"
  delete process.env.SPOTIFY_CLIENT_ID; assert.equal(await linkSpotify(r), ricerca)
  process.env.SPOTIFY_CLIENT_ID = "a"; process.env.SPOTIFY_CLIENT_SECRET = "b"
  let items: unknown[] = [], chiamate: string[] = [], stato = 200
  globalThis.fetch = (async (u: string) => { chiamate.push(u); return u.includes("/token") ? Response.json({ access_token: "t", expires_in: 3600 }) : Response.json({ episodes: { items } }, { status: stato }) }) as typeof fetch
  const e = (name: string, release_date: string, n: number) => ({ name, release_date, external_urls: { spotify: `https://open.spotify.com/episode/${n}` } })
  items = [null, e("Altro", "2027-01-01", 1), e("Cosa succede a Cuba?", "2024-01-01", 2)]
  assert.equal(await linkSpotify(r), ricerca)
  items.push(e("Cosa succede a Cuba", "2026-12-31", 3))
  assert.equal(await linkSpotify(r), "https://open.spotify.com/episode/3")
  assert.equal(chiamate.filter(u => u.includes("/token")).length, 1)
  chiamate = []; await linkSpotify(r); assert.equal(chiamate.length, 0)
  stato = 429; assert.match(await linkSpotify({ ...r, titolo: "Nuovo" }), /\/search\//)
})
