import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const LOGS_DIR = path.join(ROOT, 'backups', 'logs');
fs.mkdirSync(LOGS_DIR, { recursive: true });

const args = new Set(process.argv.slice(2));
const noBrowser = args.has('--no-browser');

function isPortListening(port) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(500);
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('timeout', () => {
      socket.destroy();
      resolve(false);
    });
    socket.once('error', () => {
      socket.destroy();
      resolve(false);
    });
    socket.connect(port, '127.0.0.1');
  });
}

function canBindFreePort(port) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.unref();
    srv.once('error', () => resolve(false));
    srv.listen({ port, host: '127.0.0.1' }, () => {
      srv.close(() => resolve(true));
    });
  });
}

function httpGetText(port, urlPath) {
  return new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port, path: urlPath, timeout: 1200 }, (res) => {
      let data = '';
      res.on('data', (chunk) => {
        data += String(chunk);
      });
      res.on('end', () => resolve({ status: res.statusCode ?? 0, body: data }));
    });
    req.on('error', () => resolve({ status: 0, body: '' }));
    req.on('timeout', () => {
      req.destroy();
      resolve({ status: 0, body: '' });
    });
  });
}

async function resolveServicePort(candidates, probePath, probeMatcher) {
  // First pass: check if our OWN service is already healthy on any candidate port
  for (const port of candidates) {
    if (await isPortListening(port)) {
      const res = await httpGetText(port, probePath);
      if (res.status === 200 && await probeMatcher(res.body, port)) {
        return { port, alreadyRunning: true };
      }
    }
  }
  // Second pass: find first genuinely unused port (never killing other apps)
  for (const port of candidates) {
    if (!(await isPortListening(port)) && (await canBindFreePort(port))) {
      return { port, alreadyRunning: false };
    }
  }
  throw new Error(`No available port found in [${candidates.join(', ')}]`);
}

function spawnDetachedService(name, cmd, cmdArgs, cwd, extraEnv) {
  const out = fs.openSync(path.join(LOGS_DIR, `${name}.out.log`), 'a');
  const err = fs.openSync(path.join(LOGS_DIR, `${name}.err.log`), 'a');
  const child = spawn(cmd, cmdArgs, {
    cwd,
    env: { ...process.env, ...extraEnv },
    detached: true,
    shell: false,
    windowsHide: true,
    stdio: ['ignore', out, err],
  });
  child.once('error', error => console.error(`Failed to start ${name}: ${error.message}`));
  fs.closeSync(out);
  fs.closeSync(err);
  child.unref();
  return child.pid;
}

function jsonBody(body) {
  try { return JSON.parse(body); } catch { return {}; }
}

async function waitForService(port, urlPath, matches, timeoutMs = 30000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const res = await httpGetText(port, urlPath);
    if (res.status === 200 && await matches(res.body, port)) return true;
    await new Promise((r) => setTimeout(r, 400));
  }
  return false;
}

async function ensureXamppMariaDb() {
  const up = await isPortListening(3306);
  if (up) {
    console.log('✓ XAMPP MariaDB running on 127.0.0.1:3306');
    return true;
  }
  const xamppStart = 'C:\\xampp\\mysql_start.bat';
  if (fs.existsSync(xamppStart)) {
    console.log('Starting XAMPP MariaDB...');
    spawnDetachedService('mariadb', 'cmd.exe', ['/c', xamppStart], 'C:\\xampp', {});
    const started = Date.now();
    while (Date.now() - started < 8000) {
      if (await isPortListening(3306)) {
        console.log('✓ XAMPP MariaDB started on 127.0.0.1:3306');
        return true;
      }
      await new Promise((r) => setTimeout(r, 400));
    }
  }
  console.warn('! Port 3306 not reachable. Ensure XAMPP MySQL/MariaDB is started.');
  return false;
}

