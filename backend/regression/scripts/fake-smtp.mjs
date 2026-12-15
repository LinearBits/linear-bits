import fs from 'node:fs';
import net from 'node:net';

const host = process.env.SMTP_STUB_HOST ?? '127.0.0.1';
const port = Number(process.env.SMTP_STUB_PORT ?? '18072');
const summaryPath = process.env.SMTP_STUB_SUMMARY;
if (!Number.isInteger(port) || port < 1 || port > 65535 || !summaryPath) {
  throw new Error('SMTP_STUB_PORT and SMTP_STUB_SUMMARY are required');
}

const summary = { connections: 0, messages: 0, commands: 0, rejected: 0 };
const server = net.createServer((socket) => {
  summary.connections++;
  let buffer = '';
  let inData = false;
  socket.setEncoding('utf8');
  socket.on('error', () => {});
  socket.write('220 localhost Linear Pad local regression SMTP\r\n');
  socket.on('data', (chunk) => {
    buffer += chunk;
    for (;;) {
      const lineEnd = buffer.indexOf('\r\n');
      if (lineEnd < 0) break;
      const line = buffer.slice(0, lineEnd);
      buffer = buffer.slice(lineEnd + 2);
      if (inData) {
        if (line === '.') {
          inData = false;
          summary.messages++;
          socket.write('250 2.0.0 queued locally\r\n');
        }
        continue;
      }
      summary.commands++;
      const command = line.trim().split(/\s+/, 1)[0]?.toUpperCase();
      switch (command) {
        case 'EHLO':
          socket.write('250-localhost\r\n250 8BITMIME\r\n');
          break;
        case 'HELO':
        case 'MAIL':
        case 'RCPT':
        case 'RSET':
        case 'NOOP':
          socket.write('250 2.0.0 OK\r\n');
          break;
        case 'DATA':
          inData = true;
          socket.write('354 End data with <CR><LF>.<CR><LF>\r\n');
          break;
        case 'QUIT':
          socket.write('221 2.0.0 bye\r\n');
          socket.end();
          break;
        default:
          summary.rejected++;
          socket.write('502 5.5.2 command not implemented\r\n');
      }
    }
  });
});

function writeSummary() {
  fs.writeFileSync(summaryPath, `${JSON.stringify(summary, null, 2)}\n`);
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(() => {
    writeSummary();
    process.exit(0);
  }));
}
process.on('exit', writeSummary);
server.listen(port, host, () => console.log(`fake SMTP listening on ${host}:${port}`));
