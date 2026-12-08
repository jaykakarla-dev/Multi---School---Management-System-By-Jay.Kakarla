import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

const candidateEnvPaths = [
  path.resolve(process.cwd(), '.env'),
  path.resolve(process.cwd(), '../.env'),
];

for (const envPath of candidateEnvPaths) {
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath });
    break;
  }
}

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  FRONTEND_ORIGIN: z.string().default('http://localhost:5173'),
  PYTHON_AI_URL: z.string().url().default('http://127.0.0.1:8000'),
  DB_HOST: z.string().min(1).default('127.0.0.1'),
  DB_PORT: z.coerce.number().int().min(1).max(65535).default(3306),
  DB_USER: z.string().min(1).default('root'),
  DB_PASSWORD: z.string().default(''),
  DB_NAME: z.string().min(1).default('multi_school_erp'),
  AES_256_KEY: z.string().regex(/^[0-9a-fA-F]{64}$/, 'AES_256_KEY must be a 64-char hex string (32 bytes)'),
  JWT_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  ERP_BOOTSTRAP_ADMIN_PASSWORD: z.preprocess(v => v === '' ? undefined : v, z.string().min(16).optional()),
  DEVICE_INGEST_KEY: z.string().min(16),
  DEVELOPER_MASTER_KEY: z.string().min(16).optional(),
});

export type AppEnv = z.infer<typeof EnvSchema>;

export const env: AppEnv = EnvSchema.parse(process.env);

export const PROJECT_ROOT = fs.existsSync(path.resolve(process.cwd(), 'config/attribution.json'))
  ? process.cwd()
  : path.resolve(process.cwd(), '..');
