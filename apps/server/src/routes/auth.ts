import type { FastifyInstance } from 'fastify';
import { registerUser, loginUser } from '../services/auth.js';

export async function authRoutes(app: FastifyInstance) {
  app.post('/register', async (request, reply) => {
    const { email, password } = request.body as { email: string; password: string };
    try {
      const user = await registerUser(email, password);
      const token = app.jwt.sign({ userId: user.id });
      return { token, user };
    } catch (err: any) {
      reply.status(400);
      return { error: err.message };
    }
  });

  app.post('/login', async (request, reply) => {
    const { email, password } = request.body as { email: string; password: string };
    try {
      const { userId, deviceId } = await loginUser(email, password);
      const token = app.jwt.sign({ userId, deviceId });
      return { token, deviceId };
    } catch (err: any) {
      reply.status(401);
      return { error: err.message };
    }
  });

  app.post('/refresh', async (request, reply) => {
    try {
      const decoded = await request.jwtVerify();
      const token = app.jwt.sign(decoded);
      return { token };
    } catch {
      reply.status(401);
      return { error: 'Invalid token' };
    }
  });
}
