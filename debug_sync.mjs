import Fastify from 'fastify';
import jwt from '@fastify/jwt';
import { syncRoutes } from './src/routes/sync.js';

const app = Fastify();
app.register(jwt, { secret: 'test-secret' });
app.register(syncRoutes, { prefix: '/sync' });

await app.ready();

const token = app.jwt.sign({ userId: 'user-1' });
const res = await app.inject({
  method: 'POST',
  url: '/sync/push',
  headers: { Authorization: `Bearer ${token}` },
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
console.log('status', res.statusCode);
console.log('body', res.body);
