import { createClient } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';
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

interface SupabaseUserRow {
  id: number;
  uid: string;
  display_name: string;
  email: string | null;
  photo_url: string | null;
  games_played: number;
  total_foods_eaten: number;
  highest_level: number;
  best_score: number;
  total_time_played_sec: number;
  customization: unknown;
  settings: unknown;
}

interface SupabaseScoreRow {
  id: number;
  uid: string;
  player_name: string;
  score: number;
  level: number;
  foods_eaten: number;
  difficulty_id: string;
  environment_id: string;
  species_id: string;
  duration_sec: number;
  created_at: string;
}

let cachedClient: SupabaseClient | null = null;
let cachedKeySignature = '';

function validateSupabaseUrl(rawUrl: string | undefined): string | null {
  if (!rawUrl || !rawUrl.trim()) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host === '169.254.169.254'
    ) {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

export function isSupabaseConfigured(): boolean {
  const url = validateSupabaseUrl(process.env.SUPABASE_URL);
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || '').trim();
  return Boolean(url && key);
}

function getSupabaseClient(): SupabaseClient {
  const url = validateSupabaseUrl(process.env.SUPABASE_URL);
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || '').trim();
  if (!url || !key) {
    throw new Error('Configuração do Supabase ausente no servidor.');
  }
  const sig = `${url}|${key}`;
  if (!cachedClient || cachedKeySignature !== sig) {
    cachedClient = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
    cachedKeySignature = sig;
  }
  return cachedClient;
}

function mapSupabaseScoreRow(row: SupabaseScoreRow): HighScoreEntry {
  return {
    id: String(row.id),
    score: Number(row.score) || 0,
    level: Number(row.level) || 1,
    foodsEaten: Number(row.foods_eaten) || 0,
    difficultyId: VALID_DIFFICULTIES.has(row.difficulty_id as DifficultyId)
      ? (row.difficulty_id as DifficultyId)
      : 'normal',
    environmentId: VALID_ENVIRONMENTS.has(row.environment_id as EnvironmentId)
      ? (row.environment_id as EnvironmentId)
      : 'floresta_tropical',
    speciesId: VALID_SPECIES.has(row.species_id as SnakeSpeciesId)
      ? (row.species_id as SnakeSpeciesId)
      : 'jiboia_esmeralda',
    durationSec: Number(row.duration_sec) || 0,
    dateIso: row.created_at || new Date().toISOString(),
  };
}

