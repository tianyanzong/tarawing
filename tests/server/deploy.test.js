'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const load = (name) => import(pathToFileURL(path.join(__dirname, '..', '..', 'scripts', name)).href);

const OLD = 'a'.repeat(40);
const NEW = 'b'.repeat(40);

function write(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}
const read = (file) => fs.readFileSync(file, 'utf8');

/** A build repo and a live directory on disk; git, npm and pm2 are recorded fakes. */
function sandbox(t, { failCommand, healthy = () => true, deployed = OLD, dirty = '', ci = () => 'passed' } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tarawing-deploy-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const config = {
    repoUrl: 'https://example.test/repo.git',
    repoDir: path.join(root, 'tarawing-auto'),
    targetDir: path.join(root, 'tarawing'),
    branch: 'main',
    pm2Apps: ['tarawing-server', 'tarawing-client'],
    healthUrls: ['http://api/health', 'http://web/'],
    healthAttempts: 2,
    backupKeep: 2,
    force: false,
    requireCi: true,
  };
  const repo = (...parts) => path.join(config.repoDir, ...parts);
  fs.mkdirSync(repo('.git'), { recursive: true });
  write(repo('server', 'server.js'), 'new server');
  write(repo('server', 'node_modules', 'dep.js'), 'dep');
  write(repo('server', '.env'), 'MUST NOT SHIP');
  write(repo('client', 'package.json'), '{}');
  write(repo('client', 'next.config.js'), 'config');
  write(repo('client', 'public', 'a.txt'), 'a');
  write(repo('client', 'node_modules', 'next.js'), 'next');
  write(repo('client', 'app', 'page.tsx'), 'source');
  write(path.join(config.targetDir, 'server', 'server.js'), 'old server');
  write(path.join(config.targetDir, 'server', '.env'), 'SECRET=live');
  if (deployed) write(path.join(config.targetDir, '.deploy-version'), `${deployed}\n`);

  const calls = [];
  const logs = [];
  let head = OLD;
  const run = (command, args, options = {}) => {
    const line = `${command} ${args.join(' ')}`;
    calls.push(line);
    if (failCommand && line.startsWith(failCommand)) throw new Error(`${line} failed`);
    if (line === 'git rev-parse HEAD') return head;
    if (line === 'git rev-parse origin/main') return NEW;
    if (line === 'git status --porcelain') return dirty;
    if (line.startsWith('git merge')) head = NEW;
    if (line === 'git diff --name-only') return '';
    if (line === 'npm run build' && options.cwd.endsWith('client')) {
      write(repo('client', '.next', 'BUILD_ID'), 'build-1');
      write(repo('client', '.next', 'cache', 'big.bin'), 'cache');
    }
    return '';
  };
  const dependencies = {
    run,
    isHealthy: async (url) => healthy(url, read(path.join(config.targetDir, 'server', 'server.js'))),
    sleep: async () => {},
    log: (message) => logs.push(message),
    ciStatus: async (_config, sha) => { assert.equal(sha, NEW); return ci(); },
  };
  return { config, calls, dependencies, root, logs };
}

const live = (config, ...parts) => path.join(config.targetDir, ...parts);
const siblings = (root, marker) => fs.readdirSync(root).filter((name) => name.includes(marker));

test('a healthy release replaces the live directory and keeps the live .env', async (t) => {
  const { deploy } = await load('pm2-auto-deploy.mjs');
  const { config, calls, dependencies, root } = sandbox(t);

  assert.equal(await deploy(config, dependencies), 'deployed');

  assert.equal(read(live(config, 'server', 'server.js')), 'new server');
  assert.equal(read(live(config, 'server', '.env')), 'SECRET=live');
  assert.equal(read(live(config, '.deploy-version')).trim(), NEW);
  assert.ok(fs.existsSync(live(config, 'client', '.next', 'BUILD_ID')));
  assert.ok(fs.existsSync(live(config, 'client', 'node_modules', 'next.js')));
  assert.ok(fs.existsSync(live(config, 'client', 'public', 'a.txt')));
  assert.ok(fs.existsSync(live(config, 'client', 'next.config.js')));
  assert.ok(!fs.existsSync(live(config, 'client', '.next', 'cache')), 'build cache is not shipped');
  assert.ok(!fs.existsSync(live(config, 'client', 'app')), 'sources are not shipped');
  assert.equal(siblings(root, '.backup-').length, 1);
  assert.ok(calls.includes('pm2 restart tarawing-server'));
  assert.ok(calls.includes('pm2 restart tarawing-client'));
});

