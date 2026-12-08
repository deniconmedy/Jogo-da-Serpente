import { relations } from 'drizzle-orm';
import { integer, jsonb, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';
import type { GameSettings, SnakeCustomization } from '../types/game.ts';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  displayName: text('display_name').notNull(),
  email: text('email'),
  photoUrl: text('photo_url'),
  gamesPlayed: integer('games_played').notNull().default(0),
  totalFoodsEaten: integer('total_foods_eaten').notNull().default(0),
  highestLevel: integer('highest_level').notNull().default(1),
  bestScore: integer('best_score').notNull().default(0),
  totalTimePlayedSec: integer('total_time_played_sec').notNull().default(0),
  customization: jsonb('customization').$type<SnakeCustomization>().notNull(),
  settings: jsonb('settings').$type<GameSettings>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const scores = pgTable('scores', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  uid: text('uid').notNull(),
  playerName: text('player_name').notNull(),
  score: integer('score').notNull(),
  level: integer('level').notNull(),
  foodsEaten: integer('foods_eaten').notNull(),
  difficultyId: text('difficulty_id').notNull(),
  environmentId: text('environment_id').notNull(),
  speciesId: text('species_id').notNull(),
  durationSec: integer('duration_sec').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  scores: many(scores),
}));

export const scoresRelations = relations(scores, ({ one }) => ({
  player: one(users, {
    fields: [scores.userId],
    references: [users.id],
  }),
}));
