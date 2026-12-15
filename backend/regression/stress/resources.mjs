import fs from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

async function processSample(pid) {
  const { stdout } = await execFileAsync('ps', ['-o', 'rss=', '-o', '%cpu=', '-p', String(pid)]);
  const [rss, cpu] = stdout.trim().split(/\s+/).map(Number);
  if (!Number.isFinite(rss) || !Number.isFinite(cpu)) throw new Error(`invalid process sample for PID ${pid}`);
  const result = await execFileAsync('lsof', ['-a', '-p', String(pid)], { maxBuffer: 4 * 1024 * 1024 });
  const fileDescriptors = Math.max(0, result.stdout.trim().split('\n').length - 1);
  return { rssKiB: rss, cpuPercent: cpu, fileDescriptors };
}

async function databaseSample(databaseUrl) {
  const query = `select
    count(*) filter (where pid <> pg_backend_pid()),
    count(*) filter (where pid <> pg_backend_pid() and state = 'active'),
    count(*) filter (where pid <> pg_backend_pid() and state = 'idle in transaction')
  from pg_stat_activity where datname = current_database()`;
  const { stdout } = await execFileAsync('psql', [
    '--no-psqlrc', '--tuples-only', '--no-align', '--field-separator=,',
    '--dbname', databaseUrl, '--command', query
  ]);
  const [connections, active, idleInTransaction] = stdout.trim().split(',').map(Number);
  if (![connections, active, idleInTransaction].every(Number.isFinite)) throw new Error('invalid PostgreSQL resource sample');
  return { connections, active, idleInTransaction };
}

function processAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function maximum(samples, key) {
  return samples.length ? Math.max(...samples.map((sample) => sample[key])) : 0;
}

export function inspectServerLog(log) {
  return {
    criticalLogMarkers: (log.match(/"level":"(?:ERROR|FATAL)"|\bpanic\b|\bdeadlock\b|too many clients|context deadline exceeded/gi) ?? []).length,
    serverLogBytes: Buffer.byteLength(log)
  };
}

export async function startResourceMonitor({ pid, databaseUrl, serverLog, intervalMs = 1000 }) {
  const samples = [];
  const errors = [];
  let sampling = false;
  let stopped = false;

  async function sample() {
    if (sampling || stopped) return;
    sampling = true;
    try {
      const [process, database] = await Promise.all([processSample(pid), databaseSample(databaseUrl)]);
      samples.push({ at: new Date().toISOString(), ...process, ...database });
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    } finally {
      sampling = false;
    }
  }

  await sample();
  const timer = setInterval(sample, intervalMs);
  return async function stop() {
    clearInterval(timer);
    while (sampling) await new Promise((resolve) => setTimeout(resolve, 20));
    stopped = false;
    await sample();
    stopped = true;
    const first = samples[0] ?? { rssKiB: 0, fileDescriptors: 0 };
    const last = samples.at(-1) ?? first;
    const rssAllowance = Math.max(first.rssKiB * 0.2, 64 * 1024);
    const fdAvailable = first.fileDescriptors >= 0 && last.fileDescriptors >= 0;
    let log = '';
    try {
      log = fs.readFileSync(serverLog, 'utf8');
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
    const logInspection = inspectServerLog(log);
    return {
      samples: samples.length,
      sampleErrors: errors.length,
      baselineRssKiB: first.rssKiB,
      peakRssKiB: maximum(samples, 'rssKiB'),
      finalRssKiB: last.rssKiB,
      rssRecovered: last.rssKiB <= first.rssKiB + rssAllowance,
      peakCpuPercent: maximum(samples, 'cpuPercent'),
      baselineFileDescriptors: first.fileDescriptors,
      peakFileDescriptors: maximum(samples.filter((sample) => sample.fileDescriptors >= 0), 'fileDescriptors'),
      finalFileDescriptors: last.fileDescriptors,
      fileDescriptorsRecovered: fdAvailable && last.fileDescriptors <= first.fileDescriptors + 32,
      maxDatabaseConnections: maximum(samples, 'connections'),
      maxActiveDatabaseConnections: maximum(samples, 'active'),
      finalIdleInTransaction: last.idleInTransaction ?? -1,
      serverAliveAtStop: processAlive(pid),
      ...logInspection
    };
  };
}
