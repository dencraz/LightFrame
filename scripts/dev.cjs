const { spawn, execSync } = require('child_process');
const http = require('http');
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const root = path.resolve(__dirname, '..');
const normalizedRoot = root.toLowerCase();
const apiPort = Number(process.env.PORT || 3000);
const vitePort = Number(process.env.VITE_PORT || 5173);
const viteEntry = path.join(path.dirname(require.resolve('vite/package.json')), 'bin', 'vite.js');

const children = [];
let stopping = false;

function runCommand(cmd, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd: root,
      stdio: 'inherit',
      shell: false,
    });
    child.on('error', reject);
    child.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`Команда завершилась с кодом ${code}`));
    });
  });
}

async function ensureDatabaseReady() {
  console.log('Подготовка базы данных перед запуском сервера...');
  if (process.platform === 'win32') {
    const startDbScript = path.join(root, 'scripts', 'start-db.ps1');
    await runCommand('powershell.exe', [
      '-NoProfile',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      startDbScript,
    ]);
  } else {
    const initDbScript = path.join(root, 'scripts', 'init-db.cjs');
    await runCommand(process.execPath, [initDbScript]);
  }
}

function getListenersOnPort(port) {
  const results = [];
  if (process.platform === 'win32') {
    try {
      const out = execSync('netstat -ano -p TCP', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
      const lines = out.split(/\r?\n/);
      const pids = new Set();
      for (const line of lines) {
        if (!/LISTENING/i.test(line)) continue;
        const parts = line.trim().split(/\s+/);
        if (parts.length < 5) continue;
        const localAddr = parts[1] || '';
        const pid = Number(parts[4]);
        if (!pid || pid === process.pid) continue;
        const portMatch = localAddr.match(/:(\d+)$/);
        if (portMatch && Number(portMatch[1]) === port) {
          pids.add(pid);
        }
      }
      for (const pid of pids) {
        results.push(inspectProcess(pid));
      }
    } catch {}
  } else {
    try {
      const out = execSync(`lsof -nP -iTCP:${port} -sTCP:LISTEN -Fp 2>/dev/null || true`, {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      });
      const pids = new Set();
      for (const line of out.split(/\r?\n/)) {
        if (line.startsWith('p')) {
          const pid = Number(line.slice(1));
          if (pid && pid !== process.pid) pids.add(pid);
        }
      }
      for (const pid of pids) {
        results.push(inspectProcess(pid));
      }
    } catch {}
  }
  return results;
}

function inspectProcess(pid) {
  const info = { pid, name: `PID ${pid}`, commandLine: '' };
  if (!pid) return info;
  if (process.platform === 'win32') {
    try {
      const psCmd = `Get-CimInstance Win32_Process -Filter "ProcessId = ${pid}" | Select-Object Name,CommandLine | ConvertTo-Json -Compress`;
      const raw = execSync(`powershell -NoProfile -Command "${psCmd}"`, {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim();
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.Name) info.name = String(parsed.Name);
        if (parsed.CommandLine) info.commandLine = String(parsed.CommandLine);
      }
    } catch {}
  } else {
    try {
      const comm = execSync(`ps -p ${pid} -o comm=`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
      const args = execSync(`ps -p ${pid} -o args=`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
      if (comm) info.name = comm;
      if (args) info.commandLine = args;
    } catch {}
  }
  return info;
}

function isOwnProjectProcess(procInfo) {
  if (!procInfo) return false;
  const cmd = (procInfo.commandLine || '').toLowerCase();
  const name = (procInfo.name || '').toLowerCase();
  if (cmd.includes(normalizedRoot)) return true;
  if (
    (name === 'node.exe' || name === 'node') &&
    (cmd.includes('server/app.cjs') ||
      cmd.includes('server\\app.cjs') ||
      cmd.includes('scripts/dev.cjs') ||
      cmd.includes('scripts\\dev.cjs') ||
      cmd.includes('vite'))
  ) {
    return true;
  }
  return false;
}

function killPid(pid) {
  if (!pid) return;
  if (process.platform === 'win32') {
    execSync(`taskkill /PID ${pid} /F /T`, { stdio: 'ignore' });
  } else {
    process.kill(pid, 'SIGTERM');
  }
}

async function waitPortFree(port, timeoutMs = 4000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (!getListenersOnPort(port).length) return true;
    await new Promise((r) => setTimeout(r, 150));
  }
  return getListenersOnPort(port).length === 0;
}

async function resolvePortConflict(port, roleLabel) {
  const listeners = getListenersOnPort(port);
  if (!listeners.length) return true;

  for (const procInfo of listeners) {
    if (isOwnProjectProcess(procInfo)) {
      console.log(`Порт ${port} (${roleLabel}) занят предыдущим процессом LightFrame (${procInfo.name}, PID ${procInfo.pid}). Завершаю и перезапускаю...`);
      try {
        killPid(procInfo.pid);
      } catch (err) {
        console.error(`Не удалось завершить процесс PID ${procInfo.pid}:`, err.message);
        return false;
      }
    } else {
      console.error(`ВНИМАНИЕ: Порт ${port} (${roleLabel}) уже занят другой программой: ${procInfo.name} (PID ${procInfo.pid}).`);
      if (procInfo.commandLine) {
        console.error(`Команда процесса: ${procInfo.commandLine}`);
      }
      console.error('Этот процесс не относится к LightFrame, поэтому он не был завершён. Освободите порт или смените его в .env и запустите снова.');
      return false;
    }
  }

  const freed = await waitPortFree(port);
  if (!freed) {
    console.error(`Порт ${port} (${roleLabel}) не освободился вовремя.`);
    return false;
  }
  return true;
}

function removeStaleViteLocks() {
  const candidateDirs = [
    path.join(root, 'node_modules', '.vite'),
    path.join(root, '.vite'),
  ];
  for (const dir of candidateDirs) {
    try {
      if (!fs.existsSync(dir)) continue;
      for (const entry of fs.readdirSync(dir)) {
        if (entry.toLowerCase().includes('lock')) {
          fs.rmSync(path.join(dir, entry), { force: true, recursive: true });
        }
      }
    } catch {}
  }
}

function stopAll(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (child && !child.killed) {
      try {
        if (process.platform === 'win32' && child.pid) {
          execSync(`taskkill /PID ${child.pid} /F /T`, { stdio: 'ignore' });
        } else {
          child.kill();
        }
      } catch {}
    }
  }
  process.exitCode = code;
}

function attachProcess(child, label) {
  children.push(child);
  child.on('error', (error) => {
    console.error(`Не удалось запустить ${label}:`, error.message);
    stopAll(1);
  });
  child.on('exit', (code) => {
    if (!stopping && code !== 0) stopAll(code || 1);
  });
  return child;
}

function checkApiReady() {
  return new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port: apiPort, path: '/health', timeout: 1000 }, (res) => {
      res.resume();
      resolve(res.statusCode >= 200 && res.statusCode < 600);
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => { req.destroy(); resolve(false); });
  });
}

