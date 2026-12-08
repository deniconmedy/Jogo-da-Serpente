import React, { useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowLeft,
  Award,
  Camera,
  Cloud,
  Download,
  Gamepad2,
  Gauge,
  Globe,
  Heart,
  LogIn,
  LogOut,
  Map as MapIcon,
  Music,
  Palette,
  Play,
  RotateCcw,
  Settings as SettingsIcon,
  Smartphone,
  Trash2,
  Trophy,
  Volume2,
  WifiOff,
} from 'lucide-react';
import {
  CloudLeaderboardEntry,
  ControlMode,
  DIFFICULTIES,
  DifficultyId,
  ENVIRONMENTS,
  GameOverSummary,
  GameSettings,
  GraphicsQuality,
  HighScoreEntry,
  PlayerProgress,
  ScalePatternId,
  ScreenId,
  SNAKE_SPECIES,
  SnakeCustomization,
} from '../types/game';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWA';

interface MenuScreensProps {
  screen: ScreenId;
  user: User | null;
  authLoading: boolean;
  authError: string | null;
  cloudSyncing: boolean;
  customization: SnakeCustomization;
  settings: GameSettings;
  highScores: HighScoreEntry[];
  globalLeaderboard: CloudLeaderboardEntry[];
  progress: PlayerProgress;
  gameOverSummary: GameOverSummary | null;
  exportingGlb: boolean;
  onGoogleLogin: () => void;
  onGoogleLogout: () => void;
  onNavigate: (screen: ScreenId) => void;
  onStartGame: () => void;
  onResumeGame: () => void;
  onRestartGame: () => void;
  onUpdateCustomization: (next: SnakeCustomization) => void;
  onUpdateSettings: (next: GameSettings) => void;
  onClearRecords: () => void;
  onExportGlb: () => void;
}

const PATTERNS: { id: ScalePatternId; label: string }[] = [
  { id: 'diamante', label: 'Diamante' },
  { id: 'aneis', label: 'Anéis' },
  { id: 'manchas', label: 'Manchas' },
  { id: 'hexagonal', label: 'Hexagonal' },
];

const CONTROL_MODES: { id: ControlMode; label: string }[] = [
  { id: 'auto', label: 'Automático' },
  { id: 'joystick', label: 'Joystick Virtual' },
  { id: 'dpad', label: 'Botões Direcionais' },
  { id: 'swipe', label: 'Apenas Deslizar' },
];

const QUALITY_MODES: { id: GraphicsQuality; label: string }[] = [
  { id: 'alta', label: 'Alta' },
  { id: 'media', label: 'Média' },
  { id: 'baixa', label: 'Baixa' },
];

const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-emerald-950/90 hover:bg-emerald-900 border border-emerald-500/40 text-emerald-200 text-xs font-medium transition-colors whitespace-nowrap"
      >
        <Download className="w-3.5 h-3.5" />
        Instalar App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-white/8 hover:bg-white/14 border border-white/15 text-stone-200 text-xs font-medium transition-colors whitespace-nowrap"
        >
          <Smartphone className="w-3.5 h-3.5" />
          Instalar no iPhone
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
            <div className="w-full max-w-sm rounded-2xl bg-[#0c1611] border border-white/15 p-6 shadow-2xl">
              <h3 className="font-display text-lg font-bold text-white">Instalar na Tela Inicial</h3>
              <p className="mt-2 text-sm text-stone-300 leading-relaxed">
                1. Toque no botão <strong>Compartilhar</strong> na barra do Safari.
                <br />
                2. Role para baixo e toque em <strong>Adicionar à Tela de Início</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-xl bg-emerald-600 hover:bg-emerald-500 py-2.5 text-sm font-semibold text-white transition-colors"
              >
                Entendi
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;
  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white shadow-lg">
      <WifiOff className="w-3.5 h-3.5" />
      <span>Modo Offline — Dados salvos localmente</span>
    </div>
  );
};

