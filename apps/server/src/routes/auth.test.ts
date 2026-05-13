import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Fastify from 'fastify';
import jwt from '@fastify/jwt';
import { authRoutes } from './auth.js';
import { db } from '../db/index.js';
import { users, userDevices } from '../db/schema.js';

const app = Fastify();
app.register(jwt, { secret: 'test-secret' });
app.register(authRoutes, { prefix: '/auth' });

beforeEach(async () => {
  await db.delete(userDevices);
  await db.delete(users);
});

afterEach(async () => {
  await db.delete(userDevices);
  await db.delete(users);
});

describe('POST /auth/register', () => {
  it('registers a new user', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { email: 'test@example.com', password: 'password123' },
    });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.token).toBeDefined();
  });

  it('rejects duplicate email', async () => {
    await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { email: 'dup@example.com', password: 'password123' },
    });
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { email: 'dup@example.com', password: 'password123' },
    });
    expect(res.statusCode).toBe(400);
  });
});

describe('POST /auth/login', () => {
  it('returns token on valid login', async () => {
    await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { email: 'login@example.com', password: 'password123' },
    });
    const res = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: 'login@example.com', password: 'password123' },
    });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.token).toBeDefined();
    expect(body.deviceId).toBeDefined();
  });

  it('returns 401 for wrong password', async () => {
    await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { email: 'wrongpass@example.com', password: 'password123' },
    });
    const res = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: 'wrongpass@example.com', password: 'wrongpassword' },
    });
    expect(res.statusCode).toBe(401);
  });

  it('returns 401 for non-existent email', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: 'nosuchuser@example.com', password: 'password123' },
    });
    expect(res.statusCode).toBe(401);
  });
});
