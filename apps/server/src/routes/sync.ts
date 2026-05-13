import type { FastifyInstance } from 'fastify';
import { pushWords, pullWords, getSyncStatus } from '../services/sync.js';

export async function syncRoutes(app: FastifyInstance) {
  app.addHook('preHandler', async (request) => {
    await request.jwtVerify();
  });

  app.post('/push', async (request) => {
    const { userId } = request.user as { userId: string };
    const { entries } = request.body as { entries: any[] };
    const result = await pushWords(userId, entries);
    return result;
  });

  app.post('/pull', async (request) => {
    const { userId } = request.user as { userId: string };
    const { lastSyncAt } = request.body as { lastSyncAt: number };
    const result = await pullWords(userId, lastSyncAt);
    return { entries: result };
  });

  app.get('/status', async (request) => {
    const { userId } = request.user as { userId: string };
    return getSyncStatus(userId);
  });
}
