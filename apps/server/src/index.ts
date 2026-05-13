import Fastify from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import { authRoutes } from './routes/auth.js';
import { syncRoutes } from './routes/sync.js';

const app = Fastify({ logger: true });

const allowedOrigin = process.env.CORS_ORIGIN;
if (!allowedOrigin) {
  console.error('CORS_ORIGIN environment variable is required');
  process.exit(1);
}
await app.register(cors, { origin: allowedOrigin });

const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret) {
  console.error('JWT_SECRET environment variable is required');
  process.exit(1);
}
await app.register(jwt, { secret: jwtSecret });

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
