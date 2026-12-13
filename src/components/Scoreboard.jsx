import { useEffect, useMemo, useState } from 'react';
import { Flame, RotateCcw, Trophy, UserRound } from 'lucide-react';
import { Button, FOCUS_RING } from './ui/Button.jsx';
import { AppHeader, Page } from './ui/Page.jsx';
import { PlayerAvatar } from './ui/PlayerAvatar.jsx';
import { ConfirmSheet } from './ui/Sheet.jsx';
import { getGame, getGames } from '../games/registry.js';
import { INK_ON_COLOR } from '../lib/config.js';
import { cx, hexA } from '../lib/utils.js';
import { profileAsPlayer } from '../store/profiles.js';
import { scoreboardRows } from '../store/scoreboard.js';
import { useStore } from '../store/StoreProvider.jsx';
import { cloudEnabled, loadCloudStats } from '../online/cloudStats.js';

/* ---------- Scoreboard ---------- */

const PLACE_COLORS = { 1: '#FFD23F', 2: '#C5CCE0', 3: '#E0A070' };

function ScoreboardScreen({ onBack, onProfiles }) {
  const { state, actions } = useStore();
  const games = getGames().filter((g) => g.status === 'ready');
  const gameIds = games.map((g) => g.id);
  const [tab, setTab] = useState('all');
  const [confirmReset, setConfirmReset] = useState(false);
  /* Quelle: 'local' = dieses Gerät (localStorage), 'cloud' = Online-Gruppe (Supabase, falls eingerichtet). */
  const [source, setSource] = useState('local');
  const [cloud, setCloud] = useState({ status: 'idle', data: null, error: null });
  useEffect(() => {
    if (source !== 'cloud') return undefined;
    let alive = true;
    setCloud((c) => ({ ...c, status: 'loading' }));
    loadCloudStats()
      .then((data) => { if (alive) setCloud({ status: 'ok', data, error: null }); })
      .catch((e) => { if (alive) setCloud({ status: 'error', data: null, error: e && e.message ? e.message : String(e) }); });
    return () => { alive = false; };
  }, [source]);
  const useCloud = source === 'cloud' && cloud.status === 'ok';
  const srcProfiles = useCloud ? cloud.data.profiles : state.profiles;
  const srcStats = useCloud ? cloud.data.stats : state.stats;
  const rows = useMemo(() => scoreboardRows(srcProfiles, srcStats, tab, gameIds), [srcProfiles, srcStats, tab]);
  const tabGame = tab === 'all' ? null : getGame(tab);
  const scopeName = tabGame ? tabGame.title : 'allen Spielen';

  return (
    <Page
      header={
        <>
          <AppHeader title="Scoreboard" subtitle={source === 'cloud' ? 'Online-Gruppe · alle Geräte' : 'Siege pro Profil'} onBack={onBack} />
          {cloudEnabled() && (
            <div role="radiogroup" aria-label="Statistik-Quelle" className="mx-4 mb-3 grid shrink-0 grid-cols-2 gap-1 rounded-2xl border border-line bg-ink/60 p-1">
              {[{ id: 'local', label: 'Dieses Gerät' }, { id: 'cloud', label: 'Online-Gruppe' }].map((o) => (
                <button
                  key={o.id}
                  type="button"
                  role="radio"
                  aria-checked={source === o.id}
                  data-score-source={o.id}
                  onClick={() => setSource(o.id)}
                  className={cx('min-h-11 rounded-xl text-sm font-extrabold transition active:scale-[0.97]', source === o.id ? 'bg-accent text-onaccent' : 'text-fg', FOCUS_RING)}
                >
                  {o.label}
                </button>
              ))}
            </div>
          )}
          <div role="tablist" aria-label="Spiel wählen" className="hand-scroll flex shrink-0 gap-2 overflow-x-auto px-4 pb-3">
            {[{ id: 'all', title: 'Gesamt' }].concat(games.map((g) => ({ id: g.id, title: g.title }))).map((t) => {
              const on = t.id === tab;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  id={'tab-' + t.id}
                  aria-selected={on}
                  onClick={() => setTab(t.id)}
                  className={cx(
                    'h-12 shrink-0 whitespace-nowrap rounded-full border-2 px-5 text-base font-bold transition active:scale-95',
                    on ? 'border-accent bg-accent text-onaccent' : 'border-line bg-surface text-fg',
                    FOCUS_RING
                  )}
                >
                  {t.title}
                </button>
              );
            })}
          </div>
        </>
      }
    >
      <div role="tabpanel" aria-labelledby={'tab-' + tab}>
        {source === 'cloud' && cloud.status === 'loading' && <p role="status" className="mb-3 text-center text-sm font-bold text-muted">Lade Online-Statistik …</p>}
        {source === 'cloud' && cloud.status === 'error' && (
          <p role="alert" data-cloud-error className="mb-3 rounded-2xl border border-danger/50 bg-danger/10 px-3 py-2 text-sm font-semibold leading-snug">
            Online-Statistik nicht erreichbar ({cloud.error}). Angezeigt werden die Werte dieses Geräts. Tipp: supabase/schema.sql im Supabase-Projekt ausführen.
          </p>
        )}
        {rows.length === 0 ? (
          <section className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-line bg-surface px-5 py-8 text-center">
            <span className="flex size-16 items-center justify-center rounded-full bg-raised"><Trophy size={32} aria-hidden="true" className="text-accent" /></span>
            <h2 className="font-display text-xl font-extrabold">Noch keine Partien</h2>
            <p className="text-sm leading-relaxed text-muted">
              {state.profiles.length === 0
                ? 'Lege Profile an. Sobald eine Partie mit Profilen zu Ende geht, erscheint hier die Rangliste.'
                : 'Sobald eine Partie ' + (tabGame ? 'in ' + tabGame.title + ' ' : '') + 'mit Profilen zu Ende geht, erscheint hier die Rangliste.'}
            </p>
            {state.profiles.length === 0 && <Button variant="secondary" icon={UserRound} fit onClick={onProfiles} className="px-5">Profile anlegen</Button>}
          </section>
        ) : (
          <>
            <ol aria-label={'Rangliste ' + (tabGame ? tabGame.title : 'Gesamt')} className="flex flex-col gap-2">
              {rows.map((r) => {
                const medal = PLACE_COLORS[r.place];
                return (
                  <li
                    key={r.profile.id}
                    data-rank={r.place}
                    data-profile-row={r.profile.id}
                    className="flex items-center gap-2.5 rounded-2xl border bg-surface p-2 pr-3"
                    style={medal ? { borderColor: hexA(medal, 0.75), background: 'linear-gradient(90deg, ' + hexA(medal, 0.14) + ', transparent 70%), rgb(var(--surface-rgb))' } : { borderColor: 'rgb(var(--line-rgb))' }}
                  >
                    <span
                      className="flex size-9 shrink-0 items-center justify-center rounded-full font-display text-lg font-extrabold"
                      style={{ background: medal || 'rgb(var(--raised-rgb))', color: medal ? INK_ON_COLOR : 'rgb(var(--muted-rgb))' }}
                      aria-label={'Platz ' + r.place}
                    >
                      {r.place}
                    </span>
                    <PlayerAvatar player={profileAsPlayer(r.profile)} size={44} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className="truncate text-base font-bold">{r.profile.name}</span>
                        {r.streak >= 2 && (
                          <span aria-label={'Serie: ' + r.streak + ' Siege in Folge'} className="flex shrink-0 items-center gap-0.5 rounded-full bg-accent/15 px-1.5 py-0.5 text-[11px] font-extrabold text-accent">
                            <Flame size={12} aria-hidden="true" />{r.streak}
                          </span>
                        )}
                      </span>
                      <span className="flex flex-wrap gap-x-2 text-xs leading-snug text-muted">
                        <span>{r.gamesPlayed + (r.gamesPlayed === 1 ? ' Partie' : ' Partien')}</span>
                        <span aria-label={'Gewinnquote ' + r.rate + ' Prozent'}>{r.rate} % Gewinnquote</span>
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-col items-center leading-none">
                      <span data-wins className="font-display text-2xl font-extrabold tabular-nums">{r.wins}</span>
                      <span className="mt-0.5 text-[11px] font-bold uppercase tracking-wider text-muted">{r.wins === 1 ? 'Sieg' : 'Siege'}</span>
                    </span>
                  </li>
                );
              })}
            </ol>
            {!useCloud && <div className="mt-3 flex justify-center">
              <Button variant="ghost" icon={RotateCcw} fit onClick={() => setConfirmReset(true)} className="px-4">
                {tabGame ? 'Statistiken zurücksetzen' : 'Alle Statistiken zurücksetzen'}
              </Button>
            </div>}
          </>
        )}
      </div>

      <ConfirmSheet
        open={confirmReset}
        title="Statistiken zurücksetzen?"
        message={'Alle Siege, Partien und Serien in ' + scopeName + ' werden gelöscht. Die Profile bleiben erhalten. Das lässt sich nicht rückgängig machen.'}
        confirmLabel="Zurücksetzen"
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => { actions.resetStats(tabGame ? tabGame.id : null); setConfirmReset(false); }}
      />
    </Page>
  );
}

export { PLACE_COLORS, ScoreboardScreen };
