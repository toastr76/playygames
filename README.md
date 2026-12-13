# Pass & Play Spielebox

Brett- und Kartenspiele für ein Handy, das reihum weitergegeben wird. Vite + React 18 + Tailwind CSS 3.4,
als PWA installierbar. Hervorgegangen aus der Single-File-Version `Pass & Play Spielebox.html` (bleibt als Referenz liegen).

```bash
npm install
npm run dev          # http://localhost:5173 (mit --host auch im WLAN fürs Handy erreichbar)
npm run build        # Produktions-Build nach dist/
npm run test:logic   # spielt ~900 Partien headless mit den reinen Logik-Modulen durch
npm run typecheck    # prüft src/types
```

## Struktur

```
src/
  main.jsx              Einstieg: CSS, Spiele registrieren, Store, App
  App.jsx               Navigation (Start, Lobby, Profile, Scoreboard, Spiel)
  index.css             Design-Tokens, Tailwind, Animationen
  types/index.ts        gemeinsame Datenstrukturen (Player, Profile, Stats, Session, GameDefinition,
                        GameViewProps, gameState je Spiel)
  lib/                  config (Farben, Figuren, Limits), utils, haptics (Vibration)
  hooks/                useViewport, useElementSize, useNow, useReportResult
  store/                storage (localStorage mit In-Memory-Fallback), profiles, roster,
                        scoreboard, hydrate (Laden/Säubern), reducer, StoreProvider (Persistenz)
  components/           HomeScreen, Lobby (Spieler-Setup), RulesCard, ProfileManager, Scoreboard,
                        PassThePhone (Sichtschutz), GameHost, ErrorBoundary, RotateHint, ui/*
  games/
    registry.js         registerGame / getGame
    index.js            registriert alle Spiele (Reihenfolge = Kacheln)
    <id>/logic.js       reine Spiellogik, ohne React/DOM, JSON-fähige Zustände
    <id>/*Game.jsx      Oberfläche
    <id>/*Cover.jsx     Kachelbild
    <id>/index.js       Registrierung mit Regeln und Texten
```

Spiele: `uno`, `maedn`, `kniffel`, `tictactoe`, `connect4`, `tickingbomb` (+ `audio.js`), `impostor`, `battleship`.

## Vertrag Spiel ↔ Host (Grundlage für Online-Multiplayer)

Eine Spielansicht bekommt nur Props (`GameViewProps` in `src/types`) und greift nie direkt auf den Store zu:

- `gameState`: aktueller Zustand (reines JSON)
- `setGameState(next)`, `endTurn(next, { nextIndex, handover })`: immer mit fertigem Zustand, nie mit Funktionen
- `pause()`, `finish()`, `endSession()`, `recordGameResult(...)`

Heute stellt `GameHost` diese Props aus dem lokalen Store bereit. Für Supabase Realtime kann ein
`OnlineGameHost` dieselben Props liefern: `setGameState`/`endTurn` schicken den neuen Zustand an den Channel,
eingehende Zustände landen in `gameState`. Die Logik-Module haben explizite `.js`-Imports und hängen nur
von `lib/utils.js` ab, sie laufen also auch in Node oder Deno (Supabase Edge Functions).
