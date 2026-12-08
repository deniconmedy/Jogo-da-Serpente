import { desc, eq, gt } from 'drizzle-orm';
import { db } from './index.ts';
import { scores, users } from './schema.ts';
import {
  DEFAULT_SERVER_CUSTOMIZATION,
  DEFAULT_SERVER_PROGRESS,
  DEFAULT_SERVER_SETTINGS,
  sanitizeCustomization,
  sanitizeProgress,
  sanitizeSettings,
  sanitizeUserIdentity,
  VALID_DIFFICULTIES,
  VALID_ENVIRONMENTS,
  VALID_SPECIES,
} from './sanitizers.ts';
import type { AuthUserProfile, MatchSubmissionInput } from './sanitizers.ts';
import {
  isSupabaseConfigured,
  supabaseClearUserScores,
  supabaseGetGlobalLeaderboard,
  supabaseGetUserScores,
  supabaseRecordMatchAndScore,
  supabaseSyncOrCreateUser,
  supabaseUpdateUserPreferences,
} from './supabaseRepository.ts';
import type {
  CloudLeaderboardEntry,
  DifficultyId,
  EnvironmentId,
  GameSettings,
  HighScoreEntry,
  PlayerProgress,
  SnakeCustomization,
  SnakeSpeciesId,
} from '../types/game.ts';

export type { AuthUserProfile, MatchSubmissionInput };

function mapScoreRow(row: typeof scores.$inferSelect): HighScoreEntry {
  return {
    id: String(row.id),
    score: row.score,
    level: row.level,
    foodsEaten: row.foodsEaten,
    difficultyId: VALID_DIFFICULTIES.has(row.difficultyId as DifficultyId)
      ? (row.difficultyId as DifficultyId)
      : 'normal',
    environmentId: VALID_ENVIRONMENTS.has(row.environmentId as EnvironmentId)
      ? (row.environmentId as EnvironmentId)
      : 'floresta_tropical',
    speciesId: VALID_SPECIES.has(row.speciesId as SnakeSpeciesId)
      ? (row.speciesId as SnakeSpeciesId)
      : 'jiboia_esmeralda',
    durationSec: row.durationSec,
    dateIso: row.createdAt.toISOString(),
  };
}

export async function syncOrCreateUser(
  profile: AuthUserProfile,
  localProgress?: unknown,
  localCustomization?: unknown,
  localSettings?: unknown,
): Promise<{
  progress: PlayerProgress;
  customization: SnakeCustomization;
  settings: GameSettings;
  scores: HighScoreEntry[];
}> {
  if (isSupabaseConfigured()) {
    return supabaseSyncOrCreateUser(profile, localProgress, localCustomization, localSettings);
  }

  try {
    const identity = sanitizeUserIdentity(profile);
    const initialProgress = sanitizeProgress(localProgress);
    const initialCustom = sanitizeCustomization(localCustomization);
    const initialSettings = sanitizeSettings(localSettings);

    const [userRow] = await db
      .insert(users)
      .values({
        uid: profile.uid,
        displayName: identity.displayName,
        email: identity.email,
        photoUrl: identity.photoUrl,
        gamesPlayed: initialProgress.gamesPlayed,
        totalFoodsEaten: initialProgress.totalFoodsEaten,
        highestLevel: initialProgress.highestLevel,
        bestScore: initialProgress.bestScore,
        totalTimePlayedSec: initialProgress.totalTimePlayedSec,
        customization: initialCustom,
        settings: initialSettings,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          displayName: identity.displayName,
          email: identity.email,
          photoUrl: identity.photoUrl,
          updatedAt: new Date(),
        },
      })
      .returning();

    const userScoreRows = await db
      .select()
      .from(scores)
      .where(eq(scores.uid, profile.uid))
      .orderBy(desc(scores.score), desc(scores.createdAt))
      .limit(25);

    return {
      progress: {
        gamesPlayed: userRow.gamesPlayed,
        totalFoodsEaten: userRow.totalFoodsEaten,
        highestLevel: userRow.highestLevel,
        bestScore: userRow.bestScore,
        totalTimePlayedSec: userRow.totalTimePlayedSec,
      },
      customization: sanitizeCustomization(userRow.customization),
      settings: sanitizeSettings(userRow.settings),
      scores: userScoreRows.map(mapScoreRow),
    };
  } catch (error) {
    console.error('[DB] Failed to sync or create user:', error);
    throw new Error('Falha ao sincronizar conta de jogador no banco de dados.', { cause: error });
  }
}

