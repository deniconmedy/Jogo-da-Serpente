import React from 'react';
import { Camera, Heart, Pause, Volume2, VolumeX } from 'lucide-react';
import { GameHudState, GameSettings } from '../types/game';

interface GameHudProps {
  hud: GameHudState;
  settings: GameSettings;
  onPause: () => void;
  onCycleTilt: () => void;
  onToggleSound: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  settings,
  onPause,
  onCycleTilt,
  onToggleSound,
}) => {
  return (
    <header className="pointer-events-none fixed top-0 inset-x-0 z-20 flex flex-col items-center px-3 pt-3 sm:px-6 sm:pt-4">
      <div className="pointer-events-auto w-full max-w-4xl flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-[#0a120e]/88 border border-white/12 shadow-lg">
        {/* Primary Metrics */}
        <div className="flex items-center gap-4 sm:gap-6 min-w-0">
          <div className="flex flex-col">
            <span className="text-[11px] font-medium text-stone-400 leading-none">Pontos</span>
            <span className="font-mono-num text-lg sm:text-xl font-bold text-white leading-tight">
              {hud.score}
            </span>
          </div>

          <div className="h-6 w-px bg-white/10" aria-hidden="true" />

          <div className="flex flex-col">
            <span className="text-[11px] font-medium text-stone-400 leading-none">Nível</span>
            <span className="font-mono-num text-base sm:text-lg font-semibold text-emerald-400 leading-tight">
              {hud.level}
            </span>
          </div>

          <div className="hidden sm:block h-6 w-px bg-white/10" aria-hidden="true" />

          <div className="hidden sm:flex flex-col">
            <span className="text-[11px] font-medium text-stone-400 leading-none">Recorde</span>
            <span className="font-mono-num text-base font-semibold text-amber-300 leading-tight">
              {hud.highScore}
            </span>
          </div>

          <div className="hidden md:block h-6 w-px bg-white/10" aria-hidden="true" />

          <div className="hidden md:flex flex-col">
            <span className="text-[11px] font-medium text-stone-400 leading-none">Comprimento</span>
            <span className="font-mono-num text-base font-semibold text-stone-200 leading-tight">
              {hud.length}
            </span>
          </div>

          {hud.maxLives > 1 && (
            <>
              <div className="h-6 w-px bg-white/10" aria-hidden="true" />
              <div className="flex items-center gap-1" aria-label={`Vidas: ${hud.lives}`}>
                {Array.from({ length: hud.maxLives }).map((_, idx) => (
                  <Heart
                    key={idx}
                    className={`w-4 h-4 ${
                      idx < hud.lives
                        ? 'text-rose-500 fill-rose-500'
                        : 'text-stone-600'
                    }`}
                  />
                ))}
              </div>
            </>
          )}
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onCycleTilt}
            title={`Inclinação da câmera: ${settings.cameraTilt}°`}
            className="flex items-center gap-1.5 px-2.5 py-2 rounded-lg bg-white/8 hover:bg-white/14 text-stone-200 text-xs font-medium transition-colors whitespace-nowrap"
          >
            <Camera className="w-4 h-4 text-emerald-400" />
            <span className="font-mono-num hidden sm:inline">{settings.cameraTilt}°</span>
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            title={settings.sfxEnabled ? 'Silenciar áudio' : 'Ativar áudio'}
            className="p-2 rounded-lg bg-white/8 hover:bg-white/14 text-stone-200 transition-colors"
            aria-label={settings.sfxEnabled ? 'Silenciar áudio' : 'Ativar áudio'}
          >
            {settings.sfxEnabled ? (
              <Volume2 className="w-4 h-4 text-emerald-400" />
            ) : (
              <VolumeX className="w-4 h-4 text-stone-400" />
            )}
          </button>

          <button
            type="button"
            onClick={onPause}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <Pause className="w-4 h-4" />
            <span className="hidden sm:inline">Pausa</span>
          </button>
        </div>
      </div>

      {/* Subtle unboxed status line for active multiplier, bonus countdown, or last eaten */}
      {(hud.multiplier > 1 || hud.bonusActive || hud.lastFoodLabel) && (
        <div className="mt-2 flex items-center gap-2 text-xs text-stone-200 bg-[#0a120e]/75 px-3 py-1 rounded-lg border border-white/10">
          {hud.lastFoodLabel && <span>{hud.lastFoodLabel}</span>}
          {hud.multiplier > 1 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num text-pink-300 font-semibold">
                Multiplicador {hud.multiplier}x ({hud.multiplierTimer}s)
              </span>
            </>
          )}
          {hud.bonusActive && hud.bonusTimeLeft > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num text-cyan-300 font-semibold">
                Item bônus: {hud.bonusTimeLeft}s
              </span>
            </>
          )}
        </div>
      )}
    </header>
  );
};
