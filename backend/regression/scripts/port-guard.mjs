import net from 'node:net';

const [mode, host, rawPort, rawTimeout = '30000'] = process.argv.slice(2);
const port = Number(rawPort);
const timeoutMs = Number(rawTimeout);
if (!['assert-free', 'wait-open'].includes(mode) || !host || !Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('usage: node port-guard.mjs assert-free|wait-open HOST PORT [TIMEOUT_MS]');
}

function probe() {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port });
    socket.setTimeout(500);
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('timeout', () => {
      socket.destroy();
      resolve(false);
    });
    socket.once('error', () => resolve(false));
  });
}

if (mode === 'assert-free') {
  if (await probe()) {
    console.error(`${host}:${port} is already in use`);
    process.exitCode = 1;
  }
} else {
  const deadline = Date.now() + timeoutMs;
  while (!(await probe())) {
    if (Date.now() >= deadline) {
      console.error(`${host}:${port} did not open within ${timeoutMs}ms`);
      process.exitCode = 1;
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}
