import type {
  ControlMode,
  DifficultyId,
  EnvironmentId,
  GameSettings,
  GraphicsQuality,
  PlayerProgress,
  ScalePatternId,
  SnakeCustomization,
  SnakeSpeciesId,
} from '../types/game.ts';

export const VALID_ENVIRONMENTS = new Set<EnvironmentId>([
  'floresta_tropical',
  'jardim_natural',
  'selva',
  'deserto',
  'floresta_noturna',
  'pedras_e_grama',
]);

export const VALID_DIFFICULTIES = new Set<DifficultyId>(['facil', 'normal', 'dificil', 'insano']);

export const VALID_SPECIES = new Set<SnakeSpeciesId>([
  'jiboia_esmeralda',
  'vibora_dourada',
  'coral_real',
  'cobra_negra',
  'piton_albina',
  'cascavel_deserto',
]);

export const VALID_PATTERNS = new Set<ScalePatternId>(['diamante', 'aneis', 'manchas', 'hexagonal']);
export const VALID_CONTROLS = new Set<ControlMode>(['auto', 'joystick', 'dpad', 'swipe']);
export const VALID_QUALITIES = new Set<GraphicsQuality>(['alta', 'media', 'baixa']);

export const DEFAULT_SERVER_SETTINGS: GameSettings = {
  sfxEnabled: true,
  sfxVolume: 0.75,
  musicEnabled: true,
  musicVolume: 0.45,
  cameraTilt: 26,
  controlMode: 'auto',
  graphicsQuality: 'alta',
  vibrationEnabled: true,
  livesEnabled: false,
};

export const DEFAULT_SERVER_CUSTOMIZATION: SnakeCustomization = {
  speciesId: 'jiboia_esmeralda',
  primaryColor: '#16964b',
  secondaryColor: '#e6f5d0',
  pattern: 'diamante',
  environmentId: 'floresta_tropical',
  difficultyId: 'normal',
};

export const DEFAULT_SERVER_PROGRESS: PlayerProgress = {
  gamesPlayed: 0,
  totalFoodsEaten: 0,
  highestLevel: 1,
  bestScore: 0,
  totalTimePlayedSec: 0,
};

export interface AuthUserProfile {
  uid: string;
  displayName?: string | null;
  email?: string | null;
  photoUrl?: string | null;
}

export interface MatchSubmissionInput {
  score: number;
  level: number;
  foodsEaten: number;
  difficultyId: DifficultyId;
  environmentId: EnvironmentId;
  speciesId: SnakeSpeciesId;
  durationSec: number;
  customization?: SnakeCustomization;
  settings?: GameSettings;
}

function sanitizeHexColor(hex: unknown, fallback: string): string {
  return typeof hex === 'string' && /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : fallback;
}

export function sanitizeCustomization(raw: unknown): SnakeCustomization {
  const c = (raw && typeof raw === 'object' ? raw : {}) as Partial<SnakeCustomization>;
  return {
    speciesId: VALID_SPECIES.has(c.speciesId as SnakeSpeciesId)
      ? (c.speciesId as SnakeSpeciesId)
      : DEFAULT_SERVER_CUSTOMIZATION.speciesId,
    primaryColor: sanitizeHexColor(c.primaryColor, DEFAULT_SERVER_CUSTOMIZATION.primaryColor),
    secondaryColor: sanitizeHexColor(c.secondaryColor, DEFAULT_SERVER_CUSTOMIZATION.secondaryColor),
    pattern: VALID_PATTERNS.has(c.pattern as ScalePatternId)
      ? (c.pattern as ScalePatternId)
      : DEFAULT_SERVER_CUSTOMIZATION.pattern,
    environmentId: VALID_ENVIRONMENTS.has(c.environmentId as EnvironmentId)
      ? (c.environmentId as EnvironmentId)
      : DEFAULT_SERVER_CUSTOMIZATION.environmentId,
    difficultyId: VALID_DIFFICULTIES.has(c.difficultyId as DifficultyId)
      ? (c.difficultyId as DifficultyId)
      : DEFAULT_SERVER_CUSTOMIZATION.difficultyId,
  };
}

export function sanitizeSettings(raw: unknown): GameSettings {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Partial<GameSettings>;
  const numSfx = Number(s.sfxVolume);
  const numMusic = Number(s.musicVolume);
  const numTilt = Number(s.cameraTilt);
  return {
    sfxEnabled: typeof s.sfxEnabled === 'boolean' ? s.sfxEnabled : DEFAULT_SERVER_SETTINGS.sfxEnabled,
    sfxVolume: Number.isFinite(numSfx) ? Math.min(1, Math.max(0, numSfx)) : DEFAULT_SERVER_SETTINGS.sfxVolume,
    musicEnabled:
      typeof s.musicEnabled === 'boolean' ? s.musicEnabled : DEFAULT_SERVER_SETTINGS.musicEnabled,
    musicVolume: Number.isFinite(numMusic)
      ? Math.min(1, Math.max(0, numMusic))
      : DEFAULT_SERVER_SETTINGS.musicVolume,
    cameraTilt: Number.isFinite(numTilt)
      ? Math.min(45, Math.max(0, Math.round(numTilt)))
      : DEFAULT_SERVER_SETTINGS.cameraTilt,
    controlMode: VALID_CONTROLS.has(s.controlMode as ControlMode)
      ? (s.controlMode as ControlMode)
      : DEFAULT_SERVER_SETTINGS.controlMode,
    graphicsQuality: VALID_QUALITIES.has(s.graphicsQuality as GraphicsQuality)
      ? (s.graphicsQuality as GraphicsQuality)
      : DEFAULT_SERVER_SETTINGS.graphicsQuality,
    vibrationEnabled:
      typeof s.vibrationEnabled === 'boolean'
        ? s.vibrationEnabled
        : DEFAULT_SERVER_SETTINGS.vibrationEnabled,
    livesEnabled:
      typeof s.livesEnabled === 'boolean' ? s.livesEnabled : DEFAULT_SERVER_SETTINGS.livesEnabled,
  };
}

export function sanitizeProgress(raw: unknown): PlayerProgress {
  const p = (raw && typeof raw === 'object' ? raw : {}) as Partial<PlayerProgress>;
  return {
    gamesPlayed: Math.max(0, Math.min(1_000_000, Math.floor(Number(p.gamesPlayed) || 0))),
    totalFoodsEaten: Math.max(0, Math.min(100_000_000, Math.floor(Number(p.totalFoodsEaten) || 0))),
    highestLevel: Math.max(1, Math.min(10_000, Math.floor(Number(p.highestLevel) || 1))),
    bestScore: Math.max(0, Math.min(100_000_000, Math.floor(Number(p.bestScore) || 0))),
    totalTimePlayedSec: Math.max(0, Math.min(1_000_000_000, Math.floor(Number(p.totalTimePlayedSec) || 0))),
  };
}

export function sanitizeUserIdentity(profile: AuthUserProfile) {
  const displayName = (profile.displayName || 'Jogador').trim().slice(0, 80) || 'Jogador';
  const email =
    typeof profile.email === 'string' && profile.email.length <= 160 ? profile.email : null;
  const photoUrl =
    typeof profile.photoUrl === 'string' && profile.photoUrl.length <= 512 ? profile.photoUrl : null;
  return { displayName, email, photoUrl };
}
