import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { queryRows, execResult } from '../db/pool.js';
import type { RowDataPacket } from 'mysql2/promise';
import { requirePermission, requireSuperAdmin } from '../security/rbac.js';
import type { FastifyRequest, FastifyReply, FastifyInstance } from 'fastify';
import { PROJECT_ROOT } from '../config/env.js';

const APK_MAP: Record<string, string> = {
  'parent-student': path.resolve(PROJECT_ROOT, 'android', 'parent-student-app', 'build', 'outputs', 'apk', 'debug', 'parent-student-app-debug.apk'),
  'staff-admin': path.resolve(PROJECT_ROOT, 'android', 'staff-admin-app', 'build', 'outputs', 'apk', 'debug', 'staff-admin-app-debug.apk'),
  'driver-gps': path.resolve(PROJECT_ROOT, 'android', 'driver-gps-app', 'build', 'outputs', 'apk', 'debug', 'driver-gps-app-debug.apk'),
};

const artifacts = ['parent-student','staff-admin','driver-gps','biometric-agent'] as const;
async function checkDistribution(req: FastifyRequest, reply: FastifyReply, artifact: string){
  const [rule] = await queryRows<RowDataPacket>('SELECT restricted FROM artifact_access WHERE artifact=?',[artifact]);
  if(rule?.restricted) await requirePermission('app_'+artifact,'export')(req,reply);
  reply.header('Cache-Control','private, no-store');
}
export async function downloadRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/v1/downloads/policy',async (_req,reply)=>{
    const rows=await queryRows<RowDataPacket>('SELECT artifact FROM artifact_access WHERE restricted=1');
    return reply.header('Cache-Control','no-store').send({restricted:rows.map(r=>r.artifact)});
  });
  app.put('/api/v1/admin/download-policy',{preHandler:requireSuperAdmin()},async(req,reply)=>{
    const input=z.object({artifact:z.enum(artifacts),restricted:z.boolean()}).safeParse(req.body);
    if(!input.success)return reply.code(400).send({error:'Invalid application policy'});
    await execResult('INSERT INTO artifact_access(artifact,restricted) VALUES(?,?) ON DUPLICATE KEY UPDATE restricted=VALUES(restricted)',[input.data.artifact,input.data.restricted]);
    return {saved:true};
  });
  app.get('/api/v1/downloads/biometric-agent.exe', async (req, reply) => {
    await checkDistribution(req,reply,'biometric-agent'); if(reply.sent)return;
    const exePath = path.resolve(PROJECT_ROOT, 'desktop', 'biometric-agent', 'publish', 'MultiSchoolBiometricAgent.exe');
    if (!fs.existsSync(exePath)) {
      return reply.code(404).send({ error: 'Biometric Agent .exe not yet built' });
    }
    reply.header('Content-Length',fs.statSync(exePath).size);
    reply.header('Content-Disposition', 'attachment; filename="MultiSchoolBiometricAgent.exe"');
    reply.header('Content-Type', 'application/vnd.microsoft.portable-executable');
    return reply.send(fs.createReadStream(exePath));
  });

  app.get('/api/v1/downloads/apk/:appSlug', async (req, reply) => {
    const slug = (req.params as { appSlug: string }).appSlug;
    const apkPath = Object.hasOwn(APK_MAP,slug) ? APK_MAP[slug] : undefined;
    if (!apkPath || !fs.existsSync(apkPath)) {
      return reply.code(404).send({ error: `APK not found for ${slug}` });
    }
    await checkDistribution(req,reply,slug); if(reply.sent)return;
    reply.header('Content-Length',fs.statSync(apkPath).size);
    reply.header('Content-Disposition', `attachment; filename="multischoolerp-${slug}.apk"`);
    reply.header('Content-Type', 'application/vnd.android.package-archive');
    return reply.send(fs.createReadStream(apkPath));
  });
}
