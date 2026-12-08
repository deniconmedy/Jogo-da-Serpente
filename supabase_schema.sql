-- Execute este script no SQL Editor do seu projeto Supabase
-- para criar as tabelas utilizadas pelo jogo Serpente 3D Realista.

CREATE TABLE IF NOT EXISTS public.users (
  id SERIAL PRIMARY KEY,
  uid TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  email TEXT,
  photo_url TEXT,
  games_played INTEGER NOT NULL DEFAULT 0,
  total_foods_eaten INTEGER NOT NULL DEFAULT 0,
  highest_level INTEGER NOT NULL DEFAULT 1,
  best_score INTEGER NOT NULL DEFAULT 0,
  total_time_played_sec INTEGER NOT NULL DEFAULT 0,
  customization JSONB NOT NULL,
  settings JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.scores (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  uid TEXT NOT NULL,
  player_name TEXT NOT NULL,
  score INTEGER NOT NULL,
  level INTEGER NOT NULL,
  foods_eaten INTEGER NOT NULL,
  difficulty_id TEXT NOT NULL,
  environment_id TEXT NOT NULL,
  species_id TEXT NOT NULL,
  duration_sec INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_scores_uid ON public.scores (uid);
CREATE INDEX IF NOT EXISTS idx_scores_leaderboard ON public.scores (score DESC, created_at DESC);