test('a commit CI passed is built without running its tests again', async (t) => {
  const { deploy } = await load('pm2-auto-deploy.mjs');
  const { config, calls, dependencies } = sandbox(t);

  assert.equal(await deploy(config, dependencies), 'deployed');

  assert.ok(!calls.includes('npm test'));
  assert.equal(calls.filter((line) => line === 'npm run build').length, 2);
});

test('without the CI check, tests run first and a failure leaves the live site untouched', async (t) => {
  const { deploy } = await load('pm2-auto-deploy.mjs');
  for (const override of [{ force: true }, { requireCi: false }]) {
    const { config, calls, dependencies } = sandbox(t, { failCommand: 'npm test' });

    await assert.rejects(deploy({ ...config, ...override }, dependencies), /npm test failed/);

    assert.equal(read(live(config, 'server', 'server.js')), 'old server');
    assert.ok(!calls.some((line) => line.startsWith('pm2') || line === 'npm run build'));
  }
});

test('nothing is built or released until CI has passed the commit', async (t) => {
  const { deploy } = await load('pm2-auto-deploy.mjs');
  let answer = 'pending';
  const { config, calls, dependencies, logs } = sandbox(t, {
    ci: () => { if (answer === 'offline') throw new Error('fetch failed'); return answer; },
  });

  for (const state of ['pending', 'pending', 'failed', 'offline']) {
    answer = state;
    assert.equal(await deploy(config, dependencies), 'waiting-for-ci', state);
  }
  assert.ok(!calls.some((line) => /^(npm|pm2|git merge)/.test(line)));
  assert.equal(read(live(config, 'server', 'server.js')), 'old server');
  assert.equal(logs.length, 3, 'a repeated answer is logged once');
  assert.match(logs[2], /unknown \(fetch failed\)/);

  // A re-run that passes releases the same commit: nothing was marked as failed.
  answer = 'passed';
  assert.equal(await deploy(config, dependencies), 'deployed');
  assert.equal(read(live(config, 'server', 'server.js')), 'new server');
});

test('the CI check can be overridden by hand', async (t) => {
  const { deploy } = await load('pm2-auto-deploy.mjs');
  for (const override of [{ force: true }, { requireCi: false }]) {
    const { config, dependencies } = sandbox(t, { ci: () => 'failed' });
    assert.equal(await deploy({ ...config, ...override }, dependencies), 'deployed');
  }
});

test('only a completed, successful run of that commit counts as passed', async () => {
  const { ciStatus } = await load('pm2-auto-deploy.mjs');
  const config = { ciRepo: 'o/r', ciWorkflow: 'ci.yml', branch: 'main' };
  const answer = (runs, ok = true) => async (url) => {
    assert.match(url, new RegExp(`/repos/o/r/actions/workflows/ci.yml/runs\\?head_sha=${NEW}&branch=main&event=push`));
    return { ok, status: ok ? 200 : 403, json: async () => ({ workflow_runs: runs }) };
  };
  const entry = (run_number, status, conclusion, head_sha = NEW) => ({ run_number, status, conclusion, head_sha });

  assert.equal(await ciStatus(config, NEW, answer([])), 'pending');
  assert.equal(await ciStatus(config, NEW, answer([entry(1, 'in_progress', null)])), 'pending');
  assert.equal(await ciStatus(config, NEW, answer([entry(1, 'completed', 'success', OLD)])), 'pending');
  assert.equal(await ciStatus(config, NEW, answer([entry(1, 'completed', 'success')])), 'passed');
  for (const conclusion of ['failure', 'cancelled', 'timed_out', 'skipped']) {
    assert.equal(await ciStatus(config, NEW, answer([entry(1, 'completed', conclusion)])), 'failed');
  }
  assert.equal(await ciStatus(config, NEW, answer([entry(1, 'completed', 'success'), entry(2, 'completed', 'failure')])), 'failed');
  await assert.rejects(ciStatus(config, NEW, answer([], false)), /403/);
});

