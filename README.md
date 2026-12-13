# Pass & Play Spielebox

Brett- und Kartenspiele: **Lokal** mit einem Handy, das reihum weitergegeben wird, oder **online** mit
mehreren Handys über Supabase Realtime. Vite + React 18 + Tailwind CSS 3.4, als PWA installierbar. Hervorgegangen aus der Single-File-Version `Pass & Play Spielebox.html` (bleibt als Referenz liegen).

```bash
npm install
npm run dev          # http://localhost:5173 (mit --host auch im WLAN fürs Handy erreichbar)
npm run build        # Produktions-Build nach dist/
npm test             # test:logic (~900 Partien headless) + test:online (Autorität, Gruppen-Spielwechsel, Netz-Simulation)
npm run typecheck    # prüft src/types, lib/supabase.ts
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

## Vertrag Spiel ↔ Host

Eine Spielansicht bekommt nur Props (`GameViewProps` in `src/types`) und greift nie direkt auf den Store zu:

- `gameState`: aktueller Zustand (reines JSON)
- `setGameState(next)`, `endTurn(next, { nextIndex, handover })`: immer mit fertigem Zustand, nie mit Funktionen
- `pause()`, `finish()`, `endSession()`, `recordGameResult(...)`
- `online`: `null` im Lokal-Modus, sonst `{ me, seat, isHost, sendIntent(name, args) }`

`GameHost` liefert diese Props aus dem lokalen Store, `OnlineGameHost` aus dem Online-Raum.

## Online-Modus (Supabase Realtime)

### Einrichten

1. Supabase-Projekt anlegen. Unter Project Settings → API stehen URL und `anon`/publishable Key.
2. Lokal: `.env.example` nach `.env.local` kopieren und ausfüllen. Auf Vercel: beide Variablen unter
   Settings → Environment Variables eintragen (Production + Preview) und neu deployen. Vite baut sie beim Build ein.
3. Optional, für die zentrale Statistik: `supabase/schema.sql` im SQL-Editor ausführen. Ohne die Tabellen
   funktioniert alles, Siege landen dann nur im localStorage.

Ohne Variablen erscheint „Online-Raum“ als „nicht eingerichtet“, der Lokal-Modus läuft unverändert.
Realtime braucht keine Tabellen: Räume sind reine Broadcast-/Presence-Channels (`pnp-room-<CODE>`).

Entwicklung ohne Supabase: `VITE_FAKE_REALTIME=1 npm run dev` simuliert Realtime zwischen Tabs desselben
Browsers (`window.__pnpFakeNet.down()/.up()` simuliert Funklöcher). Nicht im Produktions-Build enthalten.

### Ablauf

- **Gruppe statt Einzelraum**: Auf dem Startbildschirm „Gruppe erstellen“ oder „Gruppe beitreten“. Code (4 Zeichen,
  ohne verwechselbare Zeichen), Link `?room=CODE` und QR-Code bleiben für beliebig viele Spiele gleich.
  Raum-Status: `group_lobby` (gemeinsame Spielübersicht) → `setup` (Host wählt Regeln und Mitspieler, alle sehen es live)
  → `playing` → nach Spielende „Nochmal spielen“ (neue Partie, gleiche Spieler) oder „Anderes Spiel wählen“
  (alle Handys zurück in die Gruppen-Lobby). Nur der Host wählt und startet.
- **Gruppengröße**: Zu wenige für ein Spiel → Kachel abgedunkelt („Ab 3 Spielern“). Zu viele → der Host tippt an, wer
  mitspielt (er selbst spielt immer mit, weil sein Handy die Spiellogik führt); die anderen schauen live zu.
  Zuschauer sehen nur öffentliche Infos: keine UNO-Hände, keine Flotten, kein Impostor-Wort vor der Auflösung.
- **Host-autoritativ**: Der Ersteller hält den gültigen Stand (`room.version`). Mitspieler führen ihren Zug mit
  derselben reinen Logik aus (sofortige Anzeige) und senden `player_action` mit der Version, auf der er beruht.
  Der Host prüft: Ist der Absender dran (`games/<id>/online.js` → `actor`)? Ist die Version aktuell?
  Dann übernimmt er den Zug, erhöht die Version und broadcastet `room`. Abgelehnte Züge werden auf dem Handy
  durch den Host-Stand ersetzt.
- **Gleichzeitige Aktionen** (Flotte aufstellen, Rolle gesehen) sind *Intents*: Der Host rechnet sie selbst aus.
- **Reconnect**: Der Kanal baut sich mit Backoff neu auf (auch bei `online`/Sichtbarkeitswechsel). Wer neu lädt,
  kommt über localStorage automatisch in den Raum zurück und fragt per `hello` den Stand an. Unbestätigte
  eigene Züge werden nach dem Neuverbinden erneut gesendet. Lädt der Host neu, stellt er den Raum aus seinem
  Speicher wieder her.
- **Logik**: `src/online/authority.js` (rein, getestet in `scripts/test-online.mjs`), `connection.js` (Channel),
  `OnlineProvider.jsx` (React-Zustand), `cloudStats.js` (Supabase-Tabellen mit Warteschlange bei Ausfall).

### Grenzen

- Der vollständige Spielstand geht an alle Handys, die Oberfläche zeigt nur die eigenen Geheimnisse
  (UNO-Hand, Impostor-Rolle, Flotte). Wer die Entwicklerwerkzeuge öffnet, könnte mehr sehen: für Freunde ok,
  nicht für Turniere.
- Ohne Host läuft nichts weiter: Verlässt der Host die Gruppe, endet sie für alle.
- Ticking Bomb: Die Zündschnur misst der Host. Gehen die Uhren der Handys stark auseinander, kann die
  Anzeige etwas abweichen.
- Die RLS-Regeln in `schema.sql` sind absichtlich offen (jeder mit dem Key darf lesen und eintragen).
