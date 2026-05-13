import Fastify from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import { authRoutes } from './routes/auth.js';
import { syncRoutes } from './routes/sync.js';

const app = Fastify({ logger: true });

await app.register(cors, { origin: '*' });
await app.register(jwt, { secret: process.env.JWT_SECRET || 'dev-secret-change-me' });

await app.register(authRoutes, { prefix: '/auth' });
await app.register(syncRoutes, { prefix: '/sync' });

const start = async () => {
  try {
    await app.listen({ port: Number(process.env.PORT) || 3000, host: '0.0.0.0' });
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
};

start();
