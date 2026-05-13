import bcrypt from 'bcryptjs';
import { db } from '../db/index.js';
import { users, userDevices } from '../db/schema.js';
import { eq } from 'drizzle-orm';
import { randomUUID } from 'crypto';

export async function registerUser(email: string, password: string) {
  const existing = await db.select().from(users).where(eq(users.email, email)).get();
  if (existing) throw new Error('Email already registered');
  const passwordHash = await bcrypt.hash(password, 10);
  const id = randomUUID();
  await db.insert(users).values({ id, email, passwordHash });
  return { id, email };
}

const DUMMY_HASH = '$2a$10$0000000000000000000000000000000000000000000000000000000000000000';

export async function loginUser(email: string, password: string) {
  const user = await db.select().from(users).where(eq(users.email, email)).get();
  const hash = user?.passwordHash || DUMMY_HASH;
  const valid = await bcrypt.compare(password, hash);
  if (!user || !valid) throw new Error('Invalid credentials');
  const deviceId = randomUUID();
  await db.insert(userDevices).values({ id: deviceId, userId: user.id, deviceName: 'Chrome Extension' });
  return { userId: user.id, deviceId };
}