async function waitForApi(timeoutMs = 25000) {
  const started = Date.now();
  while (!stopping && Date.now() - started < timeoutMs) {
    if (await checkApiReady()) return true;
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

async function main() {
  const apiOk = await resolvePortConflict(apiPort, 'API');
  if (!apiOk) {
    process.exit(1);
  }

  const viteOk = await resolvePortConflict(vitePort, 'Vite');
  if (!viteOk) {
    process.exit(1);
  }

  try {
    await ensureDatabaseReady();
  } catch (err) {
    console.error('Не удалось запустить/подготовить БД:', err.message);
    process.exit(1);
  }

  if (stopping) return;
  removeStaleViteLocks();

  console.log('Запуск LightFrame API...');
  attachProcess(spawn(process.execPath, ['server/app.cjs'], { cwd: root, stdio: 'inherit' }), 'API');

  const ready = await waitForApi();
  if (stopping) return;
  if (!ready) {
    console.warn(`API не ответил на порту ${apiPort} за 25 секунд — запускаю Vite.`);
  }
  attachProcess(spawn(process.execPath, [viteEntry, '--bypass-lock'], { cwd: root, stdio: 'inherit' }), 'Vite');
}

process.on('SIGINT', () => stopAll(0));
process.on('SIGTERM', () => stopAll(0));

main();
