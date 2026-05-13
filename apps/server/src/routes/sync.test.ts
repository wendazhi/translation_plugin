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

describe('POST /sync/push', () => {
  beforeEach(async () => {
    await db.delete(words);
    await db.delete(users);
    await db.insert(users).values({ id: 'user-1', email: 'u1@example.com', passwordHash: 'hash' });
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
});

describe('GET /sync/status', () => {
  beforeEach(async () => {
    await db.delete(words);
    await db.delete(users);
    await db.insert(users).values({ id: 'user-1', email: 'u1@example.com', passwordHash: 'hash' });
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
});
