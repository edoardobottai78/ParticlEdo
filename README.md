# ParticlEdo

Lettore di notizie personale: raccoglie le testate scelte, unisce gli articoli sullo stesso evento, li riassume nel tuo stile e confronta come li raccontano le testate.

## Avvio

```bash
npm install
cp .env.example .env.local   # inserisci le chiavi
npm run dev                  # http://localhost:3000, poi premi Aggiorna
```

Serve Node 22.18 o successivo. In locale i dati stanno nella cartella `.dati`. Online (Vercel) servono anche `DATABASE_URL`, `APP_PASSWORD` e `CRON_SECRET`; l'aggiornamento automatico parte ogni giorno alle 5 UTC.

## Come funziona

1. `src/lib/raccolta.ts` legge i feed delle testate attive e conserva gli articoli delle ultime 48 ore.
   I 10 temi sono in `src/lib/temi.ts` e le testate di ogni tema in `src/lib/testate.ts`. I temi dove si pubblica poco coprono due settimane.
2. `src/lib/gruppi.ts` li raggruppa per evento con le parole in comune. Claude traduce prima titoli e sommari inglesi, così si uniscono a quelli italiani, e poi decide le coppie incerte.
3. `src/lib/ai.ts` chiede a Claude sintesi e confronto per le notizie di almeno due testate, e toglie gli articoli fuori posto. `MAX_ANALISI_GIORNO` limita la spesa di quelle automatiche. "Sintesi AI" riassume su richiesta un singolo articolo.
4. `src/lib/oggi.ts` sceglie per la pagina iniziale fino a 3 notizie per tema, più quelle in primo piano. La selezione vale per tutta la giornata; il resto sta in "Tutte".
5. `src/lib/podcast.ts` cerca podcast ed episodi nel catalogo di Apple, legge gli episodi dei podcast seguiti e li collega alle notizie. `src/lib/suggerimenti.ts` propone ogni giorno episodi sulle notizie principali e podcast attivi sui temi, e riassume gli episodi che pubblicano una trascrizione. L'audio si ascolta nell'app, in streaming dal sito del podcast, o su Spotify: con `SPOTIFY_CLIENT_ID` e `SPOTIFY_CLIENT_SECRET` si apre l'episodio, senza si apre la ricerca.
6. `src/lib/report.ts` scrive un report da più notizie. `src/lib/itoedo.ts` salva notizie e report come note in ItoEdo, se ci sono `ITOEDO_URL` e `ITOEDO_CHIAVE`. Da lì ItoEdo le può esportare su Notion.

Il testo completo si legge dalla pagina, anche dentro l'app, solo quando l'articolo non è dichiarato a pagamento. Altrimenti si usa il sommario del feed. New York Times, Financial Times ed Economist nascono spente: si attivano dalla pagina Fonti.

## Controlli

```bash
npm test             # logica, con dati finti
npm run typecheck
npm run prova-feed   # legge i feed veri e stampa i raggruppamenti, senza chiavi
node --env-file=.env.local scripts/prova-feed.ts --traduci   # lo stesso con la traduzione: usa la chiave Claude
```
