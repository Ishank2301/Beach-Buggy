import { useCallback, useEffect, useRef, useState } from 'react';
import { BeachBuggyEngine } from './game/engine';
import { buildHudSnapshot, createRaceSimulation } from './game/simulation';
import { BuggyId, GamePhase, RaceHudSnapshot, SavedProgress } from './game/types';
import { GameHud } from './components/GameHud';

type Profile = SavedProgress & { revision: number };

export default function App() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (location.hostname === 'ishank2301.github.io') {
      location.replace('https://ishank-tiki-buggy.vercel.app/' + location.search);
      return;
    }
    const controller = new AbortController();
    fetch('/api/progress', { signal: controller.signal, cache: 'no-store' })
      .then(response => {
        if (!response.ok) throw new Error();
        return response.json();
      })
      .then(setProfile)
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, []);
  if (profile) return <Race initial={profile} />;
  return (
    <main className="grid min-h-dvh place-content-center bg-[#1c3d52] p-8 text-center text-white">
      <h1 className="text-3xl font-bold">Tiki Buggy</h1>
      <p role="status">{failed ? 'Could not load your save. Check your connection.' : 'Loading your garage…'}</p>
      {failed && <button className="mt-4 rounded-xl bg-yellow-300 p-3 font-bold text-slate-900" onClick={() => location.reload()}>Try again</button>}
    </main>
  );
}

function Race({ initial }: { initial: Profile }) {
  const revision = useRef(initial.revision);
  const saves = useRef(Promise.resolve());
  const [saveError, setSaveError] = useState('');
  const saveProgress = useCallback((progress: SavedProgress) => {
    saves.current = saves.current.then(async () => {
      try {
        const response = await fetch('/api/progress', {
          method: 'PUT', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...progress, revision: revision.current }), keepalive: true,
        });
        if (response.status === 409) {
          setSaveError('A newer save exists. Reload to continue.');
          return;
        }
        if (!response.ok) throw new Error();
        revision.current = (await response.json()).revision;
        setSaveError('');
      } catch {
        setSaveError('Progress could not be saved. Check your connection and cookies.');
      }
    });
  }, []);

  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BeachBuggyEngine | null>(null);
  const progressRef = useRef<SavedProgress>(initial);

  const [selectedBuggy, setSelectedBuggy] = useState<BuggyId>(
    () => progressRef.current.selectedBuggy,
  );
  const [graphicsError, setGraphicsError] = useState(false);
  const [muted, setMuted] = useState(false);
  const [hud, setHud] = useState<RaceHudSnapshot>(() => {
    const initialSim = createRaceSimulation(
      progressRef.current.selectedBuggy,
      progressRef.current.bestTime,
      progressRef.current.totalCoins,
    );
    return buildHudSnapshot(initialSim);
  });

  const syncBodyState = useCallback((phase: GamePhase) => {
    document.body.dataset.state = phase;
  }, []);

  // Mount WebGLRenderer & Three.js engine once cleanly
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    syncBodyState('title');

    if (!document.createElement('canvas').getContext('webgl2')) {
      setGraphicsError(true);
      return;
    }

    const engine = new BeachBuggyEngine(
      container,
      progressRef.current.selectedBuggy,
      progressRef.current.bestTime,
      progressRef.current.totalCoins,
      {
        onHudUpdate: (snapshot) => {
          setHud(snapshot);
        },
        onPhaseChange: (phase) => {
          syncBodyState(phase);
        },
        onRaceSaved: (bestTime, totalCoins, won) => {
          progressRef.current = {
            ...progressRef.current,
            bestTime,
            totalCoins,
            wins: progressRef.current.wins + (won ? 1 : 0),
          };
          saveProgress(progressRef.current);
        },
      },
    );
    engineRef.current = engine;

    // Support ?autostart=1 to jump straight into active racing
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startRace(false);
    }

    const onGlobalMuteKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyM' && !e.repeat) {
        setMuted(engine.toggleMute());
      }
    };
    window.addEventListener('keydown', onGlobalMuteKey);

    return () => {
      window.removeEventListener('keydown', onGlobalMuteKey);
      engine.dispose();
      engineRef.current = null;
    };
  }, [syncBodyState, saveProgress]);

  const handleSelectBuggy = useCallback((id: BuggyId) => {
    setSelectedBuggy(id);
    progressRef.current = { ...progressRef.current, selectedBuggy: id };
    saveProgress(progressRef.current);
    engineRef.current?.selectBuggy(id);
  }, [saveProgress]);

  const handleStartRace = useCallback(() => {
    engineRef.current?.startRace();
  }, []);

  const handlePause = useCallback(() => {
    engineRef.current?.pauseRace();
  }, []);

  const handleResume = useCallback(() => {
    engineRef.current?.resumeRace();
  }, []);

  const handleRestart = useCallback(() => {
    engineRef.current?.startRace();
  }, []);

  const handleReturnToTitle = useCallback(() => {
    engineRef.current?.returnToTitle();
  }, []);

  const handleToggleMute = useCallback(() => {
    if (!engineRef.current) return;
    setMuted(engineRef.current.toggleMute());
  }, []);

  const handleTriggerPowerUp = useCallback(() => {
    engineRef.current?.triggerPowerUp();
  }, []);

  const handleTouchControl = useCallback(
    (control: 'left' | 'right' | 'forward' | 'backward' | 'drift', active: boolean) => {
      engineRef.current?.setTouchControl(control, active);
    },
    [],
  );

  if (graphicsError) {
    return (
      <main className="grid min-h-dvh place-content-center bg-[#1c3d52] p-8 text-center text-white">
        <h1 className="text-3xl font-bold">Tiki Buggy needs WebGL 2</h1>
        <p className="mt-4 max-w-md" role="alert">Enable hardware acceleration in your browser or try a different device, then reload the game.</p>
        <button className="mx-auto mt-6 rounded-xl bg-yellow-300 px-6 py-2 font-bold text-slate-900" onClick={() => window.location.reload()}>Reload</button>
      </main>
    );
  }

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#1c3d52]">
      {/* Dedicated isolated WebGL canvas mount so React HUD updates never tear down the 3D scene */}
      <div ref={mountRef} className="fixed inset-0 w-full h-full" />

      {saveError && <div role="alert" className="fixed top-2 left-2 right-16 z-50 rounded-xl bg-red-950 p-3 text-white">
        {saveError} <button className="underline" onClick={() => location.reload()}>Reload</button>
      </div>}
      <GameHud
        hud={hud}
        selectedBuggy={selectedBuggy}
        muted={muted}
        onSelectBuggy={handleSelectBuggy}
        onStartRace={handleStartRace}
        onPause={handlePause}
        onResume={handleResume}
        onRestart={handleRestart}
        onReturnToTitle={handleReturnToTitle}
        onToggleMute={handleToggleMute}
        onTriggerPowerUp={handleTriggerPowerUp}
        onTouchControl={handleTouchControl}
      />
    </main>
  );
}