async function main() {
  if (!await ensureXamppMariaDb()) throw new Error('MariaDB is unavailable on port 3306');
  const aiMatches = body => jsonBody(body).service === 'python-ai-analytics';

  const ai = await resolveServicePort(
    [8000, 8001, 8002, 8010, 8020],
    '/health',
    aiMatches
  );
  const backendMatches = body => {
    const data = jsonBody(body);
    return data.service === 'multi-school-erp' && typeof data.instanceId === 'string' &&
      data.pythonAi?.url === `http://127.0.0.1:${ai.port}`;
  };
  const backend = await resolveServicePort(
    [4000, 4001, 4002, 4010, 4020],
    '/api/v1/health',
    backendMatches
  );
  if (!ai.alreadyRunning) {
    const pid = spawnDetachedService(
      'python-ai',
      'python',
      ['-m', 'uvicorn', 'app:app', '--host', '127.0.0.1', '--port', String(ai.port)],
      path.join(ROOT, 'python-ai'),
      {}
    );
    console.log(`Started Python AI on http://127.0.0.1:${ai.port} (PID ${pid})`);
  } else {
    console.log(`✓ Reusing live Python AI on http://127.0.0.1:${ai.port}`);
  }

  if (!await waitForService(ai.port, '/health', aiMatches)) throw new Error('Python AI failed its service check');
  if (!backend.alreadyRunning) {
    const tsx = path.join(ROOT, 'backend', 'node_modules', 'tsx', 'dist', 'cli.mjs');
    const pid = spawnDetachedService(
      'backend',
      process.execPath,
      [tsx, 'src/index.ts'],
      path.join(ROOT, 'backend'),
      {
        PORT: String(backend.port),
        PYTHON_AI_URL: `http://127.0.0.1:${ai.port}`,

      }
    );
    console.log(`Started Backend API on http://127.0.0.1:${backend.port} (PID ${pid})`);
  } else {
    console.log(`✓ Reusing live Backend API on http://127.0.0.1:${backend.port}`);
  }

  const ready = body => backendMatches(body) && jsonBody(body).status === 'ok' && jsonBody(body).pythonAi.connected;
  if (!await waitForService(backend.port, '/api/v1/health', ready)) throw new Error('ERP API, database or AI connection unavailable');
  const instance = jsonBody((await httpGetText(backend.port, '/api/v1/health')).body).instanceId;
  const frontendMatches = async (html, port) => {
    if (!html.includes('<title>Multi-School ERP')) return false;
    const proxy = await httpGetText(port, '/api/v1/health');
    return proxy.status === 200 && jsonBody(proxy.body).instanceId === instance && ready(proxy.body);
  };
  const frontend = await resolveServicePort([5173, 5174, 5175, 5176, 3000, 3001], '/', frontendMatches);
  if (!frontend.alreadyRunning) {
    const viteBin = path.join(ROOT, 'frontend', 'node_modules', 'vite', 'bin', 'vite.js');
    const pid = spawnDetachedService(
      'frontend',
      process.execPath,
      [viteBin, '--port', String(frontend.port), '--strictPort'],
      path.join(ROOT, 'frontend'),
      {
        PORT: String(frontend.port),
        VITE_API_TARGET: `http://127.0.0.1:${backend.port}`,
      }
    );
    console.log(`Started Frontend Vite on http://127.0.0.1:${frontend.port} (PID ${pid})`);
  } else {
    console.log(`✓ Reusing live Frontend Vite on http://127.0.0.1:${frontend.port}`);
  }

  const feReady = await waitForService(frontend.port, '/', frontendMatches);
  if (!feReady) throw new Error('Website could not reach the selected ERP backend through its API proxy');
  const liveUrl = `http://127.0.0.1:${frontend.port}`;
  const runtimeState = {
    aiPort: ai.port,
    backendPort: backend.port,
    frontendPort: frontend.port,
    liveUrl,
    backendHealthy: true,
    aiHealthy: true,
    frontendHealthy: feReady,
    updatedAt: new Date().toISOString(),
  };
  fs.writeFileSync(path.join(ROOT, '.runtime-ports.json'), JSON.stringify(runtimeState, null, 2));

  console.log('Multi-School ERP Ready:', JSON.stringify(runtimeState));

  if (!noBrowser && feReady) {
    if (process.platform === 'win32') {
      spawn('cmd.exe', ['/c', 'start', '', liveUrl], {
        detached: true,
        windowsHide: true,
        stdio: 'ignore',
      }).unref();
    } else if (process.platform === 'darwin') {
      spawn('open', [liveUrl], { detached: true, stdio: 'ignore' }).unref();
    } else {
      spawn('xdg-open', [liveUrl], { detached: true, stdio: 'ignore' }).unref();
    }
    console.log(`Opened live browser at ${liveUrl}`);
  }
}

main().catch((err) => {
  console.error('Auto-launch failed:', err);
  process.exit(1);
});
