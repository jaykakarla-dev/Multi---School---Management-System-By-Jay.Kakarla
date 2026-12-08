import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const template = new URL('../.env.example', import.meta.url);
const destination = new URL('../.env', import.meta.url);
const secrets = ['AES_256_KEY', 'JWT_SECRET', 'JWT_REFRESH_SECRET', 'DEVICE_INGEST_KEY', 'ERP_BOOTSTRAP_ADMIN_PASSWORD'];
let config = readFileSync(template, 'utf8');
for (const variable of secrets) {
  config = config.replace(new RegExp('^' + variable + '=\\r?$', 'm'), () => variable + '=' + randomBytes(32).toString('hex'));
}
try {
  writeFileSync(destination, config, { flag: 'wx', mode: 0o600 });
  console.log('Created .env with private installation credentials. Configure the database connection there.');
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
  console.log('Using the existing .env file.');
}
