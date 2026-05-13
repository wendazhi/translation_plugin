import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import * as schema from './schema';

const __dirname = dirname(fileURLToPath(import.meta.url));
const dbPath = process.env.DATABASE_URL || join(__dirname, '../../data.sqlite');
const sqlite = new Database(dbPath);
export const db = drizzle(sqlite, { schema });
