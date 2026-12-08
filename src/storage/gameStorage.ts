import {
  GameSettings,
  HighScoreEntry,
  PlayerProgress,
  SnakeCustomization,
  SNAKE_SPECIES,
} from '../types/game';

const KEYS = {
  SETTINGS: 'snake3d_settings_v1',
  CUSTOMIZATION: 'snake3d_customization_v1',
  RECORDS: 'snake3d_records_v1',
  PROGRESS: 'snake3d_progress_v1',
} as const;

const IDB_NAME = 'snake3d_assets_db';
const IDB_STORE = 'procedural_cache';
const IDB_VERSION = 1;

export const DEFAULT_SETTINGS: GameSettings = {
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

export const DEFAULT_CUSTOMIZATION: SnakeCustomization = {
  speciesId: SNAKE_SPECIES[0].id,
  primaryColor: SNAKE_SPECIES[0].primaryColor,
  secondaryColor: SNAKE_SPECIES[0].secondaryColor,
  pattern: SNAKE_SPECIES[0].defaultPattern,
  environmentId: 'floresta_tropical',
  difficultyId: 'normal',
};

export const DEFAULT_PROGRESS: PlayerProgress = {
  gamesPlayed: 0,
  totalFoodsEaten: 0,
  highestLevel: 1,
  bestScore: 0,
  totalTimePlayedSec: 0,
};

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return { ...fallback, ...JSON.parse(raw) };
  } catch {
    return fallback;
  }
}

export function loadSettings(): GameSettings {
  return safeReadJson<GameSettings>(KEYS.SETTINGS, DEFAULT_SETTINGS);
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(KEYS.SETTINGS, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

export function loadCustomization(): SnakeCustomization {
  return safeReadJson<SnakeCustomization>(KEYS.CUSTOMIZATION, DEFAULT_CUSTOMIZATION);
}

export function saveCustomization(custom: SnakeCustomization): void {
  try {
    localStorage.setItem(KEYS.CUSTOMIZATION, JSON.stringify(custom));
  } catch {
    // ignore
  }
}

export function loadHighScores(): HighScoreEntry[] {
  try {
    const raw = localStorage.getItem(KEYS.RECORDS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveHighScore(entry: HighScoreEntry): { entries: HighScoreEntry[]; isNewRecord: boolean } {
  const existing = loadHighScores();
  const prevBest = existing.length > 0 ? existing[0].score : 0;
  const isNewRecord = entry.score > prevBest && entry.score > 0;
  const updated = [...existing, entry]
    .sort((a, b) => b.score - a.score)
    .slice(0, 25);

  try {
    localStorage.setItem(KEYS.RECORDS, JSON.stringify(updated));
  } catch {
    // ignore
  }
  return { entries: updated, isNewRecord };
}

export function clearHighScores(): void {
  try {
    localStorage.removeItem(KEYS.RECORDS);
  } catch {
    // ignore
  }
}

export function loadProgress(): PlayerProgress {
  return safeReadJson<PlayerProgress>(KEYS.PROGRESS, DEFAULT_PROGRESS);
}

export function recordGameProgress(foodsEaten: number, level: number, score: number, durationSec: number): PlayerProgress {
  const prev = loadProgress();
  const next: PlayerProgress = {
    gamesPlayed: prev.gamesPlayed + 1,
    totalFoodsEaten: prev.totalFoodsEaten + foodsEaten,
    highestLevel: Math.max(prev.highestLevel, level),
    bestScore: Math.max(prev.bestScore, score),
    totalTimePlayedSec: prev.totalTimePlayedSec + Math.round(durationSec),
  };
  try {
    localStorage.setItem(KEYS.PROGRESS, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

// IndexedDB helper for caching large procedural assets / exported GLB snapshots
function openAssetsDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function cacheAssetInIDB(key: string, data: Blob | ArrayBuffer | string): Promise<void> {
  try {
    const db = await openAssetsDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(data, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Graceful fallback if IndexedDB is restricted
  }
}

export async function getAssetFromIDB<T = Blob>(key: string): Promise<T | null> {
  try {
    const db = await openAssetsDB();
    const res = await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return res;
  } catch {
    return null;
  }
}
