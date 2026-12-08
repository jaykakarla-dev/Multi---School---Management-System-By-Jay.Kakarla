import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { env, PROJECT_ROOT } from '../config/env.js';

export const BiometricDeviceConfigSchema = z.object({
  deviceCode: z.string().min(2).max(64),
  serialNumber: z.string().min(2).max(100),
  name: z.string().min(2).max(120),
  vendor: z.string().default('ZKTeco'),
  protocol: z.string().default('ADMS'),
  ipAddress: z.string().min(3).max(64),
  port: z.coerce.number().int().min(1).max(65535).default(4370),
  schoolCode: z.string().min(2).max(32),
  location: z.string().default('Main Gate'),
  autoSyncSeconds: z.coerce.number().int().min(5).max(3600).default(30),
  offlineBufferEnabled: z.boolean().default(true),
  enabled: z.boolean().default(true),
});

export const GpsDeviceConfigSchema = z.object({
  deviceCode: z.string().min(2).max(64),
  imei: z.string().min(4).max(64),
  name: z.string().min(2).max(120),
  vendor: z.string().default('Teltonika'),
  protocol: z.string().default('GT06/HTTP'),
  vehicleNumber: z.string().min(2).max(64),
  schoolCode: z.string().min(2).max(32),
  routeCode: z.string().default('RT-01'),
  pingIntervalSeconds: z.coerce.number().int().min(2).max(300).default(5),
  enabled: z.boolean().default(true),
});

export const DevicesConfigFileSchema = z.object({
  biometricDevices: z.array(BiometricDeviceConfigSchema),
  gpsDevices: z.array(GpsDeviceConfigSchema),
});

export type DevicesConfigFile = z.infer<typeof DevicesConfigFileSchema>;

export function getDevicesConfigPath(): string {
  return env.NODE_ENV === 'test'
    ? path.resolve(PROJECT_ROOT, 'output', 'qa', env.DB_NAME, 'devices.json')
    : path.resolve(PROJECT_ROOT, 'config', 'devices.json');
}

export function loadDevicesConfig(): DevicesConfigFile {
  const local = getDevicesConfigPath();
  const filePath = fs.existsSync(local) ? local : path.resolve(PROJECT_ROOT, 'config/devices.example.json');
  const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  return DevicesConfigFileSchema.parse(raw);
}

export function saveDevicesConfig(data: DevicesConfigFile): void {
  const validated = DevicesConfigFileSchema.parse(data);
  const filePath = getDevicesConfigPath();
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(validated, null, 2)}\n`, 'utf8');
}
