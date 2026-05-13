import { db } from '../db/index.js';
import { words } from '../db/schema.js';
import { eq, and, gte, count } from 'drizzle-orm';

interface SyncEntry {
  id: string;
  localUpdatedAt: number;
  isDeleted: boolean;
  [key: string]: any;
}

export async function pushWords(userId: string, entries: SyncEntry[]) {
  return db.transaction((tx) => {
    const accepted: string[] = [];
    const conflicts: SyncEntry[] = [];
    for (const entry of entries) {
      const existing = tx
        .select()
        .from(words)
        .where(and(eq(words.id, entry.id), eq(words.userId, userId)))
        .get() as typeof words.$inferSelect | undefined;
      if (existing && existing.serverUpdatedAt && existing.serverUpdatedAt.getTime() > entry.localUpdatedAt) {
        conflicts.push(existing as unknown as SyncEntry);
        continue;
      }
      tx.insert(words)
        .values({
          id: entry.id,
          userId,
          payload: JSON.stringify(entry),
          localUpdatedAt: new Date(entry.localUpdatedAt),
          serverUpdatedAt: new Date(),
          isDeleted: entry.isDeleted,
        } as typeof words.$inferInsert)
        .onConflictDoUpdate({
          target: [words.id, words.userId],
          set: {
            payload: JSON.stringify(entry),
            localUpdatedAt: new Date(entry.localUpdatedAt),
            isDeleted: entry.isDeleted,
            serverUpdatedAt: new Date(),
          },
        })
        .run();
      accepted.push(entry.id);
    }
    return { accepted, conflicts };
  });
}

export async function pullWords(userId: string, lastSyncAt: number) {
  const result = await db
    .select()
    .from(words)
    .where(and(eq(words.userId, userId), gte(words.serverUpdatedAt, new Date(lastSyncAt))))
    .all();
  return result.map((r) => {
    try {
      return {
        ...JSON.parse(r.payload),
        serverUpdatedAt: r.serverUpdatedAt?.getTime(),
      };
    } catch {
      return { id: r.id, corrupted: true };
    }
  });
}

export async function getSyncStatus(userId: string) {
  const [{ count: total }] = await db
    .select({ count: count() })
    .from(words)
    .where(eq(words.userId, userId))
    .all();
  return { totalWords: total };
}
