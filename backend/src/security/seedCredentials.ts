import { createHmac, randomBytes } from 'node:crypto';
import { env } from '../config/env.js';

export function qaAccountPassword(email: string): string {
  if (env.NODE_ENV !== 'test' || !/^multi_school_qa_[a-z0-9_]+$/.test(env.DB_NAME)) {
    throw new Error('Test credentials require an isolated multi_school_qa_ database and NODE_ENV=test');
  }
  return createHmac('sha256', env.JWT_SECRET).update('qa-account:' + email.toLowerCase()).digest('hex');
}

export function newSeedPassword(email: string, platformAdmin: boolean): string {
  if (env.NODE_ENV === 'test') return qaAccountPassword(email);
  if (platformAdmin && env.ERP_BOOTSTRAP_ADMIN_PASSWORD) return env.ERP_BOOTSTRAP_ADMIN_PASSWORD;
  return randomBytes(32).toString('base64url');
}