export async function updateUserPreferences(
  profile: AuthUserProfile,
  customizationRaw: unknown,
  settingsRaw: unknown,
): Promise<{ customization: SnakeCustomization; settings: GameSettings }> {
  if (isSupabaseConfigured()) {
    return supabaseUpdateUserPreferences(profile, customizationRaw, settingsRaw);
  }

  try {
    const identity = sanitizeUserIdentity(profile);
    const customization = sanitizeCustomization(customizationRaw);
    const settings = sanitizeSettings(settingsRaw);

    await db
      .insert(users)
      .values({
        uid: profile.uid,
        displayName: identity.displayName,
        email: identity.email,
        photoUrl: identity.photoUrl,
        ...DEFAULT_SERVER_PROGRESS,
        customization,
        settings,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          displayName: identity.displayName,
          email: identity.email,
          photoUrl: identity.photoUrl,
          customization,
          settings,
          updatedAt: new Date(),
        },
      });

    return { customization, settings };
  } catch (error) {
    console.error('[DB] Failed to update user preferences:', error);
    throw new Error('Falha ao salvar preferências no banco de dados.', { cause: error });
  }
}

export async function recordMatchAndScore(
  profile: AuthUserProfile,
  input: MatchSubmissionInput,
): Promise<{
  progress: PlayerProgress;
  scores: HighScoreEntry[];
  isNewRecord: boolean;
}> {
  if (isSupabaseConfigured()) {
    return supabaseRecordMatchAndScore(profile, input);
  }

  try {
    const identity = sanitizeUserIdentity(profile);
    const safeScore = Math.max(0, Math.min(100_000_000, Math.floor(Number(input.score) || 0)));
    const safeLevel = Math.max(1, Math.min(10_000, Math.floor(Number(input.level) || 1)));
    const safeFoods = Math.max(0, Math.min(1_000_000, Math.floor(Number(input.foodsEaten) || 0)));
    const safeDuration = Math.max(0, Math.min(86400, Math.floor(Number(input.durationSec) || 0)));
    const safeDiff: DifficultyId = VALID_DIFFICULTIES.has(input.difficultyId)
      ? input.difficultyId
      : 'normal';
    const safeEnv: EnvironmentId = VALID_ENVIRONMENTS.has(input.environmentId)
      ? input.environmentId
      : 'floresta_tropical';
    const safeSpecies: SnakeSpeciesId = VALID_SPECIES.has(input.speciesId)
      ? input.speciesId
      : 'jiboia_esmeralda';
    const safeCustom = input.customization
      ? sanitizeCustomization(input.customization)
      : DEFAULT_SERVER_CUSTOMIZATION;
    const safeSettings = input.settings
      ? sanitizeSettings(input.settings)
      : DEFAULT_SERVER_SETTINGS;

    const result = await db.transaction(async (tx) => {
      const [existing] = await tx.select().from(users).where(eq(users.uid, profile.uid)).limit(1);

      let userId: number;
      let prevBest = 0;
      let nextProgress: PlayerProgress;

      if (!existing) {
        nextProgress = {
          gamesPlayed: 1,
          totalFoodsEaten: safeFoods,
          highestLevel: safeLevel,
          bestScore: safeScore,
          totalTimePlayedSec: safeDuration,
        };
        const [insertedUser] = await tx
          .insert(users)
          .values({
            uid: profile.uid,
            displayName: identity.displayName,
            email: identity.email,
            photoUrl: identity.photoUrl,
            ...nextProgress,
            customization: safeCustom,
            settings: safeSettings,
          })
          .returning();
        userId = insertedUser.id;
      } else {
        prevBest = existing.bestScore;
        nextProgress = {
          gamesPlayed: existing.gamesPlayed + 1,
          totalFoodsEaten: existing.totalFoodsEaten + safeFoods,
          highestLevel: Math.max(existing.highestLevel, safeLevel),
          bestScore: Math.max(existing.bestScore, safeScore),
          totalTimePlayedSec: existing.totalTimePlayedSec + safeDuration,
        };
        await tx
          .update(users)
          .set({
            displayName: identity.displayName,
            email: identity.email,
            photoUrl: identity.photoUrl,
            ...nextProgress,
            customization: input.customization ? safeCustom : existing.customization,
            settings: input.settings ? safeSettings : existing.settings,
            updatedAt: new Date(),
          })
          .where(eq(users.id, existing.id));
        userId = existing.id;
      }

      await tx.insert(scores).values({
        userId,
        uid: profile.uid,
        playerName: identity.displayName.slice(0, 60),
        score: safeScore,
        level: safeLevel,
        foodsEaten: safeFoods,
        difficultyId: safeDiff,
        environmentId: safeEnv,
        speciesId: safeSpecies,
        durationSec: safeDuration,
      });

      const userScoreRows = await tx
        .select()
        .from(scores)
        .where(eq(scores.uid, profile.uid))
        .orderBy(desc(scores.score), desc(scores.createdAt))
        .limit(25);

      return {
        progress: nextProgress,
        scores: userScoreRows.map(mapScoreRow),
        isNewRecord: safeScore > prevBest && safeScore > 0,
      };
    });

    return result;
  } catch (error) {
    console.error('[DB] Failed to record match and score:', error);
    throw new Error('Falha ao registrar resultado da partida no banco de dados.', { cause: error });
  }
}