export const MenuScreens: React.FC<MenuScreensProps> = ({
  screen,
  user,
  authLoading,
  authError,
  cloudSyncing,
  customization,
  settings,
  highScores,
  globalLeaderboard,
  progress,
  gameOverSummary,
  exportingGlb,
  onGoogleLogin,
  onGoogleLogout,
  onNavigate,
  onStartGame,
  onResumeGame,
  onRestartGame,
  onUpdateCustomization,
  onUpdateSettings,
  onClearRecords,
  onExportGlb,
}) => {
  const [recordFilter, setRecordFilter] = useState<DifficultyId | 'todas'>('todas');
  const [recordTab, setRecordTab] = useState<'pessoal' | 'global'>('pessoal');

  if (screen === 'playing') return null;

  const currentEnv = ENVIRONMENTS.find((e) => e.id === customization.environmentId) ?? ENVIRONMENTS[0];
  const currentDiff = DIFFICULTIES[customization.difficultyId];
  const currentSpecies =
    SNAKE_SPECIES.find((s) => s.id === customization.speciesId) ?? SNAKE_SPECIES[0];

  // 1. TELA INICIAL / MENU PRINCIPAL
  if (screen === 'home') {
    return (
      <div className="fixed inset-0 z-30 flex flex-col justify-between p-4 sm:p-8 pointer-events-none">
        {/* Top Brand & Google Account Bar */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="pointer-events-auto bg-[#0a120e]/90 border border-white/12 rounded-2xl px-5 py-4 shadow-xl max-w-md">
            <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-white">
              Serpente 3D Realista
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-stone-300 leading-snug">
              {currentEnv.name} · {currentSpecies.name} · {currentDiff.name}
            </p>
          </div>

          <div className="pointer-events-auto flex flex-col items-end gap-2">
            {/* Google Account Card */}
            <div className="flex items-center gap-3 bg-[#0a120e]/90 border border-white/12 rounded-2xl px-4 py-2.5 shadow-xl">
              {user ? (
                <>
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName || 'Avatar'}
                      referrerPolicy="no-referrer"
                      className="w-9 h-9 rounded-full border border-emerald-400/50 object-cover shrink-0"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-full bg-emerald-700 text-white font-bold text-sm flex items-center justify-center shrink-0">
                      {(user.displayName || 'J')[0].toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0 max-w-[160px] sm:max-w-[200px]">
                    <p className="text-sm font-semibold text-white truncate">
                      {user.displayName || 'Jogador'}
                    </p>
                    <p className="text-[11px] text-emerald-300 flex items-center gap-1 truncate">
                      <Cloud className="w-3 h-3 shrink-0" />
                      <span>{cloudSyncing ? 'Sincronizando...' : 'Salvo na nuvem'}</span>
                    </p>
                  </div>
                  <div className="hidden sm:block h-7 w-px bg-white/12" />
                  <div className="hidden sm:flex flex-col text-right pr-1">
                    <span className="text-[11px] text-stone-400 leading-none">Recorde</span>
                    <span className="font-mono-num text-base font-bold text-amber-300">
                      {progress.bestScore}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={onGoogleLogout}
                    title="Trocar conta ou sair"
                    className="p-2 rounded-lg bg-white/8 hover:bg-white/15 text-stone-300 hover:text-white transition-colors"
                    aria-label="Sair da conta Google"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </>
              ) : (
                <div className="flex items-center gap-3">
                  <div className="hidden sm:flex flex-col text-right">
                    <span className="text-[11px] text-stone-400 leading-none">Melhor Local</span>
                    <span className="font-mono-num text-base font-bold text-amber-300">
                      {progress.bestScore}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={authLoading}
                    onClick={onGoogleLogin}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white text-stone-900 hover:bg-stone-100 font-semibold text-xs sm:text-sm transition-colors disabled:opacity-60 whitespace-nowrap"
                  >
                    <LogIn className="w-4 h-4 text-emerald-700" />
                    {authLoading ? 'Conectando...' : 'Entrar com Google'}
                  </button>
                </div>
              )}
            </div>

            {authError && (
              <div className="max-w-xs text-xs text-rose-200 bg-rose-950/90 border border-rose-500/40 rounded-lg px-3 py-1.5">
                {authError}
              </div>
            )}
          </div>
        </div>

        {/* Bottom Primary Navigation Dock */}
        <div className="pointer-events-auto w-full max-w-4xl mx-auto bg-[#0a120e]/92 border border-white/14 rounded-2xl p-4 sm:p-5 shadow-2xl">
          <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
            <button
              type="button"
              onClick={onStartGame}
              className="flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-[0.99] text-white font-display font-bold text-base transition-all shadow-lg whitespace-nowrap shrink-0"
            >
              <Play className="w-5 h-5 fill-current" />
              Jogar Agora
            </button>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 flex-1">
              <button
                type="button"
                onClick={() => onNavigate('scenarios')}
                className="flex items-center justify-center gap-2 px-3 py-3 rounded-xl bg-white/8 hover:bg-white/14 text-stone-100 text-sm font-medium transition-colors whitespace-nowrap"
              >
                <MapIcon className="w-4 h-4 text-emerald-400 shrink-0" />
                Cenários
              </button>

              <button
                type="button"
                onClick={() => onNavigate('difficulty')}
                className="flex items-center justify-center gap-2 px-3 py-3 rounded-xl bg-white/8 hover:bg-white/14 text-stone-100 text-sm font-medium transition-colors whitespace-nowrap"
              >
                <Gauge className="w-4 h-4 text-amber-400 shrink-0" />
                Dificuldade
              </button>

              <button
                type="button"
                onClick={() => onNavigate('customize')}
                className="flex items-center justify-center gap-2 px-3 py-3 rounded-xl bg-white/8 hover:bg-white/14 text-stone-100 text-sm font-medium transition-colors whitespace-nowrap"
              >
                <Palette className="w-4 h-4 text-cyan-400 shrink-0" />
                Personalizar
              </button>

              <button
                type="button"
                onClick={() => onNavigate('records')}
                className="flex items-center justify-center gap-2 px-3 py-3 rounded-xl bg-white/8 hover:bg-white/14 text-stone-100 text-sm font-medium transition-colors whitespace-nowrap"
              >
                <Trophy className="w-4 h-4 text-amber-300 shrink-0" />
                Recordes
              </button>

              <button
                type="button"
                onClick={() => onNavigate('settings')}
                className="col-span-2 sm:col-span-1 flex items-center justify-center gap-2 px-3 py-3 rounded-xl bg-white/8 hover:bg-white/14 text-stone-100 text-sm font-medium transition-colors whitespace-nowrap"
              >
                <SettingsIcon className="w-4 h-4 text-stone-300 shrink-0" />
                Configurações
              </button>
            </div>
          </div>

          <div className="mt-3 pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs text-stone-400">
            <span>
              PC: Setas ou WASD · Espaço Pausa · Enter Inicia | Toque: Joystick ou Deslizar
            </span>
            <div className="flex items-center gap-2">
              <a
                href="/serpente-3d-index.html"
                download="index.html"
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/8 hover:bg-white/14 border border-white/15 text-stone-200 text-xs font-medium transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-emerald-400" />
                Baixar index.html
              </a>
              <PWAInstallButton />
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 2. TELA DE PAUSA
  if (screen === 'paused') {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/55 p-4">
        <div className="w-full max-w-sm rounded-2xl bg-[#0a120e]/95 border border-white/15 p-6 shadow-2xl">
          <h2 className="font-display text-2xl font-bold text-white text-center">Jogo Pausado</h2>
          <p className="mt-1 text-sm text-stone-400 text-center">
            {currentEnv.name} · {currentDiff.name}
          </p>

          <div className="mt-6 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onResumeGame}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold transition-colors"
            >
              <Play className="w-4 h-4 fill-current" />
              Continuar
            </button>
            <button
              type="button"
              onClick={onRestartGame}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-white/10 hover:bg-white/16 text-white font-medium transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Reiniciar Partida
            </button>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-white/10 hover:bg-white/16 text-white font-medium transition-colors"
            >
              <SettingsIcon className="w-4 h-4" />
              Configurações
            </button>
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-white/5 hover:bg-white/12 text-stone-300 font-medium transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Menu Principal
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 3. TELA DE GAME OVER
  if (screen === 'gameover' && gameOverSummary) {
    const causeText =
      gameOverSummary.cause === 'parede'
        ? 'Colisão com a borda do campo'
        : gameOverSummary.cause === 'obstaculo'
          ? 'Colisão com obstáculo natural'
          : 'Colisão com o próprio corpo';

    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/65 p-4">
        <div className="w-full max-w-md rounded-2xl bg-[#0a120e]/96 border border-white/15 p-6 sm:p-7 shadow-2xl">
          <div className="text-center">
            {gameOverSummary.isNewRecord && (
              <div className="inline-flex items-center gap-1.5 text-amber-300 text-sm font-semibold mb-2">
                <Award className="w-4 h-4" />
                <span>Novo Recorde Pessoal</span>
              </div>
            )}
            <h2 className="font-display text-3xl font-extrabold text-white">Fim de Jogo</h2>
            <p className="mt-1 text-sm text-rose-300">{causeText}</p>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3 bg-white/5 rounded-xl p-4 border border-white/10">
            <div>
              <span className="text-xs text-stone-400">Pontuação Final</span>
              <p className="font-mono-num text-2xl font-bold text-white">
                {gameOverSummary.score}
              </p>
            </div>
            <div>
              <span className="text-xs text-stone-400">Recorde</span>
              <p className="font-mono-num text-2xl font-bold text-amber-300">
                {gameOverSummary.highScore}
              </p>
            </div>
            <div>
              <span className="text-xs text-stone-400">Nível Alcançado</span>
              <p className="font-mono-num text-lg font-semibold text-emerald-400">
                {gameOverSummary.level}
              </p>
            </div>
            <div>
              <span className="text-xs text-stone-400">Alimentos / Tempo</span>
              <p className="font-mono-num text-lg font-semibold text-stone-200">
                {gameOverSummary.foodsEaten} · {gameOverSummary.durationSec}s
              </p>
            </div>
          </div>

          {user ? (
            <p className="mt-3 text-center text-xs text-emerald-300 flex items-center justify-center gap-1.5">
              <Cloud className="w-3.5 h-3.5" />
              <span>Progresso salvo na conta {user.displayName || user.email}</span>
            </p>
          ) : (
            <div className="mt-4 flex items-center justify-between gap-2 bg-white/5 rounded-xl px-3.5 py-2.5 border border-white/10">
              <span className="text-xs text-stone-300">Salve na nuvem com sua conta Google</span>
              <button
                type="button"
                onClick={onGoogleLogin}
                className="px-3 py-1.5 rounded-lg bg-white text-stone-900 text-xs font-semibold hover:bg-stone-100 whitespace-nowrap"
              >
                Entrar
              </button>
            </div>
          )}

          <div className="mt-5 flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={onRestartGame}
              className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Jogar Novamente
            </button>
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-white/10 hover:bg-white/16 text-stone-100 font-medium transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Menu Principal
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Shared Modal Shell for Sub-Screens
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/50 p-3 sm:p-6">
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl bg-[#0a120e]/95 border border-white/15 shadow-2xl overflow-hidden">
        {/* Sub-screen Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="p-2 rounded-lg bg-white/8 hover:bg-white/15 text-stone-200 transition-colors"
              aria-label="Voltar"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <h2 className="font-display text-xl font-bold text-white">
              {screen === 'scenarios' && 'Selecionar Cenário 3D'}
              {screen === 'difficulty' && 'Selecionar Dificuldade'}
              {screen === 'customize' && 'Personalizar Serpente'}
              {screen === 'records' && 'Recordes e Ranking'}
              {screen === 'settings' && 'Configurações'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onStartGame}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors whitespace-nowrap"
          >
            <Play className="w-4 h-4 fill-current" />
            Jogar
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-5 sm:p-6 overflow-y-auto custom-scroll space-y-6">
          {/* 4. CENÁRIOS */}
          {screen === 'scenarios' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {ENVIRONMENTS.map((env) => {
                const selected = customization.environmentId === env.id;
                return (
                  <button
                    key={env.id}
                    type="button"
                    onClick={() =>
                      onUpdateCustomization({ ...customization, environmentId: env.id })
                    }
                    className={`text-left p-4 rounded-xl border transition-all ${
                      selected
                        ? 'bg-emerald-950/70 border-emerald-400 shadow-lg'
                        : 'bg-white/5 border-white/10 hover:bg-white/10'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-base font-bold text-white">
                        {env.name}
                      </span>
                      <span
                        className="w-4 h-4 rounded-full border border-white/25 shrink-0"
                        style={{ backgroundColor: env.accentHex }}
                      />
                    </div>
                    <p className="mt-0.5 text-xs font-medium text-emerald-300/90">
                      {env.subtitle}
                    </p>
                    <p className="mt-2 text-xs text-stone-300 leading-relaxed">
                      {env.description}
                    </p>
                  </button>
                );
              })}
            </div>
          )}

          {/* 5. DIFICULDADE */}
          {screen === 'difficulty' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {(Object.keys(DIFFICULTIES) as DifficultyId[]).map((id) => {
                  const d = DIFFICULTIES[id];
                  const selected = customization.difficultyId === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() =>
                        onUpdateCustomization({ ...customization, difficultyId: id })
                      }
                      className={`text-left p-4 rounded-xl border transition-all ${
                        selected
                          ? 'bg-emerald-950/70 border-emerald-400 shadow-lg'
                          : 'bg-white/5 border-white/10 hover:bg-white/10'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-display text-lg font-bold text-white">{d.name}</span>
                        <span className="font-mono-num text-xs font-semibold text-amber-300">
                          {d.scoreMultiplier.toFixed(1)}x Pontos
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs text-stone-300 leading-relaxed">
                        {d.description}
                      </p>
                      <div className="mt-3 flex items-center gap-2 text-xs text-stone-400 font-mono-num">
                        <span>Vel. inicial: {d.baseSpeed}</span>
                        <span aria-hidden="true">·</span>
                        <span>Obstáculos: {d.baseObstacles}+</span>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-4 p-4 rounded-xl bg-white/5 border border-white/10">
                <div className="flex items-start gap-3">
                  <Heart className="w-5 h-5 text-rose-400 mt-0.5 shrink-0" />
                  <div>
                    <h3 className="text-sm font-semibold text-white">Sistema de Vidas (3 Vidas)</h3>
                    <p className="text-xs text-stone-400 mt-0.5">
                      Permite sobreviver a até 2 colisões com invulnerabilidade temporária.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ ...settings, livesEnabled: !settings.livesEnabled })
                  }
                  className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    settings.livesEnabled
                      ? 'bg-emerald-600 text-white'
                      : 'bg-white/10 text-stone-300'
                  }`}
                >
                  {settings.livesEnabled ? 'Ativado' : 'Clássico (1 Vida)'}
                </button>
              </div>
            </div>
          )}

          {/* 6. PERSONALIZAÇÃO */}
          {screen === 'customize' && (
            <div className="space-y-6">
              <div>
                <h3 className="text-sm font-semibold text-stone-200 mb-3">Espécie da Serpente</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {SNAKE_SPECIES.map((sp) => {
                    const selected = customization.speciesId === sp.id;
                    return (
                      <button
                        key={sp.id}
                        type="button"
                        onClick={() =>
                          onUpdateCustomization({
                            ...customization,
                            speciesId: sp.id,
                            primaryColor: sp.primaryColor,
                            secondaryColor: sp.secondaryColor,
                            pattern: sp.defaultPattern,
                          })
                        }
                        className={`text-left p-3.5 rounded-xl border transition-all ${
                          selected
                            ? 'bg-emerald-950/70 border-emerald-400'
                            : 'bg-white/5 border-white/10 hover:bg-white/10'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-sm text-white">{sp.name}</span>
                          <div className="flex items-center gap-1">
                            <span
                              className="w-3.5 h-3.5 rounded-full border border-white/25"
                              style={{ backgroundColor: sp.primaryColor }}
                            />
                            <span
                              className="w-3.5 h-3.5 rounded-full border border-white/25"
                              style={{ backgroundColor: sp.secondaryColor }}
                            />
                          </div>
                        </div>
                        <p className="text-[11px] italic text-stone-400 mt-0.5">
                          {sp.scientificName}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-3">
                  <h3 className="text-sm font-semibold text-stone-200">Cores das Escamas</h3>
                  <div className="flex items-center justify-between">
                    <label htmlFor="primary-color" className="text-xs text-stone-300">
                      Cor Principal
                    </label>
                    <input
                      id="primary-color"
                      type="color"
                      value={customization.primaryColor}
                      onChange={(e) =>
                        onUpdateCustomization({
                          ...customization,
                          primaryColor: e.target.value,
                        })
                      }
                      className="w-10 h-8 rounded cursor-pointer bg-transparent border-0"
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <label htmlFor="secondary-color" className="text-xs text-stone-300">
                      Cor do Padrão
                    </label>
                    <input
                      id="secondary-color"
                      type="color"
                      value={customization.secondaryColor}
                      onChange={(e) =>
                        onUpdateCustomization({
                          ...customization,
                          secondaryColor: e.target.value,
                        })
                      }
                      className="w-10 h-8 rounded cursor-pointer bg-transparent border-0"
                    />
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-3">
                  <h3 className="text-sm font-semibold text-stone-200">Padrão das Escamas</h3>
                  <div className="grid grid-cols-2 gap-2">
                    {PATTERNS.map((pat) => (
                      <button
                        key={pat.id}
                        type="button"
                        onClick={() =>
                          onUpdateCustomization({ ...customization, pattern: pat.id })
                        }
                        className={`px-3 py-2 rounded-lg text-xs font-medium border transition-colors ${
                          customization.pattern === pat.id
                            ? 'bg-emerald-600 border-emerald-400 text-white'
                            : 'bg-white/6 border-white/10 text-stone-300 hover:bg-white/12'
                        }`}
                      >
                        {pat.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-white/5 border border-white/10">
                <div>
                  <h3 className="text-sm font-semibold text-white">Exportar Modelo 3D (.GLB)</h3>
                  <p className="text-xs text-stone-400 mt-0.5">
                    Salva a geometria e as texturas da sua serpente personalizada em formato GLB.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={exportingGlb}
                  onClick={onExportGlb}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white/10 hover:bg-white/18 text-white text-xs font-semibold transition-colors disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  {exportingGlb ? 'Exportando...' : 'Baixar .GLB'}
                </button>
              </div>
            </div>
          )}

          {/* 7. RECORDES & RANKING GLOBAL */}
          {screen === 'records' && (
            <div className="space-y-5">
              {/* Career Stats */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl bg-white/5 border border-white/10">
                  <span className="text-xs text-stone-400">Recorde Pessoal</span>
                  <p className="font-mono-num text-xl font-bold text-amber-300 mt-0.5">
                    {progress.bestScore}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-white/5 border border-white/10">
                  <span className="text-xs text-stone-400">Maior Nível</span>
                  <p className="font-mono-num text-xl font-bold text-emerald-400 mt-0.5">
                    {progress.highestLevel}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-white/5 border border-white/10">
                  <span className="text-xs text-stone-400">Frutas Coletadas</span>
                  <p className="font-mono-num text-xl font-bold text-white mt-0.5">
                    {progress.totalFoodsEaten}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-white/5 border border-white/10">
                  <span className="text-xs text-stone-400">Partidas</span>
                  <p className="font-mono-num text-xl font-bold text-white mt-0.5">
                    {progress.gamesPlayed}
                  </p>
                </div>
              </div>

              {/* Pessoal vs Global Tabs */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1 p-1 bg-white/5 rounded-lg border border-white/10">
                  <button
                    type="button"
                    onClick={() => setRecordTab('pessoal')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                      recordTab === 'pessoal'
                        ? 'bg-emerald-600 text-white'
                        : 'text-stone-300 hover:text-white'
                    }`}
                  >
                    <Trophy className="w-3.5 h-3.5" />
                    Meus Recordes
                  </button>
                  <button
                    type="button"
                    onClick={() => setRecordTab('global')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                      recordTab === 'global'
                        ? 'bg-emerald-600 text-white'
                        : 'text-stone-300 hover:text-white'
                    }`}
                  >
                    <Globe className="w-3.5 h-3.5" />
                    Ranking Global
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1 p-1 bg-white/5 rounded-lg border border-white/10">
                    {(['todas', 'facil', 'normal', 'dificil', 'insano'] as const).map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setRecordFilter(f)}
                        className={`px-2 py-1 rounded-md text-xs font-medium transition-colors ${
                          recordFilter === f
                            ? 'bg-white/15 text-white'
                            : 'text-stone-400 hover:text-white'
                        }`}
                      >
                        {f === 'todas' ? 'Todas' : DIFFICULTIES[f].name}
                      </button>
                    ))}
                  </div>

                  {recordTab === 'pessoal' && highScores.length > 0 && (
                    <button
                      type="button"
                      onClick={onClearRecords}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900/80 text-rose-200 text-xs font-medium transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Limpar
                    </button>
                  )}
                </div>
              </div>

              {recordTab === 'pessoal' ? (
                highScores.filter((h) => recordFilter === 'todas' || h.difficultyId === recordFilter)
                  .length === 0 ? (
                  <div className="py-10 text-center text-sm text-stone-400 border border-dashed border-white/10 rounded-xl">
                    Nenhum recorde registrado ainda. Jogue uma partida para marcar sua pontuação.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {highScores
                      .filter((h) => recordFilter === 'todas' || h.difficultyId === recordFilter)
                      .slice(0, 15)
                      .map((entry, idx) => {
                        const envName =
                          ENVIRONMENTS.find((e) => e.id === entry.environmentId)?.name ?? 'Floresta';
                        const diffName = DIFFICULTIES[entry.difficultyId]?.name ?? 'Normal';
                        return (
                          <div
                            key={entry.id}
                            className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-white/5 border border-white/10"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span className="font-mono-num text-sm font-bold text-stone-400 w-6">
                                #{idx + 1}
                              </span>
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-white truncate">
                                  {envName} · {diffName}
                                </p>
                                <p className="text-xs text-stone-400">
                                  Nível {entry.level} · {entry.foodsEaten} alimentos ·{' '}
                                  {new Date(entry.dateIso).toLocaleDateString('pt-BR')}
                                </p>
                              </div>
                            </div>
                            <span className="font-mono-num text-lg font-bold text-amber-300 shrink-0">
                              {entry.score}
                            </span>
                          </div>
                        );
                      })}
                  </div>
                )
              ) : !user ? (
                <div className="py-10 px-6 text-center space-y-3 border border-dashed border-white/15 rounded-xl bg-white/3">
                  <p className="text-sm text-stone-300">
                    Entre com sua conta Google para visualizar e competir no Ranking Global com outros jogadores.
                  </p>
                  <button
                    type="button"
                    onClick={onGoogleLogin}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white text-stone-900 text-xs font-semibold hover:bg-stone-100"
                  >
                    <LogIn className="w-4 h-4 text-emerald-700" />
                    Entrar com Google
                  </button>
                </div>
              ) : globalLeaderboard.filter(
                  (h) => recordFilter === 'todas' || h.difficultyId === recordFilter,
                ).length === 0 ? (
                <div className="py-10 text-center text-sm text-stone-400 border border-dashed border-white/10 rounded-xl">
                  Nenhuma pontuação no Ranking Global para este filtro ainda.
                </div>
              ) : (
                <div className="space-y-2">
                  {globalLeaderboard
                    .filter((h) => recordFilter === 'todas' || h.difficultyId === recordFilter)
                    .slice(0, 20)
                    .map((entry, idx) => {
                      const envName =
                        ENVIRONMENTS.find((e) => e.id === entry.environmentId)?.name ?? 'Floresta';
                      const diffName = DIFFICULTIES[entry.difficultyId]?.name ?? 'Normal';
                      const isMe = entry.uid === user.uid;
                      return (
                        <div
                          key={entry.id}
                          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border ${
                            isMe
                              ? 'bg-emerald-950/60 border-emerald-500/40'
                              : 'bg-white/5 border-white/10'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="font-mono-num text-sm font-bold text-stone-400 w-6">
                              #{idx + 1}
                            </span>
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-white truncate">
                                {entry.playerName} {isMe ? '(Você)' : ''}
                              </p>
                              <p className="text-xs text-stone-400">
                                {envName} · {diffName} · Nível {entry.level}
                              </p>
                            </div>
                          </div>
                          <span className="font-mono-num text-lg font-bold text-amber-300 shrink-0">
                            {entry.score}
                          </span>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          )}

          {/* 8. CONFIGURAÇÕES */}
          {screen === 'settings' && (
            <div className="space-y-5">
              {/* Audio */}
              <div className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2.5">
                    <Volume2 className="w-4 h-4 text-emerald-400" />
                    <span className="text-sm font-semibold text-white">Efeitos Sonoros</span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({ ...settings, sfxEnabled: !settings.sfxEnabled })
                    }
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                      settings.sfxEnabled
                        ? 'bg-emerald-600 text-white'
                        : 'bg-white/10 text-stone-400'
                    }`}
                  >
                    {settings.sfxEnabled ? 'Ativo' : 'Mudo'}
                  </button>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.sfxVolume}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, sfxVolume: parseFloat(e.target.value) })
                  }
                  className="w-full accent-emerald-500"
                  aria-label="Volume dos efeitos sonoros"
                />

                <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2.5">
                    <Music className="w-4 h-4 text-emerald-400" />
                    <span className="text-sm font-semibold text-white">Música Ambiente</span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({ ...settings, musicEnabled: !settings.musicEnabled })
                    }
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                      settings.musicEnabled
                        ? 'bg-emerald-600 text-white'
                        : 'bg-white/10 text-stone-400'
                    }`}
                  >
                    {settings.musicEnabled ? 'Ativa' : 'Muda'}
                  </button>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.musicVolume}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, musicVolume: parseFloat(e.target.value) })
                  }
                  className="w-full accent-emerald-500"
                  aria-label="Volume da música ambiente"
                />
              </div>

              {/* Camera Tilt */}
              <div className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <Camera className="w-4 h-4 text-emerald-400" />
                    <span className="text-sm font-semibold text-white">
                      Inclinação da Câmera Superior
                    </span>
                  </div>
                  <span className="font-mono-num text-sm font-bold text-emerald-400">
                    {settings.cameraTilt}°
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={45}
                  step={2}
                  value={settings.cameraTilt}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, cameraTilt: parseInt(e.target.value, 10) })
                  }
                  className="w-full accent-emerald-500"
                  aria-label="Inclinação da câmera"
                />
                <p className="text-xs text-stone-400">
                  0° para visão ortogonal superior pura; até 45° para maior profundidade 3D.
                </p>
              </div>

              {/* Touch Control Mode */}
              <div className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-3">
                <div className="flex items-center gap-2.5">
                  <Gamepad2 className="w-4 h-4 text-emerald-400" />
                  <span className="text-sm font-semibold text-white">
                    Controles para Celular e Tablet
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {CONTROL_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onUpdateSettings({ ...settings, controlMode: m.id })}
                      className={`px-3 py-2 rounded-lg text-xs font-medium border transition-colors ${
                        settings.controlMode === m.id
                          ? 'bg-emerald-600 border-emerald-400 text-white'
                          : 'bg-white/6 border-white/10 text-stone-300 hover:bg-white/12'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Graphics Quality & Vibration */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-2.5">
                  <span className="text-sm font-semibold text-white block">Qualidade Gráfica</span>
                  <div className="grid grid-cols-3 gap-2">
                    {QUALITY_MODES.map((q) => (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() =>
                          onUpdateSettings({ ...settings, graphicsQuality: q.id })
                        }
                        className={`px-3 py-2 rounded-lg text-xs font-medium border transition-colors ${
                          settings.graphicsQuality === q.id
                            ? 'bg-emerald-600 border-emerald-400 text-white'
                            : 'bg-white/6 border-white/10 text-stone-300 hover:bg-white/12'
                        }`}
                      >
                        {q.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between">
                  <div>
                    <span className="text-sm font-semibold text-white block">Vibração Tátil</span>
                    <span className="text-xs text-stone-400">Feedback ao comer e colidir</span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        ...settings,
                        vibrationEnabled: !settings.vibrationEnabled,
                      })
                    }
                    className={`px-3.5 py-2 rounded-lg text-xs font-semibold ${
                      settings.vibrationEnabled
                        ? 'bg-emerald-600 text-white'
                        : 'bg-white/10 text-stone-400'
                    }`}
                  >
                    {settings.vibrationEnabled ? 'Ativa' : 'Desligada'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
