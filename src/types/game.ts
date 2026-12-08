export type EnvironmentId =
  | 'floresta_tropical'
  | 'jardim_natural'
  | 'selva'
  | 'deserto'
  | 'floresta_noturna'
  | 'pedras_e_grama';

export type DifficultyId = 'facil' | 'normal' | 'dificil' | 'insano';

export type SnakeSpeciesId =
  | 'jiboia_esmeralda'
  | 'vibora_dourada'
  | 'coral_real'
  | 'cobra_negra'
  | 'piton_albina'
  | 'cascavel_deserto';

export type ScalePatternId = 'diamante' | 'aneis' | 'manchas' | 'hexagonal';

export type FoodType = 'maca_vermelha' | 'maca_dourada' | 'fruta_especial' | 'item_bonus';

export type ControlMode = 'auto' | 'joystick' | 'dpad' | 'swipe';

export type GraphicsQuality = 'alta' | 'media' | 'baixa';

export type ScreenId =
  | 'home'
  | 'scenarios'
  | 'difficulty'
  | 'customize'
  | 'playing'
  | 'paused'
  | 'gameover'
  | 'records'
  | 'settings';

export interface EnvironmentInfo {
  id: EnvironmentId;
  name: string;
  subtitle: string;
  description: string;
  accentHex: string;
  skyHex: string;
  groundHex: string;
}

export interface DifficultyConfig {
  id: DifficultyId;
  name: string;
  description: string;
  baseSpeed: number; // world units per second
  speedPerLevel: number;
  maxSpeed: number;
  baseObstacles: number;
  obstaclesPerLevel: number;
  scoreMultiplier: number;
  turnRate: number;
}

export interface SnakeSpeciesInfo {
  id: SnakeSpeciesId;
  name: string;
  scientificName: string;
  primaryColor: string;
  secondaryColor: string;
  bellyColor: string;
  eyeColor: string;
  defaultPattern: ScalePatternId;
  hasRattle?: boolean;
}

export interface GameSettings {
  sfxEnabled: boolean;
  sfxVolume: number;
  musicEnabled: boolean;
  musicVolume: number;
  cameraTilt: number; // 0 (pure top-down) to 45 (angled 3D top view)
  controlMode: ControlMode;
  graphicsQuality: GraphicsQuality;
  vibrationEnabled: boolean;
  livesEnabled: boolean;
}

export interface SnakeCustomization {
  speciesId: SnakeSpeciesId;
  primaryColor: string;
  secondaryColor: string;
  pattern: ScalePatternId;
  environmentId: EnvironmentId;
  difficultyId: DifficultyId;
}

export interface HighScoreEntry {
  id: string;
  score: number;
  level: number;
  foodsEaten: number;
  difficultyId: DifficultyId;
  environmentId: EnvironmentId;
  speciesId: SnakeSpeciesId;
  durationSec: number;
  dateIso: string;
}

export interface CloudLeaderboardEntry extends HighScoreEntry {
  uid: string;
  playerName: string;
}

export interface PlayerProgress {
  gamesPlayed: number;
  totalFoodsEaten: number;
  highestLevel: number;
  bestScore: number;
  totalTimePlayedSec: number;
}

export interface GameHudState {
  score: number;
  highScore: number;
  level: number;
  foodsEaten: number;
  length: number;
  lives: number;
  maxLives: number;
  speedPercent: number;
  multiplier: number;
  multiplierTimer: number;
  bonusActive: boolean;
  bonusTimeLeft: number;
  lastFoodLabel: string | null;
  isNewRecord: boolean;
  elapsedSec: number;
}

export interface GameOverSummary {
  score: number;
  highScore: number;
  isNewRecord: boolean;
  level: number;
  foodsEaten: number;
  length: number;
  durationSec: number;
  cause: 'parede' | 'obstaculo' | 'corpo';
  difficultyId: DifficultyId;
  environmentId: EnvironmentId;
}

