'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', '..', 'server', 'package.json'),
);
// Boots the real API (`node server.js`) against a throwaway PostgreSQL schema,
// so HTTP tests stay independent of how the server is organised internally.
const { spawn } = require('node:child_process');
const net = require('node:net');
const path = require('node:path');

const SERVER_DIR = path.join(__dirname, '..', '..', '..', 'server');
const JWT_SECRET = 'route-test-jwt-secret';
const SUPER_ADMIN = { username: 'route-super', password: 'route-super-password' };

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

function waitUntilListening(child) {
  return new Promise((resolve, reject) => {
    let output = '';
    const timer = setTimeout(() => reject(new Error(`API did not start in time:\n${output}`)), 90000);
    const collect = (chunk) => {
      output += chunk;
      if (output.includes('Tarawing API listening')) {
        clearTimeout(timer);
        resolve();
      }
    };
    child.stdout.on('data', collect);
    child.stderr.on('data', collect);
    child.once('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`API exited with ${code} before listening:\n${output}`));
    });
  });
}

async function startApiServer(connectionString, { env: extraEnv = {} } = {}) {
  const url = new URL(connectionString);
  if (!url.pathname.endsWith('_test')) {
    throw new Error('TEST_DATABASE_URL must point to a database whose name ends with _test.');
  }
  const { Client } = serverRequire('pg');
  const client = new Client({ connectionString });
  await client.connect();
  const schema = `tarawing_routes_${process.pid}_${Date.now()}`;
  await client.query(`CREATE SCHEMA "${schema}"`);
  await client.query('SELECT set_config($1,$2,false)', ['search_path', schema]);

  const database = {
    all: async (sql, params = []) => (await client.query(sql, params)).rows,
    one: async (sql, params = []) => (await client.query(sql, params)).rows[0] || null,
    run: (sql, params = []) => client.query(sql, params),
  };

  url.searchParams.set('options', `-c search_path=${schema}`);
  const port = await freePort();
  let child;
  let written = '';

  /** A connection cut off says nothing by itself: whether the API is still there, and its last words, do. */
  function noAnswer(method, route, cause) {
    const state = child.exitCode === null && child.signalCode === null
      ? 'is still running' : `has ended (code ${child.exitCode}, signal ${child.signalCode})`;
    const reason = cause.cause?.code || cause.message;
    return new Error(`${method} ${route} got no answer (${reason}). The API ${state}. It last wrote:\n${written}`, { cause });
  }

  /** Gives the code the server left with. */
  async function stop() {
    let code = child?.exitCode;
    if (child && child.exitCode === null) {
      const exited = new Promise((resolve) => child.once('exit', resolve));
      child.kill();
      code = await exited;
    }
    await client.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await client.end();
    return code;
  }

  try {
    child = spawn(process.execPath, ['server.js'], {
      cwd: SERVER_DIR,
      env: {
        ...process.env,
        DATABASE_URL: url.toString(),
        PORT: String(port),
        NODE_ENV: 'development',
        DB_REINIT: 'false',
        SEED_DEMO_DATA: 'true',
        JWT_SECRET,
        SETTINGS_ENCRYPTION_KEY: 'route-test-settings-key',
        ADMIN_USERNAME: SUPER_ADMIN.username,
        ADMIN_TOKEN: SUPER_ADMIN.password,
        ALLOWED_ORIGIN: '*',
        LOG_HTTP: 'false',
        LOG_FORMAT: 'text',
        ...extraEnv,
      },
    });
    const keep = (chunk) => { written = (written + chunk).slice(-4000); };
    child.stdout.on('data', keep);
    child.stderr.on('data', keep);
    await waitUntilListening(child);
    const isolated = await database.one('SELECT to_regclass($1) AS name', [`${schema}.users`]);
    if (!isolated.name) throw new Error('API did not create its tables in the temporary schema.');
  } catch (error) {
    await stop();
    throw error;
  }

  // Tests hold a sign-in as a token: it is sent the way a page of ours sends it, and
  // the one an answer sets as a cookie is added to `data.token`.
  // `rawBody` is sent as it is, to check how the API answers broken JSON.
  async function call(method, route, { token, body, rawBody, headers: extra } = {}) {
    const headers = { ...extra };
    if (token) Object.assign(headers, { Cookie: `tarawing_user=${token}; tarawing_admin=${token}`, 'X-Tarawing-Client': 'web' });
    const payload = rawBody ?? (body === undefined ? undefined : JSON.stringify(body));
    if (payload !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(`http://127.0.0.1:${port}${route}`, {
      method,
      headers,
      body: payload,
    }).catch((error) => { throw noAnswer(method, route, error); });
    const type = response.headers.get('content-type') || '';
    if (type.includes('application/json')) {
      const answer = await response.json();
      const set = /^tarawing_(?:user|admin)=([^;]+)/.exec(response.headers.getSetCookie()[0] || '');
      if (set) answer.data.token = set[1];
      return { status: response.status, body: answer };
    }
    const bytes = Buffer.from(await response.arrayBuffer());
    return {
      status: response.status,
      body: {
        contentType: type,
        contentDisposition: response.headers.get('content-disposition'),
        cacheControl: response.headers.get('cache-control'),
        magic: bytes.subarray(0, 4).toString('latin1'),
      },
    };
  }

  return { call, database, stop, url: `http://127.0.0.1:${port}` };
}

module.exports = { JWT_SECRET, SUPER_ADMIN, startApiServer };
