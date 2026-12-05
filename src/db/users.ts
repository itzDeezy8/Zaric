import { and, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import { characterVisualPresets, cognitiveLogs, users } from './schema.ts';

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName?: string | null
) {
  try {
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: displayName || null,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          ...(displayName !== undefined ? { displayName: displayName || null } : {}),
        },
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Database query failed in getOrCreateUser:', error);
    throw new Error('Failed to synchronize user profile.', { cause: error });
  }
}

export async function getUserCharacterPresets(uid: string) {
  try {
    return await db
      .select({
        id: characterVisualPresets.id,
        characterId: characterVisualPresets.characterId,
        preferredPose: characterVisualPresets.preferredPose,
        paletteTheme: characterVisualPresets.paletteTheme,
        paletteColors: characterVisualPresets.paletteColors,
        moodKeywords: characterVisualPresets.moodKeywords,
        updatedAt: characterVisualPresets.updatedAt,
      })
      .from(characterVisualPresets)
      .innerJoin(users, eq(characterVisualPresets.userId, users.id))
      .where(eq(users.uid, uid))
      .orderBy(desc(characterVisualPresets.updatedAt));
  } catch (error) {
    console.error('Database query failed in getUserCharacterPresets:', error);
    throw new Error('Failed to load character visual presets.', { cause: error });
  }
}

export async function upsertUserCharacterPreset(
  uid: string,
  email: string,
  input: {
    characterId: string;
    preferredPose?: string;
    paletteTheme?: string;
    paletteColors?: string[];
    moodKeywords?: string[];
  }
) {
  try {
    const user = await getOrCreateUser(uid, email);
    const existing = await db
      .select()
      .from(characterVisualPresets)
      .where(
        and(
          eq(characterVisualPresets.userId, user.id),
          eq(characterVisualPresets.characterId, input.characterId)
        )
      );

    if (existing[0]) {
      const updated = await db
        .update(characterVisualPresets)
        .set({
          preferredPose: input.preferredPose ?? existing[0].preferredPose,
          paletteTheme: input.paletteTheme ?? existing[0].paletteTheme,
          paletteColors: input.paletteColors
            ? JSON.stringify(input.paletteColors)
            : existing[0].paletteColors,
          moodKeywords: input.moodKeywords
            ? JSON.stringify(input.moodKeywords)
            : existing[0].moodKeywords,
          updatedAt: new Date(),
        })
        .where(eq(characterVisualPresets.id, existing[0].id))
        .returning();
      return updated[0];
    }

    const inserted = await db
      .insert(characterVisualPresets)
      .values({
        userId: user.id,
        characterId: input.characterId,
        preferredPose: input.preferredPose || 'standing',
        paletteTheme: input.paletteTheme || null,
        paletteColors: input.paletteColors ? JSON.stringify(input.paletteColors) : null,
        moodKeywords: input.moodKeywords ? JSON.stringify(input.moodKeywords) : null,
      })
      .returning();
    return inserted[0];
  } catch (error) {
    console.error('Database query failed in upsertUserCharacterPreset:', error);
    throw new Error('Failed to save character visual preset.', { cause: error });
  }
}

export async function getUserCognitiveLogs(uid: string, limitCount = 25) {
  try {
    return await db
      .select({
        id: cognitiveLogs.id,
        regionId: cognitiveLogs.regionId,
        prompt: cognitiveLogs.prompt,
        thoughtSummary: cognitiveLogs.thoughtSummary,
        latencyMs: cognitiveLogs.latencyMs,
        createdAt: cognitiveLogs.createdAt,
      })
      .from(cognitiveLogs)
      .innerJoin(users, eq(cognitiveLogs.userId, users.id))
      .where(eq(users.uid, uid))
      .orderBy(desc(cognitiveLogs.createdAt))
      .limit(limitCount);
  } catch (error) {
    console.error('Database query failed in getUserCognitiveLogs:', error);
    throw new Error('Failed to load cognitive logs.', { cause: error });
  }
}

export async function recordUserCognitiveLog(
  uid: string,
  email: string,
  input: {
    regionId: string;
    prompt: string;
    thoughtSummary: string;
    latencyMs?: number;
  }
) {
  try {
    const user = await getOrCreateUser(uid, email);
    const inserted = await db
      .insert(cognitiveLogs)
      .values({
        userId: user.id,
        regionId: input.regionId,
        prompt: input.prompt,
        thoughtSummary: input.thoughtSummary,
        latencyMs: input.latencyMs ?? 0,
      })
      .returning();
    return inserted[0];
  } catch (error) {
    console.error('Database query failed in recordUserCognitiveLog:', error);
    throw new Error('Failed to save cognitive log.', { cause: error });
  }
}