test('an unhealthy release is rolled back and the old version restarted', async (t) => {
  const { deploy } = await load('pm2-auto-deploy.mjs');
  const { config, calls, dependencies, root } = sandbox(t, {
    healthy: (_url, serverSource) => serverSource === 'old server',
  });

  await assert.rejects(deploy(config, dependencies), /Health check failed/);

  assert.equal(read(live(config, 'server', 'server.js')), 'old server');
  assert.equal(read(live(config, '.deploy-version')).trim(), OLD);
  assert.deepEqual(siblings(root, '.release-'), []);
  assert.equal(calls.filter((line) => line === 'pm2 restart tarawing-server').length, 2);
});

test('a commit that failed is not retried every run unless forced', async (t) => {
  const { deploy } = await load('pm2-auto-deploy.mjs');
  const { config, calls, dependencies } = sandbox(t, { healthy: () => false });
  await assert.rejects(deploy(config, dependencies));
  calls.length = 0;

  assert.equal(await deploy(config, dependencies), 'skipped-failed');
  assert.ok(!calls.some((line) => line.startsWith('npm') || line.startsWith('pm2')));

  await assert.rejects(deploy({ ...config, force: true }, dependencies));
});

test('does nothing when the live version is already current', async (t) => {
  const { deploy } = await load('pm2-auto-deploy.mjs');
  const { config, calls, dependencies } = sandbox(t, { deployed: NEW });
  dependencies.run('git', ['merge']);
  calls.length = 0;

  assert.equal(await deploy(config, dependencies), 'current');
  assert.ok(!calls.some((line) => line.startsWith('npm') || line.startsWith('pm2')));
});

test('refuses to deploy over local changes in the build repository', async (t) => {
  const { deploy } = await load('pm2-auto-deploy.mjs');
  const { config, dependencies } = sandbox(t, { dirty: ' M server/server.js' });

  await assert.rejects(deploy(config, dependencies), /local changes/);
  assert.equal(read(live(config, 'server', 'server.js')), 'old server');
});

test('refuses to release when the live .env is missing', async (t) => {
  const { deploy } = await load('pm2-auto-deploy.mjs');
  const { config, calls, dependencies } = sandbox(t);
  fs.rmSync(live(config, 'server', '.env'));

  await assert.rejects(deploy(config, dependencies), /\.env/);
  assert.ok(!calls.some((line) => line.startsWith('pm2')));
});

test('installing the cron job keeps every other job and replaces only its own', async () => {
  const { mergeCrontab, buildCronLine } = await load('install-pm2-auto-deploy.mjs');
  const line = buildCronLine({
    repoDir: '/var/www/tarawing-auto', targetDir: '/var/www/tarawing', branch: 'main',
    nodePath: '/usr/bin/node', logPath: '/home/u/.pm2/logs/tarawing-auto-deploy.log', intervalMinutes: 2,
  });
  const existing = [
    '# my jobs',
    '*/2 * * * * cd /var/www/tianyan-auto && deploy # tianyan-auto-deploy',
    '*/9 * * * * old-tarawing-line # tarawing-auto-deploy',
    '',
  ].join('\n');

  const merged = mergeCrontab(existing, line);

  assert.deepEqual(merged.trimEnd().split('\n'), [
    '# my jobs',
    '*/2 * * * * cd /var/www/tianyan-auto && deploy # tianyan-auto-deploy',
    line,
  ]);
  assert.ok(merged.endsWith('\n'));
  assert.match(line, /^\*\/2 \* \* \* \* cd \/var\/www\/tarawing-auto && .*pm2-auto-deploy\.mjs >> .* # tarawing-auto-deploy$/);
  assert.equal(mergeCrontab(merged, line), merged, 'installing twice changes nothing');
});
