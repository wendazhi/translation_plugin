import type { FastifyInstance } from 'fastify';
import { registerUser, loginUser } from '../services/auth.js';

const authBodySchema = {
  body: {
    type: 'object',
    required: ['email', 'password'],
    properties: {
      email: { type: 'string', format: 'email' },
      password: { type: 'string', minLength: 6 },
    },
  },
};

export async function authRoutes(app: FastifyInstance) {
  app.post('/register', { schema: authBodySchema }, async (request, reply) => {
    const { email, password } = request.body as { email: string; password: string };
    try {
      const user = await registerUser(email, password);
      const token = app.jwt.sign({ userId: user.id });
      return { token, user };
    } catch (err) {
      if (err instanceof Error && err.message === 'Email already registered') {
        reply.status(400);
        return { error: err.message };
      }
      reply.status(500);
      return { error: 'Internal server error' };
    }
  });

  app.post('/login', { schema: authBodySchema }, async (request, reply) => {
    const { email, password } = request.body as { email: string; password: string };
    try {
      const { userId, deviceId } = await loginUser(email, password);
      const token = app.jwt.sign({ userId, deviceId });
      return { token, deviceId };
    } catch (err) {
      if (err instanceof Error && err.message === 'Invalid credentials') {
        reply.status(401);
        return { error: err.message };
      }
      reply.status(500);
      return { error: 'Internal server error' };
    }
  });

  app.post('/refresh', async (request, reply) => {
    try {
      const decoded = await request.jwtVerify() as { userId: string; deviceId?: string };
      if (!decoded || typeof decoded.userId !== 'string') {
        reply.status(401);
        return { error: 'Invalid token' };
      }
      const token = app.jwt.sign(decoded);
      return { token };
    } catch {
      reply.status(401);
      return { error: 'Invalid token' };
    }
  });
}
