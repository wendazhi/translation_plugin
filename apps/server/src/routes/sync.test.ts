import { describe, it, expect, beforeEach, afterEach, beforeAll } from 'vitest';
import Fastify from 'fastify';
import jwt from '@fastify/jwt';
import { syncRoutes } from './sync.js';
import { db } from '../db/index.js';
import { words, users } from '../db/schema.js';

const app = Fastify();
app.register(jwt, { secret: 'test-secret' });
app.register(syncRoutes, { prefix: '/sync' });

beforeAll(async () => {
  await app.ready();
});

function authHeader(userId: string) {
  const token = app.jwt.sign({ userId });
  return { Authorization: `Bearer ${token}` };
}

describe.sequential('POST /sync/push', () => {
  beforeEach(async () => {
    await db.delete(words);
    await db.delete(users);
    await db.insert(users).values({ id: 'user-1', email: 'u1@example.com', passwordHash: 'hash' });
    await db.insert(users).values({ id: 'user-2', email: 'u2@example.com', passwordHash: 'hash' });
  });
  afterEach(async () => {
    await db.delete(words);
    await db.delete(users);
  });

  it('accepts new entries', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/sync/push',
      headers: authHeader('user-1'),
      payload: {
        entries: [
          {
            id: 'word-1',
            word: 'test',
            sourceLang: 'en',
            timestamp: Date.now(),
            localUpdatedAt: Date.now(),
            isDeleted: false,
            tags: [],
            proficiency: 0,
            isFavorite: false,
            deviceId: 'dev',
          },
        ],
      },
    });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.accepted).toContain('word-1');
  });

  it('does not overwrite another user word with same id', async () => {
    const now = Date.now();
    await app.inject({
      method: 'POST',
      url: '/sync/push',
      headers: authHeader('user-1'),
      payload: {
        entries: [
          {
            id: 'shared-id',
            word: 'user1-word',
            sourceLang: 'en',
            timestamp: now,
            localUpdatedAt: now,
            isDeleted: false,
            tags: [],
            proficiency: 0,
            isFavorite: false,
            deviceId: 'dev',
          },
        ],
      },
    });

    const res2 = await app.inject({
      method: 'POST',
      url: '/sync/push',
      headers: authHeader('user-2'),
      payload: {
        entries: [
          {
            id: 'shared-id',
            word: 'user2-word',
            sourceLang: 'en',
            timestamp: now,
            localUpdatedAt: now,
            isDeleted: false,
            tags: [],
            proficiency: 0,
            isFavorite: false,
            deviceId: 'dev',
          },
        ],
      },
    });

    expect(res2.statusCode).toBe(200);
    const body2 = JSON.parse(res2.body);
    expect(body2.accepted).toContain('shared-id');

    const status1 = await app.inject({
      method: 'GET',
      url: '/sync/status',
      headers: authHeader('user-1'),
    });
    const status2 = await app.inject({
      method: 'GET',
      url: '/sync/status',
      headers: authHeader('user-2'),
    });

    expect(JSON.parse(status1.body).totalWords).toBe(1);
    expect(JSON.parse(status2.body).totalWords).toBe(1);
  });

  it('detects conflicts when pushing older version', async () => {
    const t1 = Date.now();
    await app.inject({
      method: 'POST',
      url: '/sync/push',
      headers: authHeader('user-1'),
      payload: {
        entries: [
          {
            id: 'conflict-word',
            word: 'latest',
            sourceLang: 'en',
            timestamp: t1,
            localUpdatedAt: t1,
            isDeleted: false,
            tags: [],
            proficiency: 0,
            isFavorite: false,
            deviceId: 'dev',
          },
        ],
      },
    });

    const t0 = t1 - 10000;
    const res = await app.inject({
      method: 'POST',
      url: '/sync/push',
      headers: authHeader('user-1'),
      payload: {
        entries: [
          {
            id: 'conflict-word',
            word: 'older',
            sourceLang: 'en',
            timestamp: t0,
            localUpdatedAt: t0,
            isDeleted: false,
            tags: [],
            proficiency: 0,
            isFavorite: false,
            deviceId: 'dev',
          },
        ],
      },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.conflicts.length).toBe(1);
    expect(body.conflicts[0].id).toBe('conflict-word');
    expect(body.accepted).not.toContain('conflict-word');
  });
});

describe.sequential('POST /sync/pull', () => {
  beforeEach(async () => {
    await db.delete(words);
    await db.delete(users);
    await db.insert(users).values({ id: 'user-1', email: 'u1@example.com', passwordHash: 'hash' });
  });
  afterEach(async () => {
    await db.delete(words);
    await db.delete(users);
  });

  it('returns entries with serverUpdatedAt > lastSyncAt', async () => {
    const now = Date.now();
    await app.inject({
      method: 'POST',
      url: '/sync/push',
      headers: authHeader('user-1'),
      payload: {
        entries: [
          {
            id: 'word-a',
            word: 'alpha',
            sourceLang: 'en',
            timestamp: now,
            localUpdatedAt: now,
            isDeleted: false,
            tags: [],
            proficiency: 0,
            isFavorite: false,
            deviceId: 'dev',
          },
        ],
      },
    });

    const res = await app.inject({
      method: 'POST',
      url: '/sync/pull',
      headers: authHeader('user-1'),
      payload: { lastSyncAt: now - 1 },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.entries.length).toBeGreaterThanOrEqual(1);
    expect(body.entries.some((e: any) => e.id === 'word-a')).toBe(true);
  });
});

describe.sequential('GET /sync/status', () => {
  beforeEach(async () => {
    await db.delete(words);
    await db.delete(users);
    await db.insert(users).values({ id: 'user-1', email: 'u1@example.com', passwordHash: 'hash' });
    await db.insert(users).values({ id: 'user-2', email: 'u2@example.com', passwordHash: 'hash' });
  });
  afterEach(async () => {
    await db.delete(words);
    await db.delete(users);
  });

  it('returns sync status', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/sync/status',
      headers: authHeader('user-1'),
    });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(typeof body.totalWords).toBe('number');
  });

  it('does not leak another user words count', async () => {
    const now = Date.now();
    await app.inject({
      method: 'POST',
      url: '/sync/push',
      headers: authHeader('user-2'),
      payload: {
        entries: [
          {
            id: 'user2-word',
            word: 'secret',
            sourceLang: 'en',
            timestamp: now,
            localUpdatedAt: now,
            isDeleted: false,
            tags: [],
            proficiency: 0,
            isFavorite: false,
            deviceId: 'dev',
          },
        ],
      },
    });

    const res = await app.inject({
      method: 'GET',
      url: '/sync/status',
      headers: authHeader('user-1'),
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.totalWords).toBe(0);
  });
});
