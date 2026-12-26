'use strict';
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
process.env.LOG_FORMAT = 'json';
process.env.LOG_HTTP = 'true';
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const test = require('node:test');
const { httpLogger, loggedPath } = serverRequire('./utils/logger');

/** The line written for one request, and the number it was given. */
function logged(t, { path = '/api/faq', header, finished = true }) {
  const lines = [];
  const write = t.mock.method(process.stdout, 'write', (line) => { lines.push(line); return true; });
  const res = Object.assign(new EventEmitter(), {
    statusCode: 200, writableFinished: finished, headers: {}, setHeader(name, value) { this.headers[name] = value; },
  });
  httpLogger({ method: 'GET', path, headers: header ? { 'x-request-id': header } : {} }, res, () => {});
  res.emit('close');
  write.mock.restore();
  return { line: JSON.parse(lines.find((text) => text.includes('"msg":"http"'))), id: res.headers['X-Request-Id'] };
}

test('a request number is taken over only when it looks like one', (t) => {
  assert.equal(logged(t, { header: 'abc-123_X' }).id, 'abc-123_X');
  for (const header of [undefined, 'x'.repeat(65), 'a b', '<script>']) assert.match(logged(t, { header }).id, /^[0-9a-f]{16}$/);
});

test('the keys that open a reading are not written down', (t) => {
  assert.equal(logged(t, { path: '/api/share/shr_secret/picture' }).line.path, '/api/share/:id/picture');
  assert.equal(loggedPath('/api/readings/rd_secret'), '/api/readings/:id');
  assert.equal(loggedPath('/api/admin/readings/rd_secret/notes'), '/api/admin/readings/:id/notes');
  assert.equal(loggedPath('/api/readings'), '/api/readings');
});

test('a request that was cut off is written down as such', (t) => {
  assert.equal(logged(t, { finished: false }).line.aborted, true);
  assert.equal(logged(t, {}).line.aborted, undefined);
});
