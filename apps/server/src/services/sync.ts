import { db } from '../db/index.js';
import { words } from '../db/schema.js';
import { eq, and, gt } from 'drizzle-orm';

export async function pushWords(userId: string, entries: any[]) {
  const accepted: string[] = [];
  const conflicts: any[] = [];
  for (const entry of entries) {
    const existing = await db.select().from(words).where(eq(words.id, entry.id)).get();
    if (existing) {
      if (existing.serverUpdatedAt > new Date(entry.localUpdatedAt)) {
        conflicts.push(existing);
        continue;
      }
    }
    await db.insert(words)
      .values({
        id: entry.id,
        userId,
        payload: JSON.stringify(entry),
        localUpdatedAt: new Date(entry.localUpdatedAt),
        isDeleted: entry.isDeleted,
      })
      .onConflictDoUpdate({
        target: words.id,
        set: {
          payload: JSON.stringify(entry),
          localUpdatedAt: new Date(entry.localUpdatedAt),
          isDeleted: entry.isDeleted,
          serverUpdatedAt: new Date(),
        },
      });
    accepted.push(entry.id);
  }
  return { accepted, conflicts };
}

export async function pullWords(userId: string, lastSyncAt: number) {
  const result = await db.select().from(words).where(
    and(eq(words.userId, userId), gt(words.serverUpdatedAt, new Date(lastSyncAt)))
  ).all();
  return result.map((r) => ({
    ...JSON.parse(r.payload),
    serverUpdatedAt: r.serverUpdatedAt.getTime(),
  }));
}

export async function getSyncStatus(userId: string) {
  const total = await db.select().from(words).where(eq(words.userId, userId)).all();
  return { totalWords: total.length };
}
