import { useState } from 'react';
import { ChevronDown, ChevronUp, Info } from 'lucide-react';
import { FOCUS_RING } from './ui/Button.jsx';
import { resolveRules } from '../games/registry.js';
import { cx } from '../lib/utils.js';
import { useStore } from '../store/StoreProvider.jsx';

function RuleSwitch({ game, rule, on, readOnly }) {
  const { actions } = useStore();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={readOnly}
      onClick={() => { if (!readOnly) actions.setRule(game.id, rule.id, !on); }}
      className={cx('flex min-h-[64px] w-full items-center gap-3 rounded-2xl px-2 py-2 text-left transition active:bg-raised', FOCUS_RING)}
    >
      <span className="min-w-0 flex-1">
        <span className="block text-base font-bold">{rule.title}</span>
        <span className="block text-[13px] leading-snug text-muted">{rule.description}</span>
      </span>
      <span className={cx('w-8 shrink-0 text-right text-sm font-extrabold', on ? 'text-accent' : 'text-muted')}>{on ? 'An' : 'Aus'}</span>
      <span className={cx('relative h-8 w-14 shrink-0 rounded-full border transition-colors', on ? 'border-accent bg-accent' : 'border-line bg-raised')}>
        <span className={cx('absolute top-0.5 size-6 rounded-full transition-all', on ? 'left-[26px] bg-onaccent' : 'left-0.5 bg-muted')} />
      </span>
    </button>
  );
}

/* Auswahl-Regel: Segment-Schalter mit 2 bis 3 Optionen, darunter die Erklärung der gewählten Option. */
function RuleChoice({ game, rule, value, playerCount, readOnly }) {
  const { state, actions } = useStore();
  const count = Number.isInteger(playerCount) ? playerCount : state.players.length;
  const fits = (o) => !o.minPlayers || count >= o.minPlayers;
  const chosen = rule.options.find((o) => o.id === value) || rule.options[0];
  /* Ist die gespeicherte Option für die aktuelle Spielerzahl nicht erlaubt, gilt die Standardoption. */
  const current = fits(chosen) ? chosen : (rule.options.find((o) => o.id === rule.default && fits(o)) || rule.options.find(fits) || chosen);
  const locked = rule.options.filter((o) => !fits(o));
  return (
    <div className="px-2 pb-2 pt-1.5" role="radiogroup" aria-label={rule.title}>
      <p className="text-base font-bold">{rule.title}</p>
      <div className="mt-2 grid gap-1 rounded-2xl border border-line bg-ink/60 p-1" style={{ gridTemplateColumns: 'repeat(' + rule.options.length + ', minmax(0, 1fr))' }}>
        {rule.options.map((o) => {
          const on = o.id === current.id;
          return (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={readOnly || !fits(o)}
              onClick={() => { if (!readOnly) actions.setRule(game.id, rule.id, o.id); }}
              className={cx(
                'flex min-h-12 items-center justify-center rounded-xl px-1.5 text-center text-sm font-extrabold leading-tight transition active:scale-[0.97] disabled:opacity-40',
                on ? 'bg-accent text-onaccent' : 'text-fg',
                FOCUS_RING
              )}
            >
              {o.label}
            </button>
          );
        })}
      </div>
      <p className="mt-1.5 text-[13px] leading-snug text-muted">{current.description || rule.description}</p>
      {locked.length > 0 && <p data-rule-locked className="mt-1 text-[13px] leading-snug text-muted">{locked.map((o) => o.label + ' ab ' + o.minPlayers + ' Spielern').join(' · ')}</p>}
    </div>
  );
}

function RuleInfo({ rule }) {
  return (
    <div data-rule-info={rule.id} className="flex items-start gap-3 px-2 py-2">
      <Info size={20} aria-hidden="true" className="mt-0.5 shrink-0 text-muted" />
      <p className="min-w-0 flex-1">
        <span className="block text-base font-bold">{rule.title}</span>
        <span className="block text-[13px] leading-snug text-muted">{rule.description}</span>
      </p>
    </div>
  );
}

/* playerCount: Spielerzahl für Optionen mit minPlayers (Online-Raum: Teilnehmer statt lokaler Rundenliste). */
/* values + readOnly: fremde Regelwahl nur anzeigen (Online-Mitspieler sehen die Wahl des Hosts live). */
function RulesCard({ game, playerCount, values: fixed, readOnly }) {
  const { state } = useStore();
  const [showInfo, setShowInfo] = useState(false);
  const values = resolveRules(game, fixed || state.rules[game.id]);
  return (
    <section className="mb-3 rounded-3xl border border-line bg-surface p-2" aria-label={game.title + '-Regeln'}>
      <h2 className="px-2 pb-1 pt-1.5 text-sm font-extrabold uppercase tracking-[0.18em] text-muted">{game.title}-Regeln</h2>
      {game.rules.map((rule) => {
        if (rule.type === 'info') return <RuleInfo key={rule.id} rule={rule} />;
        if (rule.type === 'choice') return <RuleChoice key={rule.id} game={game} rule={rule} value={values[rule.id]} playerCount={playerCount} readOnly={readOnly} />;
        return <RuleSwitch key={rule.id} game={game} rule={rule} on={values[rule.id]} readOnly={readOnly} />;
      })}
      {game.rulesSummary.length > 0 && (
        <>
          <button
            type="button"
            aria-expanded={showInfo}
            onClick={() => setShowInfo((v) => !v)}
            className={cx('flex min-h-12 w-full items-center justify-between rounded-2xl px-2 text-sm font-bold text-muted', FOCUS_RING)}
          >
            So wird gespielt
            {showInfo ? <ChevronUp size={20} aria-hidden="true" /> : <ChevronDown size={20} aria-hidden="true" />}
          </button>
          {showInfo && (
            <ul className="flex flex-col gap-1.5 px-2 pb-2 text-[13px] leading-snug text-muted">
              {game.rulesSummary.map((line) => <li key={line} className="flex gap-2"><span aria-hidden="true">•</span><span>{line}</span></li>)}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

export { RuleSwitch, RuleChoice, RuleInfo, RulesCard };
