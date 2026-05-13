import { sqliteTable, text, integer, primaryKey } from 'drizzle-orm/sqlite-core';

export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});

export const userDevices = sqliteTable('user_devices', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => users.id),
  deviceName: text('device_name'),
  lastSyncAt: integer('last_sync_at', { mode: 'timestamp' }),
  createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});

export const words = sqliteTable('words', {
  id: text('id').notNull(),
  userId: text('user_id').notNull().references(() => users.id),
  payload: text('payload').notNull(),
  localUpdatedAt: integer('local_updated_at', { mode: 'timestamp' }).notNull(),
  serverUpdatedAt: integer('server_updated_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
  isDeleted: integer('is_deleted', { mode: 'boolean' }).default(false),
}, (table) => ({
  pk: primaryKey({ columns: [table.id, table.userId] }),
}));

export const syncLogs = sqliteTable('sync_logs', {
  id: integer('id', { mode: 'number' }).primaryKey({ autoIncrement: true }),
  userId: text('user_id').references(() => users.id),
  deviceId: text('device_id'),
  pushedCount: integer('pushed_count'),
  pulledCount: integer('pulled_count'),
  conflictsCount: integer('conflicts_count'),
  createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});
