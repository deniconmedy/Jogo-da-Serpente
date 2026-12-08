import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Pause } from 'lucide-react';
import { ControlMode } from '../types/game';
import { VirtualJoystick } from './VirtualJoystick';

interface TouchControlsProps {
  controlMode: ControlMode;
  onCardinal: (dx: number, dz: number) => void;
  onAnalog: (dx: number, dz: number) => void;
  onPause: () => void;
}

export const TouchControls: React.FC<TouchControlsProps> = ({
  controlMode,
  onCardinal,
  onAnalog,
  onPause,
}) => {
  const [isTouchDevice, setIsTouchDevice] = useState(false);

  useEffect(() => {
    const checkTouch = () => {
      const hasTouch =
        'ontouchstart' in window ||
        navigator.maxTouchPoints > 0 ||
        window.matchMedia('(pointer: coarse)').matches;
      setIsTouchDevice(hasTouch);
    };
    checkTouch();
    window.addEventListener('resize', checkTouch);
    return () => window.removeEventListener('resize', checkTouch);
  }, []);

  const showJoystick =
    controlMode === 'joystick' || (controlMode === 'auto' && isTouchDevice);
  const showDpad = controlMode === 'dpad';

  if (!showJoystick && !showDpad) {
    return null;
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-end justify-between px-5 pb-6 sm:px-8 sm:pb-8">
      {showJoystick && (
        <div className="pointer-events-auto">
          <VirtualJoystick onMove={onAnalog} size={128} />
        </div>
      )}

      {showDpad && (
        <div className="pointer-events-auto grid grid-cols-3 gap-1.5 bg-[#0b130f]/75 p-2 rounded-2xl border border-white/15">
          <div />
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onCardinal(0, -1);
            }}
            className="w-12 h-12 rounded-xl bg-white/10 active:bg-emerald-500 flex items-center justify-center text-white border border-white/15"
            aria-label="Mover para cima"
          >
            <ArrowUp className="w-5 h-5" />
          </button>
          <div />
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onCardinal(-1, 0);
            }}
            className="w-12 h-12 rounded-xl bg-white/10 active:bg-emerald-500 flex items-center justify-center text-white border border-white/15"
            aria-label="Mover para esquerda"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onCardinal(0, 1);
            }}
            className="w-12 h-12 rounded-xl bg-white/10 active:bg-emerald-500 flex items-center justify-center text-white border border-white/15"
            aria-label="Mover para baixo"
          >
            <ArrowDown className="w-5 h-5" />
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onCardinal(1, 0);
            }}
            className="w-12 h-12 rounded-xl bg-white/10 active:bg-emerald-500 flex items-center justify-center text-white border border-white/15"
            aria-label="Mover para direita"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      )}

      {/* Quick Pause button on touch right flank */}
      <button
        type="button"
        onPointerDown={(e) => {
          e.stopPropagation();
          onPause();
        }}
        className="pointer-events-auto w-14 h-14 rounded-full bg-[#0b130f]/80 border border-white/20 text-stone-100 flex items-center justify-center active:bg-emerald-600 shadow-lg"
        aria-label="Pausar jogo"
      >
        <Pause className="w-6 h-6" />
      </button>
    </div>
  );
};
