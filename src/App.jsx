import { useEffect, useState } from 'react';
import { GameHost } from './components/GameHost.jsx';
import { HomeScreen } from './components/HomeScreen.jsx';
import { SetupScreen } from './components/Lobby.jsx';
import { ProfilesScreen } from './components/ProfileManager.jsx';
import { RotateHint } from './components/RotateHint.jsx';
import { ScoreboardScreen } from './components/Scoreboard.jsx';
import { useStore } from './store/StoreProvider.jsx';
import { useOnline } from './online/OnlineProvider.jsx';
import { RoomScreen } from './components/online/RoomScreen.jsx';

function App() {
  const { state, actions } = useStore();
  const online = useOnline();
  /* Mit ?room=CODE im Link oder einem gespeicherten Online-Raum direkt in den Raum. */
  const [route, setRoute] = useState(() => (online.active || online.initialCode ? { name: 'room' } : { name: 'home' }));

  useEffect(() => {
    try {
      const orientation = window.screen && window.screen.orientation;
      if (orientation && orientation.lock) {
        const result = orientation.lock('portrait');
        if (result && result.catch) result.catch(() => {});
      }
    } catch (e) {
      /* Orientierungssperre ist nur als installierte App erlaubt */
    }
  }, []);

  const view = route.name === 'game' && !state.session ? { name: 'home' } : route;
  const goHome = () => setRoute({ name: 'home' });

  let content;
  if (view.name === 'setup') {
    content = (
      <SetupScreen
        gameId={view.gameId}
        onBack={goHome}
        onStarted={() => setRoute({ name: 'game' })}
        onProfiles={() => setRoute({ name: 'profiles', back: view })}
      />
    );
  } else if (view.name === 'room' || (view.name === 'home' && online.active)) {
    /* In einer Online-Gruppe ist der Startbildschirm die gemeinsame Gruppen-Lobby. */
    content = (
      <RoomScreen
        mode={view.mode}
        onHome={goHome}
        onProfiles={() => setRoute({ name: 'profiles' })}
        onScoreboard={() => setRoute({ name: 'scoreboard' })}
      />
    );
  } else if (view.name === 'profiles') {
    content = <ProfilesScreen onBack={() => setRoute(view.back || { name: 'home' })} />;
  } else if (view.name === 'scoreboard') {
    content = <ScoreboardScreen onBack={goHome} onProfiles={() => setRoute({ name: 'profiles', back: view })} />;
  } else if (view.name === 'game') {
    content = <GameHost session={state.session} onHome={goHome} />;
  } else {
    content = (
      <HomeScreen
        onPickGame={(game) => setRoute({ name: 'setup', gameId: game.id })}
        onEditPlayers={() => setRoute({ name: 'setup', gameId: null })}
        onProfiles={() => setRoute({ name: 'profiles' })}
        onScoreboard={() => setRoute({ name: 'scoreboard' })}
        onRoom={(mode) => setRoute({ name: 'room', mode })}
        onResume={() => { actions.prepareResume(); setRoute({ name: 'game' }); }}
      />
    );
  }

  return (
    <div
      className="app-root relative mx-auto flex w-full max-w-[480px] select-none flex-col overflow-hidden sm:border-x sm:border-line"
      onContextMenu={(e) => { if (!(e.target instanceof HTMLInputElement)) e.preventDefault(); }}
    >
      <main key={(online.active && (view.name === 'home' || view.name === 'room') ? 'room' : view.name) + (view.gameId || '')} className="anim-screen h-full min-h-0">{content}</main>
      <RotateHint />
    </div>
  );
}

export default App;
