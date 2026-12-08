import type { User } from 'firebase/auth';
import type {
  CloudLeaderboardEntry,
  GameSettings,
  HighScoreEntry,
  PlayerProgress,
  SnakeCustomization,
} from '../types/game';

async function authFetch<T>(user: User, url: string, init?: RequestInit): Promise<T> {
  const token = await user.getIdToken();
  const headers = new Headers(init?.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (init?.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, {
    ...init,
    headers,
  });

  if (!res.ok) {
    let message = `Erro ${res.status}`;
    try {
      const errData = (await res.json()) as { error?: string };
      if (errData?.error) message = errData.error;
    } catch {
      // ignore non-JSON error body
    }
    throw new Error(message);
  }

  return (await res.json()) as T;
}

export async function syncUserWithDatabase(
  user: User,
  localProgress: PlayerProgress,
  localCustomization: SnakeCustomization,
  localSettings: GameSettings,
): Promise<{
  progress: PlayerProgress;
  customization: SnakeCustomization;
  settings: GameSettings;
  scores: HighScoreEntry[];
}> {
  return authFetch(user, '/api/me/sync', {
    method: 'POST',
    body: JSON.stringify({
      progress: localProgress,
      customization: localCustomization,
      settings: localSettings,
    }),
  });
}

export async function syncPreferencesWithDatabase(
  user: User,
  customization: SnakeCustomization,
  settings: GameSettings,
): Promise<void> {
  await authFetch(user, '/api/me/preferences', {
    method: 'PUT',
    body: JSON.stringify({ customization, settings }),
  });
}

export async function saveMatchToDatabase(
  user: User,
  entry: HighScoreEntry,
  customization: SnakeCustomization,
  settings: GameSettings,
): Promise<{
  progress: PlayerProgress;
  scores: HighScoreEntry[];
  isNewRecord: boolean;
}> {
  return authFetch(user, '/api/matches', {
    method: 'POST',
    body: JSON.stringify({
      score: entry.score,
      level: entry.level,
      foodsEaten: entry.foodsEaten,
      difficultyId: entry.difficultyId,
      environmentId: entry.environmentId,
      speciesId: entry.speciesId,
      durationSec: entry.durationSec,
      customization,
      settings,
    }),
  });
}

export async function fetchUserScoresFromDatabase(user: User): Promise<HighScoreEntry[]> {
  const data = await authFetch<{ scores: HighScoreEntry[] }>(user, '/api/me/scores');
  return data.scores;
}

export async function fetchGlobalLeaderboardFromDatabase(
  user: User,
): Promise<CloudLeaderboardEntry[]> {
  const data = await authFetch<{ entries: CloudLeaderboardEntry[] }>(user, '/api/leaderboard');
  return data.entries;
}

export async function clearUserScoresInDatabase(user: User): Promise<void> {
  await authFetch(user, '/api/me/scores', {
    method: 'DELETE',
  });
}
