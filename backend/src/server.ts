import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyInstance } from 'fastify';
import { env } from './config/env.js';
import { ensureCoreSchema } from './db/schema.js';
import { adminRoutes } from './routes/admin.js';
import { aiRoutes } from './routes/ai.js';
import { authRoutes } from './routes/auth.js';
import { biometricRoutes } from './routes/biometric.js';
import { communicationRoutes } from './routes/communication.js';
import { dashboardPublicRoutes } from './routes/dashboard_public.js';
import { deviceRoutes } from './routes/devices.js';
import { downloadRoutes } from './routes/downloads.js';
import { examRoutes } from './routes/exams.js';
import { feeRoutes } from './routes/fees.js';
import { healthRoutes } from './routes/health.js';
import { hrRoutes } from './routes/hr.js';
import { licensingRoutes } from './routes/licensing.js';
import { operationsRoutes } from './routes/operations.js';
import { reportRoutes } from './routes/reports.js';
import { studentRoutes } from './routes/students.js';
import { transportRoutes } from './routes/transport.js';
import { websiteCmsRoutes } from './routes/websites.js';
import { workspaceRoutes } from './routes/workspaces.js';

export async function buildApp(): Promise<FastifyInstance> {
  await ensureCoreSchema();

  const app = Fastify({
    logger: env.NODE_ENV === 'development',
    bodyLimit: 10 * 1024 * 1024,
  });

  await app.register(helmet, {
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  });

  const allowedOrigins = new Set([
    env.FRONTEND_ORIGIN,
    ...(process.env.ERP_SCHOOL_HOSTS || '').split(',').map(h=>h.trim().toLowerCase()).filter(Boolean).map(h=>'https://'+h),
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:4173',
    'http://127.0.0.1:4173',
  ]);

  await app.register(cors, {
    origin: (origin, cb) => {
      if (!origin || allowedOrigins.has(origin) || /^http:\/\/(localhost|127\.0\.0\.1):\d{2,5}$/.test(origin)) {
        cb(null, true);
      } else {
        cb(new Error('Not allowed by CORS'), false);
      }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });

  await app.register(rateLimit, {
    max: 500,
    timeWindow: '1 minute',
  });

  await app.register(multipart, {
    limits: { fileSize: 15 * 1024 * 1024 },
  });

  // Accept plain-text payloads from ZKTeco ADMS biometric terminals
  app.addContentTypeParser('text/plain', { parseAs: 'string' }, (_req, body, done) => {
    done(null, body);
  });

  app.setErrorHandler((err, _req, reply) => {
    const statusCode =
      typeof err === 'object' && err !== null && 'statusCode' in err && typeof (err as { statusCode?: unknown }).statusCode === 'number'
        ? (err as { statusCode: number }).statusCode
        : 500;
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    if (statusCode >= 500) {
      app.log.error(err);
    }
    reply.code(statusCode).send({
      error: statusCode >= 500 && env.NODE_ENV === 'production' ? 'Internal server error' : message,
    });
  });

  await app.register(healthRoutes);
  await app.register(authRoutes);
  await app.register(adminRoutes);
  await app.register(workspaceRoutes);
  await app.register(deviceRoutes);
  await app.register(studentRoutes);
  await app.register(feeRoutes);
  await app.register(examRoutes);
  await app.register(communicationRoutes);
  await app.register(biometricRoutes);
  await app.register(transportRoutes);
  await app.register(hrRoutes);
  await app.register(operationsRoutes);
  await app.register(aiRoutes);
  await app.register(reportRoutes);
  await app.register(downloadRoutes);
  await app.register(dashboardPublicRoutes);
  await app.register(websiteCmsRoutes);
  await app.register(licensingRoutes);

  return app;
}
