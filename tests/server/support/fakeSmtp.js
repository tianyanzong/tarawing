'use strict';
// A mail server for tests. `mode` is what it does with a connection: take the mail
// ('accept'), say nothing at all ('silent'), or turn it away ('refuse').
const net = require('node:net');

function fakeSmtp(mode = 'accept') {
  const messages = [];
  const sockets = new Set();
  const state = { mode };
  const server = net.createServer((socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.on('error', () => {});
    if (state.mode === 'silent') return;
    if (state.mode === 'refuse') { socket.end('421 Not now\r\n'); return; }
    let data = null;
    let pending = '';
    socket.write('220 test\r\n');
    socket.on('data', (chunk) => {
      pending += chunk;
      for (let end = pending.indexOf('\r\n'); end >= 0; end = pending.indexOf('\r\n')) {
        const line = pending.slice(0, end);
        pending = pending.slice(end + 2);
        if (data) {
          if (line === '.') { messages.push(data.join('\n')); data = null; socket.write('250 OK\r\n'); } else data.push(line);
        } else if (line === 'DATA') { data = []; socket.write('354 Go on\r\n'); } else if (line === 'QUIT') socket.end('221 Bye\r\n');
        else socket.write('250 OK\r\n');
      }
    });
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => {
    const { port } = server.address();
    resolve({
      messages, state,
      settings: {
        enabled: true, host: '127.0.0.1', port, secure: false, username: '', fromName: 'Tarawing',
        fromEmail: 'from@example.test', replyTo: '', publicSiteUrl: 'https://site.example.test',
      },
      stop: () => { for (const socket of sockets) socket.destroy(); return new Promise((done) => server.close(done)); },
    });
  }));
}

/** Waits until `check` gives a truthy value, and returns it. */
async function eventually(check, what, ms = 15000) {
  const until = Date.now() + ms;
  for (;;) {
    const value = await check();
    if (value) return value;
    if (Date.now() > until) throw new Error(`Never happened: ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

module.exports = { eventually, fakeSmtp };