export const ENVIRONMENTS: EnvironmentInfo[] = [
  {
    id: 'floresta_tropical',
    name: 'Floresta Tropical',
    subtitle: 'Musgo úmido e copa solar',
    description: 'Clareira cercada por palmeiras, samambaias e troncos cobertos de musgo sob luz filtrada.',
    accentHex: '#10b981',
    skyHex: '#152b22',
    groundHex: '#223d28',
  },
  {
    id: 'jardim_natural',
    name: 'Jardim Natural',
    subtitle: 'Gramado e flores silvestres',
    description: 'Jardim ensolarado com pedras de rio esculpidas, arbustos podados e flores vibrantes.',
    accentHex: '#84cc16',
    skyHex: '#253c2e',
    groundHex: '#355e2b',
  },
  {
    id: 'selva',
    name: 'Selva Densa',
    subtitle: 'Solo escuro e cipós gigantes',
    description: 'Sub-bosque profundo com raízes tabulares, folhagens tropicais e neblina esmeralda.',
    accentHex: '#06b6d4',
    skyHex: '#0b1e1b',
    groundHex: '#1c2b21',
  },
  {
    id: 'deserto',
    name: 'Deserto Dourado',
    subtitle: 'Dunas onduladas e cânions',
    description: 'Areia esculpida pelo vento com cactos saguaro, formações de arenito e calor dourado.',
    accentHex: '#f59e0b',
    skyHex: '#3c2a1b',
    groundHex: '#c29254',
  },
  {
    id: 'floresta_noturna',
    name: 'Floresta Noturna',
    subtitle: 'Luar prateado e vaga-lumes',
    description: 'Mata silenciosa sob luz lunar com cogumelos bioluminescentes e enxames de vaga-lumes.',
    accentHex: '#38bdf8',
    skyHex: '#090f1d',
    groundHex: '#131d29',
  },
  {
    id: 'pedras_e_grama',
    name: 'Pedras e Grama',
    subtitle: 'Planalto alpino e granito',
    description: 'Terreno rochoso de altitude com lajes de granito natural, tufos de relva e brisa limpa.',
    accentHex: '#a3e635',
    skyHex: '#1e2c26',
    groundHex: '#3f4f38',
  },
];

export const DIFFICULTIES: Record<DifficultyId, DifficultyConfig> = {
  facil: {
    id: 'facil',
    name: 'Fácil',
    description: 'Ritmo tranquilo, menos obstáculos e curvas suaves.',
    baseSpeed: 6.8,
    speedPerLevel: 0.45,
    maxSpeed: 12.5,
    baseObstacles: 2,
    obstaclesPerLevel: 1,
    scoreMultiplier: 1.0,
    turnRate: 9.5,
  },
  normal: {
    id: 'normal',
    name: 'Normal',
    description: 'Equilíbrio clássico entre velocidade e reflexos.',
    baseSpeed: 8.6,
    speedPerLevel: 0.65,
    maxSpeed: 15.5,
    baseObstacles: 4,
    obstaclesPerLevel: 1,
    scoreMultiplier: 1.5,
    turnRate: 11.5,
  },
  dificil: {
    id: 'dificil',
    name: 'Difícil',
    description: 'Alta velocidade e arena repleta de obstáculos.',
    baseSpeed: 10.6,
    speedPerLevel: 0.85,
    maxSpeed: 18.5,
    baseObstacles: 7,
    obstaclesPerLevel: 2,
    scoreMultiplier: 2.0,
    turnRate: 13.5,
  },
  insano: {
    id: 'insano',
    name: 'Insano',
    description: 'Velocidade extrema para mestres da precisão.',
    baseSpeed: 13.0,
    speedPerLevel: 1.05,
    maxSpeed: 22.0,
    baseObstacles: 10,
    obstaclesPerLevel: 2,
    scoreMultiplier: 3.0,
    turnRate: 16.0,
  },
};

export const SNAKE_SPECIES: SnakeSpeciesInfo[] = [
  {
    id: 'jiboia_esmeralda',
    name: 'Jiboia Esmeralda',
    scientificName: 'Corallus caninus',
    primaryColor: '#16964b',
    secondaryColor: '#e6f5d0',
    bellyColor: '#d9d89c',
    eyeColor: '#eab308',
    defaultPattern: 'diamante',
  },
  {
    id: 'vibora_dourada',
    name: 'Víbora Dourada',
    scientificName: 'Bothriechis schlegelii',
    primaryColor: '#d98c16',
    secondaryColor: '#4d2b0c',
    bellyColor: '#f7dfa8',
    eyeColor: '#f59e0b',
    defaultPattern: 'manchas',
  },
  {
    id: 'coral_real',
    name: 'Coral Verdadeira',
    scientificName: 'Micrurus corallinus',
    primaryColor: '#c92323',
    secondaryColor: '#171717',
    bellyColor: '#f4efe6',
    eyeColor: '#dc2626',
    defaultPattern: 'aneis',
  },
  {
    id: 'cobra_negra',
    name: 'Mamba Negra',
    scientificName: 'Dendroaspis polylepis',
    primaryColor: '#23282d',
    secondaryColor: '#4b5563',
    bellyColor: '#6b7280',
    eyeColor: '#cbd5e1',
    defaultPattern: 'hexagonal',
  },
  {
    id: 'piton_albina',
    name: 'Píton Albina',
    scientificName: 'Python bivittatus',
    primaryColor: '#f3ead3',
    secondaryColor: '#eab308',
    bellyColor: '#fffdf7',
    eyeColor: '#ef4444',
    defaultPattern: 'manchas',
  },
  {
    id: 'cascavel_deserto',
    name: 'Cascavel Diamante',
    scientificName: 'Crotalus atrox',
    primaryColor: '#a67b4d',
    secondaryColor: '#3d2817',
    bellyColor: '#e5d4b7',
    eyeColor: '#d97706',
    defaultPattern: 'diamante',
    hasRattle: true,
  },
];