export async function supabaseSyncOrCreateUser(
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
  try {
    const supabase = getSupabaseClient();
    const identity = sanitizeUserIdentity(profile);
    const initialProgress = sanitizeProgress(localProgress);
    const initialCustom = sanitizeCustomization(localCustomization);
    const initialSettings = sanitizeSettings(localSettings);

    const { data: existing, error: selectErr } = await supabase
      .from('users')
      .select('*')
      .eq('uid', profile.uid)
      .maybeSingle();

    if (selectErr) throw selectErr;

    let userRow: SupabaseUserRow;

    if (existing) {
      const { data: updated, error: updateErr } = await supabase
        .from('users')
        .update({
          display_name: identity.displayName,
          email: identity.email,
          photo_url: identity.photoUrl,
          updated_at: new Date().toISOString(),
        })
        .eq('uid', profile.uid)
        .select('*')
        .single();
      if (updateErr) throw updateErr;
      userRow = updated as SupabaseUserRow;
    } else {
      const { data: inserted, error: upsertErr } = await supabase
        .from('users')
        .upsert(
          {
            uid: profile.uid,
            display_name: identity.displayName,
            email: identity.email,
            photo_url: identity.photoUrl,
            games_played: initialProgress.gamesPlayed,
            total_foods_eaten: initialProgress.totalFoodsEaten,
            highest_level: initialProgress.highestLevel,
            best_score: initialProgress.bestScore,
            total_time_played_sec: initialProgress.totalTimePlayedSec,
            customization: initialCustom,
            settings: initialSettings,
          },
          { onConflict: 'uid', ignoreDuplicates: true },
        )
        .select('*')
        .maybeSingle();

      if (upsertErr) throw upsertErr;
      if (inserted) {
        userRow = inserted as SupabaseUserRow;
      } else {
        const { data: refetched, error: refetchErr } = await supabase
          .from('users')
          .select('*')
          .eq('uid', profile.uid)
          .single();
        if (refetchErr) throw refetchErr;
        userRow = refetched as SupabaseUserRow;
      }
    }

    const { data: scoreRows, error: scoresErr } = await supabase
      .from('scores')
      .select('id, uid, player_name, score, level, foods_eaten, difficulty_id, environment_id, species_id, duration_sec, created_at')
      .eq('uid', profile.uid)
      .order('score', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(25);

    if (scoresErr) throw scoresErr;

    return {
      progress: {
        gamesPlayed: Number(userRow.games_played) || 0,
        totalFoodsEaten: Number(userRow.total_foods_eaten) || 0,
        highestLevel: Number(userRow.highest_level) || 1,
        bestScore: Number(userRow.best_score) || 0,
        totalTimePlayedSec: Number(userRow.total_time_played_sec) || 0,
      },
      customization: sanitizeCustomization(userRow.customization),
      settings: sanitizeSettings(userRow.settings),
      scores: ((scoreRows || []) as SupabaseScoreRow[]).map(mapSupabaseScoreRow),
    };
  } catch (error) {
    console.error('[Supabase] Failed to sync or create user:', error);
    throw new Error('Falha ao sincronizar conta de jogador no Supabase.', { cause: error });
  }
}

export async function supabaseUpdateUserPreferences(
  profile: AuthUserProfile,
  customizationRaw: unknown,
  settingsRaw: unknown,
): Promise<{ customization: SnakeCustomization; settings: GameSettings }> {
  try {
    const supabase = getSupabaseClient();
    const identity = sanitizeUserIdentity(profile);
    const customization = sanitizeCustomization(customizationRaw);
    const settings = sanitizeSettings(settingsRaw);

    const { data: existing, error: selectErr } = await supabase
      .from('users')
      .select('id')
      .eq('uid', profile.uid)
      .maybeSingle();

    if (selectErr) throw selectErr;

    if (existing) {
      const { error: updateErr } = await supabase
        .from('users')
        .update({
          display_name: identity.displayName,
          email: identity.email,
          photo_url: identity.photoUrl,
          customization,
          settings,
          updated_at: new Date().toISOString(),
        })
        .eq('uid', profile.uid);
      if (updateErr) throw updateErr;
    } else {
      const { error: insertErr } = await supabase.from('users').insert({
        uid: profile.uid,
        display_name: identity.displayName,
        email: identity.email,
        photo_url: identity.photoUrl,
        games_played: DEFAULT_SERVER_PROGRESS.gamesPlayed,
        total_foods_eaten: DEFAULT_SERVER_PROGRESS.totalFoodsEaten,
        highest_level: DEFAULT_SERVER_PROGRESS.highestLevel,
        best_score: DEFAULT_SERVER_PROGRESS.bestScore,
        total_time_played_sec: DEFAULT_SERVER_PROGRESS.totalTimePlayedSec,
        customization,
        settings,
      });
      if (insertErr) throw insertErr;
    }

    return { customization, settings };
  } catch (error) {
    console.error('[Supabase] Failed to update user preferences:', error);
    throw new Error('Falha ao salvar preferências no Supabase.', { cause: error });
  }
}

export async function supabaseRecordMatchAndScore(
  profile: AuthUserProfile,
  input: MatchSubmissionInput,
): Promise<{
  progress: PlayerProgress;
  scores: HighScoreEntry[];
  isNewRecord: boolean;
}> {
  try {
    const supabase = getSupabaseClient();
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

    const { data: existing, error: selectErr } = await supabase
      .from('users')
      .select('*')
      .eq('uid', profile.uid)
      .maybeSingle();

    if (selectErr) throw selectErr;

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
      const { data: insertedUser, error: insertErr } = await supabase
        .from('users')
        .insert({
          uid: profile.uid,
          display_name: identity.displayName,
          email: identity.email,
          photo_url: identity.photoUrl,
          games_played: nextProgress.gamesPlayed,
          total_foods_eaten: nextProgress.totalFoodsEaten,
          highest_level: nextProgress.highestLevel,
          best_score: nextProgress.bestScore,
          total_time_played_sec: nextProgress.totalTimePlayedSec,
          customization: safeCustom,
          settings: safeSettings,
        })
        .select('id')
        .single();
      if (insertErr) throw insertErr;
      userId = insertedUser.id;
    } else {
      const row = existing as SupabaseUserRow;
      prevBest = Number(row.best_score) || 0;
      nextProgress = {
        gamesPlayed: (Number(row.games_played) || 0) + 1,
        totalFoodsEaten: (Number(row.total_foods_eaten) || 0) + safeFoods,
        highestLevel: Math.max(Number(row.highest_level) || 1, safeLevel),
        bestScore: Math.max(prevBest, safeScore),
        totalTimePlayedSec: (Number(row.total_time_played_sec) || 0) + safeDuration,
      };
      const { error: updateErr } = await supabase
        .from('users')
        .update({
          display_name: identity.displayName,
          email: identity.email,
          photo_url: identity.photoUrl,
          games_played: nextProgress.gamesPlayed,
          total_foods_eaten: nextProgress.totalFoodsEaten,
          highest_level: nextProgress.highestLevel,
          best_score: nextProgress.bestScore,
          total_time_played_sec: nextProgress.totalTimePlayedSec,
          customization: input.customization ? safeCustom : row.customization,
          settings: input.settings ? safeSettings : row.settings,
          updated_at: new Date().toISOString(),
        })
        .eq('id', row.id);
      if (updateErr) throw updateErr;
      userId = row.id;
    }

    const { error: scoreInsertErr } = await supabase.from('scores').insert({
      user_id: userId,
      uid: profile.uid,
      player_name: identity.displayName.slice(0, 60),
      score: safeScore,
      level: safeLevel,
      foods_eaten: safeFoods,
      difficulty_id: safeDiff,
      environment_id: safeEnv,
      species_id: safeSpecies,
      duration_sec: safeDuration,
    });
    if (scoreInsertErr) throw scoreInsertErr;

    const { data: scoreRows, error: scoresErr } = await supabase
      .from('scores')
      .select('id, uid, player_name, score, level, foods_eaten, difficulty_id, environment_id, species_id, duration_sec, created_at')
      .eq('uid', profile.uid)
      .order('score', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(25);
    if (scoresErr) throw scoresErr;

    return {
      progress: nextProgress,
      scores: ((scoreRows || []) as SupabaseScoreRow[]).map(mapSupabaseScoreRow),
      isNewRecord: safeScore > prevBest && safeScore > 0,
    };
  } catch (error) {
    console.error('[Supabase] Failed to record match and score:', error);
    throw new Error('Falha ao registrar resultado da partida no Supabase.', { cause: error });
  }
}

export async function supabaseGetUserScores(uid: string): Promise<HighScoreEntry[]> {
  try {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('scores')
      .select('id, uid, player_name, score, level, foods_eaten, difficulty_id, environment_id, species_id, duration_sec, created_at')
      .eq('uid', uid)
      .order('score', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(25);
    if (error) throw error;
    return ((data || []) as SupabaseScoreRow[]).map(mapSupabaseScoreRow);
  } catch (error) {
    console.error('[Supabase] Failed to fetch user scores:', error);
    throw new Error('Falha ao buscar recordes pessoais no Supabase.', { cause: error });
  }
}

export async function supabaseClearUserScores(uid: string): Promise<void> {
  try {
    const supabase = getSupabaseClient();
    const { error } = await supabase.from('scores').delete().eq('uid', uid);
    if (error) throw error;
  } catch (error) {
    console.error('[Supabase] Failed to clear user scores:', error);
    throw new Error('Falha ao limpar recordes pessoais no Supabase.', { cause: error });
  }
}

export async function supabaseGetGlobalLeaderboard(limitCount = 25): Promise<CloudLeaderboardEntry[]> {
  try {
    const supabase = getSupabaseClient();
    const safeLimit = Math.min(50, Math.max(1, Math.floor(limitCount)));
    const { data, error } = await supabase
      .from('scores')
      .select('id, uid, player_name, score, level, foods_eaten, difficulty_id, environment_id, species_id, duration_sec, created_at')
      .gt('score', 0)
      .order('score', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(safeLimit);

    if (error) throw error;
    return ((data || []) as SupabaseScoreRow[]).map((row) => ({
      ...mapSupabaseScoreRow(row),
      uid: row.uid,
      playerName: row.player_name,
    }));
  } catch (error) {
    console.error('[Supabase] Failed to fetch global leaderboard:', error);
    throw new Error('Falha ao carregar o ranking global no Supabase.', { cause: error });
  }
}
