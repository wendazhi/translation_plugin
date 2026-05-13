import type { FastifyInstance } from 'fastify';

export async function authRoutes(app: FastifyInstance) {
  app.get('/health', async () => ({ status: 'ok' }));
}
