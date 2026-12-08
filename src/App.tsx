import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { SoundEngine } from './audio/soundEngine';
import { GameHud } from './components/GameHud';
import { MenuScreens, OfflineIndicator } from './components/MenuScreens';
import { TouchControls } from './components/TouchControls';
import {
  clearUserScoresInDatabase,
  fetchGlobalLeaderboardFromDatabase,
  saveMatchToDatabase,
  syncPreferencesWithDatabase,
  syncUserWithDatabase,
} from './api/postgresClient';
import { auth, signInWithGoogle, signOutGoogle } from './firebase/firebaseClient';
import {
  clearHighScores,
  loadCustomization,
  loadHighScores,
  loadProgress,
  loadSettings,
  recordGameProgress,
  saveCustomization,
  saveHighScore,
  saveSettings,
} from './storage/gameStorage';
import { SnakeEngine } from './three/SnakeEngine';
import {
  CloudLeaderboardEntry,
  GameHudState,
  GameOverSummary,
  GameSettings,
  HighScoreEntry,
  PlayerProgress,
  ScreenId,
  SnakeCustomization,
} from './types/game';

const INITIAL_HUD: GameHudState = {
  score: 0,
  highScore: 0,
  level: 1,
  foodsEaten: 0,
  length: 14,
  lives: 1,
  maxLives: 1,
  speedPercent: 0,
  multiplier: 1,
  multiplierTimer: 0,
  bonusActive: false,
  bonusTimeLeft: 0,
  lastFoodLabel: null,
  isNewRecord: false,
  elapsedSec: 0,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SnakeEngine | null>(null);
  const soundRef = useRef<SoundEngine | null>(null);
  const swipeOriginRef = useRef<{ x: number; y: number } | null>(null);

  const [screen, setScreen] = useState<ScreenId>('home');
  const screenRef = useRef<ScreenId>('home');

  // Firebase Auth & Cloud Sync State
  const [user, setUser] = useState<User | null>(null);
  const userRef = useRef<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [cloudSyncing, setCloudSyncing] = useState(false);

  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [customization, setCustomization] = useState<SnakeCustomization>(() => loadCustomization());
  const [highScores, setHighScores] = useState<HighScoreEntry[]>(() => loadHighScores());
  const [globalLeaderboard, setGlobalLeaderboard] = useState<CloudLeaderboardEntry[]>([]);
  const [progress, setProgress] = useState<PlayerProgress>(() => loadProgress());
  const [hud, setHud] = useState<GameHudState>(() => ({
    ...INITIAL_HUD,
    highScore: loadHighScores()[0]?.score ?? 0,
  }));
  const [gameOverSummary, setGameOverSummary] = useState<GameOverSummary | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [exportingGlb, setExportingGlb] = useState(false);

  useEffect(() => {
    screenRef.current = screen;
  }, [screen]);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const customRef = useRef(customization);
  customRef.current = customization;
  const highScoresRef = useRef(highScores);
  highScoresRef.current = highScores;
  const progressRef = useRef(progress);
  progressRef.current = progress;

  // Listen to Firebase Auth state changes and sync with PostgreSQL
  useEffect(() => {
    let active = true;

    const unsubAuth = onAuthStateChanged(auth, async (nextUser) => {
      if (!active) return;
      setUser(nextUser);
      userRef.current = nextUser;
      setAuthReady(true);

      if (nextUser) {
        setCloudSyncing(true);
        try {
          const [dbData, leaderboard] = await Promise.all([
            syncUserWithDatabase(
              nextUser,
              progressRef.current,
              customRef.current,
              settingsRef.current,
            ),
            fetchGlobalLeaderboardFromDatabase(nextUser),
          ]);
          if (!active || userRef.current?.uid !== nextUser.uid) return;

          setProgress(dbData.progress);
          setCustomization(dbData.customization);
          setSettings(dbData.settings);
          setHighScores(dbData.scores);
          setGlobalLeaderboard(leaderboard);

          saveCustomization(dbData.customization);
          saveSettings(dbData.settings);

          const topScore = Math.max(dbData.scores[0]?.score ?? 0, dbData.progress.bestScore);
          engineRef.current?.applySnakeCustomization(dbData.customization);
          engineRef.current?.updateSettings(dbData.settings);
          engineRef.current?.setHighScore(topScore);
          soundRef.current?.syncSettings(dbData.settings, dbData.customization.environmentId);
        } catch (err) {
          console.error('Database sync error:', err);
        } finally {
          if (active) setCloudSyncing(false);
        }
      } else {
        // Reverted to local profile on sign-out
        const localScores = loadHighScores();
        const localProg = loadProgress();
        setHighScores(localScores);
        setGlobalLeaderboard([]);
        setProgress(localProg);
        engineRef.current?.setHighScore(localScores[0]?.score ?? 0);
      }
    });

    return () => {
      active = false;
      unsubAuth();
    };
  }, []);

  // Refresh global leaderboard when opening records screen
  useEffect(() => {
    if (screen === 'records' && user) {
      fetchGlobalLeaderboardFromDatabase(user)
        .then((entries) => setGlobalLeaderboard(entries))
        .catch((err) => console.error('Leaderboard refresh error:', err));
    }
  }, [screen, user]);

  // Initialize SoundEngine & Three.js SnakeEngine once
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const sound = new SoundEngine();
    sound.syncSettings(settingsRef.current, customRef.current.environmentId);
    soundRef.current = sound;

    const bestScore = highScoresRef.current[0]?.score ?? 0;
    const engine = new SnakeEngine(
      mount,
      settingsRef.current,
      customRef.current,
      bestScore,
      sound,
      {
        onHudUpdate: (nextHud) => setHud(nextHud),
        onGameOver: (summary) => {
          const entry: HighScoreEntry = {
            id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            score: summary.score,
            level: summary.level,
            foodsEaten: summary.foodsEaten,
            difficultyId: summary.difficultyId,
            environmentId: summary.environmentId,
            speciesId: customRef.current.speciesId,
            durationSec: summary.durationSec,
            dateIso: new Date().toISOString(),
          };

          const { entries, isNewRecord } = saveHighScore(entry);
          const nextProg = recordGameProgress(
            summary.foodsEaten,
            summary.level,
            summary.score,
            summary.durationSec,
          );
          setProgress(nextProg);

          const activeUser = userRef.current;
          if (activeUser) {
            setCloudSyncing(true);
            saveMatchToDatabase(activeUser, entry, customRef.current, settingsRef.current)
              .then(async (saved) => {
                if (userRef.current?.uid !== activeUser.uid) return;
                setProgress(saved.progress);
                setHighScores(saved.scores);
                const top = Math.max(saved.scores[0]?.score ?? 0, saved.progress.bestScore);
                engineRef.current?.setHighScore(top);
                const leaderboard = await fetchGlobalLeaderboardFromDatabase(activeUser);
                if (userRef.current?.uid === activeUser.uid) {
                  setGlobalLeaderboard(leaderboard);
                }
              })
              .catch((e) => console.error('Failed to save match to PostgreSQL:', e))
              .finally(() => setCloudSyncing(false));
          } else {
            setHighScores(entries);
          }

          setGameOverSummary({
            ...summary,
            highScore: Math.max(nextProg.bestScore, entries[0]?.score ?? 0, summary.score),
            isNewRecord,
          });
          setScreen('gameover');
        },
        onContextLost: (lost) => setContextLost(lost),
      },
    );
    engineRef.current = engine;

    return () => {
      engine.dispose();
      sound.dispose();
      engineRef.current = null;
      soundRef.current = null;
    };
  }, []);

  const handleGoogleLogin = useCallback(async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Não foi possível conectar ao Google.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError('Falha ao entrar com Google. Verifique se pop-ups estão liberados.');
      }
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const handleGoogleLogout = useCallback(async () => {
    setAuthError(null);
    try {
      await signOutGoogle();
    } catch (err) {
      console.error('Sign out error:', err);
    }
  }, []);

  const handleStartGame = useCallback(() => {
    soundRef.current?.unlock();
    soundRef.current?.playUiClick();
    soundRef.current?.startMusic();
    const best = Math.max(progressRef.current.bestScore, highScoresRef.current[0]?.score ?? 0);
    setGameOverSummary(null);
    engineRef.current?.startNewGame(customRef.current, settingsRef.current, best);
    setScreen('playing');
  }, []);

  const handlePauseGame = useCallback(() => {
    if (screenRef.current !== 'playing') return;
    engineRef.current?.setPaused(true);
    setScreen('paused');
  }, []);

  const handleResumeGame = useCallback(() => {
    if (screenRef.current !== 'paused') return;
    soundRef.current?.unlock();
    engineRef.current?.setPaused(false);
    setScreen('playing');
  }, []);

  const handleNavigate = useCallback((next: ScreenId) => {
    soundRef.current?.unlock();
    soundRef.current?.playUiClick();
    if (next === 'home') {
      soundRef.current?.stopMusic();
      engineRef.current?.resetDemoScene();
    }
    setScreen(next);
  }, []);

  const syncPrefsTimer = useRef<number | null>(null);
  const scheduleCloudPrefsSync = useCallback((nextCustom: SnakeCustomization, nextSettings: GameSettings) => {
    const activeUser = userRef.current;
    if (!activeUser) return;
    if (syncPrefsTimer.current !== null) clearTimeout(syncPrefsTimer.current);
    syncPrefsTimer.current = window.setTimeout(() => {
      syncPreferencesWithDatabase(activeUser, nextCustom, nextSettings).catch((err) =>
        console.error('Database preference sync error:', err),
      );
    }, 450);
  }, []);

  const handleUpdateSettings = useCallback(
    (next: GameSettings) => {
      setSettings(next);
      saveSettings(next);
      engineRef.current?.updateSettings(next);
      soundRef.current?.syncSettings(next, customRef.current.environmentId);
      scheduleCloudPrefsSync(customRef.current, next);
    },
    [scheduleCloudPrefsSync],
  );

  const handleUpdateCustomization = useCallback(
    (next: SnakeCustomization) => {
      soundRef.current?.unlock();
      soundRef.current?.playUiClick();
      setCustomization(next);
      saveCustomization(next);
      engineRef.current?.applySnakeCustomization(next);
      soundRef.current?.syncSettings(settingsRef.current, next.environmentId);
      scheduleCloudPrefsSync(next, settingsRef.current);
    },
    [scheduleCloudPrefsSync],
  );

  const handleClearRecords = useCallback(() => {
    clearHighScores();
    setHighScores([]);
    engineRef.current?.setHighScore(0);
    const activeUser = userRef.current;
    if (activeUser) {
      clearUserScoresInDatabase(activeUser)
        .then(() => fetchGlobalLeaderboardFromDatabase(activeUser))
        .then((entries) => {
          if (userRef.current?.uid === activeUser.uid) {
            setGlobalLeaderboard(entries);
          }
        })
        .catch((err) => console.error('Failed to clear database scores:', err));
    }
  }, []);

  const handleCycleTilt = useCallback(() => {
    const presets = [12, 26, 38, 0];
    const current = settingsRef.current.cameraTilt;
    const idx = presets.findIndex((p) => Math.abs(p - current) < 5);
    const nextTilt = presets[(idx + 1) % presets.length];
    handleUpdateSettings({ ...settingsRef.current, cameraTilt: nextTilt });
  }, [handleUpdateSettings]);

  const handleToggleSound = useCallback(() => {
    const next = {
      ...settingsRef.current,
      sfxEnabled: !settingsRef.current.sfxEnabled,
      musicEnabled: !settingsRef.current.sfxEnabled,
    };
    handleUpdateSettings(next);
  }, [handleUpdateSettings]);

  const handleExportGlb = useCallback(async () => {
    if (!engineRef.current) return;
    setExportingGlb(true);
    try {
      await engineRef.current.exportSnakeGLB();
    } finally {
      setExportingGlb(false);
    }
  }, []);

  // Keyboard controls
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      const curScreen = screenRef.current;

      if (
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'Space'
      ) {
        e.preventDefault();
      }

      if (curScreen === 'playing') {
        if (code === 'ArrowUp' || code === 'KeyW') engineRef.current?.steerCardinal(0, -1);
        else if (code === 'ArrowDown' || code === 'KeyS') engineRef.current?.steerCardinal(0, 1);
        else if (code === 'ArrowLeft' || code === 'KeyA') engineRef.current?.steerCardinal(-1, 0);
        else if (code === 'ArrowRight' || code === 'KeyD') engineRef.current?.steerCardinal(1, 0);
        else if (code === 'Space' || code === 'Escape') handlePauseGame();
      } else if (curScreen === 'paused') {
        if (code === 'Space') handleResumeGame();
        else if (code === 'Enter') handleStartGame();
        else if (code === 'Escape') handleNavigate('home');
      } else if (curScreen === 'gameover') {
        if (code === 'Enter') handleStartGame();
        else if (code === 'Escape') handleNavigate('home');
      } else if (curScreen === 'home') {
        if (code === 'Enter') handleStartGame();
      } else {
        if (code === 'Escape') handleNavigate('home');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleNavigate, handlePauseGame, handleResumeGame, handleStartGame]);

  // Swipe gestures
  const handleViewportPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (screen !== 'playing') return;
    swipeOriginRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleViewportPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (screen !== 'playing' || !swipeOriginRef.current) return;
    const dx = e.clientX - swipeOriginRef.current.x;
    const dy = e.clientY - swipeOriginRef.current.y;
    if (Math.hypot(dx, dy) >= 26) {
      if (Math.abs(dx) > Math.abs(dy)) {
        engineRef.current?.steerCardinal(dx > 0 ? 1 : -1, 0);
      } else {
        engineRef.current?.steerCardinal(0, dy > 0 ? 1 : -1);
      }
      swipeOriginRef.current = { x: e.clientX, y: e.clientY };
    }
  };

  const handleViewportPointerUp = () => {
    swipeOriginRef.current = null;
  };

  return (
    <div
      className="relative w-full h-full overflow-hidden bg-[#080e0b] touch-none-area"
      onPointerDown={handleViewportPointerDown}
      onPointerMove={handleViewportPointerMove}
      onPointerUp={handleViewportPointerUp}
      onPointerCancel={handleViewportPointerUp}
    >
      {/* Dedicated WebGL Canvas Mount */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />

      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#080e0b]/95 p-6 text-center">
          <div className="max-w-sm space-y-2">
            <h2 className="font-display text-xl font-bold text-white">
              Contexto Gráfico Temporariamente Suspenso
            </h2>
            <p className="text-sm text-stone-300">
              Restaurando a renderização 3D WebGL automaticamente...
            </p>
          </div>
        </div>
      )}

      {screen === 'playing' && (
        <>
          <GameHud
            hud={hud}
            settings={settings}
            onPause={handlePauseGame}
            onCycleTilt={handleCycleTilt}
            onToggleSound={handleToggleSound}
          />
          <TouchControls
            controlMode={settings.controlMode}
            onCardinal={(dx, dz) => engineRef.current?.steerCardinal(dx, dz)}
            onAnalog={(dx, dz) => engineRef.current?.steerAnalog(dx, dz)}
            onPause={handlePauseGame}
          />
        </>
      )}

      <MenuScreens
        screen={screen}
        user={user}
        authLoading={authLoading || !authReady}
        authError={authError}
        cloudSyncing={cloudSyncing}
        customization={customization}
        settings={settings}
        highScores={highScores}
        globalLeaderboard={globalLeaderboard}
        progress={progress}
        gameOverSummary={gameOverSummary}
        exportingGlb={exportingGlb}
        onGoogleLogin={handleGoogleLogin}
        onGoogleLogout={handleGoogleLogout}
        onNavigate={handleNavigate}
        onStartGame={handleStartGame}
        onResumeGame={handleResumeGame}
        onRestartGame={handleStartGame}
        onUpdateCustomization={handleUpdateCustomization}
        onUpdateSettings={handleUpdateSettings}
        onClearRecords={handleClearRecords}
        onExportGlb={handleExportGlb}
      />

      <OfflineIndicator />
    </div>
  );
}
