import { relations } from 'drizzle-orm';
import { integer, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const characterVisualPresets = pgTable('character_visual_presets', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  characterId: text('character_id').notNull(),
  preferredPose: text('preferred_pose').notNull().default('standing'),
  paletteTheme: text('palette_theme'),
  paletteColors: text('palette_colors'),
  moodKeywords: text('mood_keywords'),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const cognitiveLogs = pgTable('cognitive_logs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  regionId: text('region_id').notNull(),
  prompt: text('prompt').notNull(),
  thoughtSummary: text('thought_summary').notNull(),
  latencyMs: integer('latency_ms').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow(),
});

export const usersRelations = relations(users, ({ many }) => ({
  characterVisualPresets: many(characterVisualPresets),
  cognitiveLogs: many(cognitiveLogs),
}));

export const characterVisualPresetsRelations = relations(
  characterVisualPresets,
  ({ one }) => ({
    user: one(users, {
      fields: [characterVisualPresets.userId],
      references: [users.id],
    }),
  })
);

export const cognitiveLogsRelations = relations(cognitiveLogs, ({ one }) => ({
  user: one(users, {
    fields: [cognitiveLogs.userId],
    references: [users.id],
  }),
}));