export async function getUserScores(uid: string): Promise<HighScoreEntry[]> {
  if (isSupabaseConfigured()) {
    return supabaseGetUserScores(uid);
  }

  try {
    const rows = await db
      .select()
      .from(scores)
      .where(eq(scores.uid, uid))
      .orderBy(desc(scores.score), desc(scores.createdAt))
      .limit(25);
    return rows.map(mapScoreRow);
  } catch (error) {
    console.error('[DB] Failed to fetch user scores:', error);
    throw new Error('Falha ao buscar recordes pessoais.', { cause: error });
  }
}

export async function clearUserScores(uid: string): Promise<void> {
  if (isSupabaseConfigured()) {
    return supabaseClearUserScores(uid);
  }

  try {
    await db.delete(scores).where(eq(scores.uid, uid));
  } catch (error) {
    console.error('[DB] Failed to clear user scores:', error);
    throw new Error('Falha ao limpar recordes pessoais.', { cause: error });
  }
}

export async function getGlobalLeaderboard(limitCount = 25): Promise<CloudLeaderboardEntry[]> {
  if (isSupabaseConfigured()) {
    return supabaseGetGlobalLeaderboard(limitCount);
  }

  try {
    const safeLimit = Math.min(50, Math.max(1, Math.floor(limitCount)));
    const rows = await db
      .select({
        id: scores.id,
        uid: scores.uid,
        playerName: scores.playerName,
        score: scores.score,
        level: scores.level,
        foodsEaten: scores.foodsEaten,
        difficultyId: scores.difficultyId,
        environmentId: scores.environmentId,
        speciesId: scores.speciesId,
        durationSec: scores.durationSec,
        createdAt: scores.createdAt,
      })
      .from(scores)
      .where(gt(scores.score, 0))
      .orderBy(desc(scores.score), desc(scores.createdAt))
      .limit(safeLimit);

    return rows.map((row) => ({
      id: String(row.id),
      uid: row.uid,
      playerName: row.playerName,
      score: row.score,
      level: row.level,
      foodsEaten: row.foodsEaten,
      difficultyId: VALID_DIFFICULTIES.has(row.difficultyId as DifficultyId)
        ? (row.difficultyId as DifficultyId)
        : 'normal',
      environmentId: VALID_ENVIRONMENTS.has(row.environmentId as EnvironmentId)
        ? (row.environmentId as EnvironmentId)
        : 'floresta_tropical',
      speciesId: VALID_SPECIES.has(row.speciesId as SnakeSpeciesId)
        ? (row.speciesId as SnakeSpeciesId)
        : 'jiboia_esmeralda',
      durationSec: row.durationSec,
      dateIso: row.createdAt.toISOString(),
    }));
  } catch (error) {
    console.error('[DB] Failed to fetch global leaderboard:', error);
    throw new Error('Falha ao carregar o ranking global.', { cause: error });
  }
}
