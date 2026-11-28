#!/usr/bin/env node
// Run by cron on the server: when origin/main moves, test and build it in a
// separate repository, swap it into place, restart PM2 and roll back if the
// health checks fail. See docs/AUTO-DEPLOY.md.

import { spawnSync } from 'node:child_process';
import {
  cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync,
} from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** What `next start` needs at runtime; sources stay in the build repository. */
const CLIENT_RELEASE_ENTRIES = [
  '.next', 'node_modules', 'public', 'next.config.js', 'package.json', 'package-lock.json',
];
/** Files `next build` may rewrite; restored so they never block the next pull. */
const GENERATED_FILES = ['client/next-env.d.ts', 'client/tsconfig.json'];

function readTrimmed(file) {
  return existsSync(file) ? readFileSync(file, 'utf8').trim() : '';
}

const stamp = () => new Date().toISOString().replace(/\D/g, '');

function installDependencies(config, run, packageName, previousHead, nextHead) {
  const cwd = join(config.repoDir, packageName);
  const lockChanged = previousHead !== nextHead && run(
    'git', ['diff', '--name-only', previousHead, nextHead, '--', `${packageName}/package-lock.json`],
    { cwd: config.repoDir, capture: true },
  ) !== '';
  // `npm ci` fails on an out-of-sync lockfile instead of editing it on the server.
  if (lockChanged || !existsSync(join(cwd, 'node_modules'))) run('npm', ['ci'], { cwd });
}

function build(config, run, previousHead, nextHead) {
  for (const name of ['server', 'client']) installDependencies(config, run, name, previousHead, nextHead);
  const server = join(config.repoDir, 'server');
  const client = join(config.repoDir, 'client');
  run('npm', ['test'], { cwd: server });
  run('npm', ['run', 'build'], { cwd: server });
  run('npm', ['test'], { cwd: client });
  run('npm', ['run', 'build'], { cwd: client });
}

const isEnvFile = (name) => name.startsWith('.env') && name !== '.env.example';

function createRelease(config, nextHead) {
  const liveEnv = join(config.targetDir, 'server', '.env');
  if (!existsSync(liveEnv)) throw new Error(`Live environment file is missing: ${liveEnv}`);

  const releaseDir = `${config.targetDir}.release-${nextHead.slice(0, 12)}-${stamp()}`;
  const repo = (...parts) => join(config.repoDir, ...parts);
  const release = (...parts) => join(releaseDir, ...parts);
  const copy = (from, to, filter) => cpSync(from, to, {
    recursive: true, verbatimSymlinks: true, filter,
  });

  mkdirSync(release('client'), { recursive: true });
  copy(repo('server'), release('server'), (source) => !isEnvFile(basename(source)));
  const buildCache = repo('client', '.next', 'cache');
  for (const entry of CLIENT_RELEASE_ENTRIES) {
    if (!existsSync(repo('client', entry))) continue;
    copy(repo('client', entry), release('client', entry), (source) => resolve(source) !== resolve(buildCache));
  }

  // Environment files belong to the server and are only ever copied forward.
  cpSync(liveEnv, release('server', '.env'));
  const liveClient = join(config.targetDir, 'client');
  if (existsSync(liveClient)) {
    for (const name of readdirSync(liveClient).filter(isEnvFile)) {
      cpSync(join(liveClient, name), release('client', name));
    }
  }

  for (const required of [['server', 'server.js'], ['client', '.next', 'BUILD_ID']]) {
    if (!existsSync(release(...required))) {
      rmSync(releaseDir, { recursive: true, force: true });
      throw new Error(`Release is incomplete: ${required.join('/')} is missing.`);
    }
  }
  return releaseDir;
}

async function restartAndCheck(config, { run, isHealthy, sleep }) {
  // No --update-env: the apps must not inherit cron's environment.
  for (const app of config.pm2Apps) run('pm2', ['restart', app]);
  for (const url of config.healthUrls) {
    let healthy = false;
    for (let attempt = 0; attempt < config.healthAttempts && !healthy; attempt += 1) {
      healthy = await isHealthy(url);
      if (!healthy) await sleep(1000);
    }
    if (!healthy) throw new Error(`Health check failed: ${url}`);
  }
}

function pruneBackups(config) {
  const parent = dirname(config.targetDir);
  const prefix = `${basename(config.targetDir)}.backup-`;
  // Names end in a timestamp, so name order is age order.
  const backups = readdirSync(parent).filter((name) => name.startsWith(prefix)).sort().reverse();
  for (const name of backups.slice(config.backupKeep)) {
    rmSync(join(parent, name), { recursive: true, force: true });
  }
}

/** Swaps the release in; on any failure afterwards the previous directory returns. */
async function activate(config, dependencies, releaseDir, nextHead) {
  const backupDir = `${config.targetDir}.backup-${stamp()}`;
  renameSync(config.targetDir, backupDir);
  try {
    renameSync(releaseDir, config.targetDir);
    writeFileSync(join(config.targetDir, '.deploy-version'), `${nextHead}\n`);
    await restartAndCheck(config, dependencies);
  } catch (error) {
    dependencies.log(`Release failed, rolling back: ${error.message}`);
    if (existsSync(config.targetDir)) renameSync(config.targetDir, releaseDir);
    renameSync(backupDir, config.targetDir);
    rmSync(releaseDir, { recursive: true, force: true });
    await restartAndCheck(config, dependencies)
      .catch((rollbackError) => dependencies.log(`Rollback is unhealthy too: ${rollbackError.message}`));
    throw error;
  }
  return backupDir;
}

/** Resolves 'deployed', 'current' or 'skipped-failed'; rejects when a deploy fails. */
export async function deploy(config, dependencies) {
  const { run, log } = dependencies;
  const git = (args, options) => run('git', args, { cwd: config.repoDir, ...options });
  if (!existsSync(join(config.repoDir, '.git'))) {
    mkdirSync(dirname(config.repoDir), { recursive: true });
    run('git', ['clone', '--branch', config.branch, '--single-branch', config.repoUrl, config.repoDir]);
  }

  const previousHead = git(['rev-parse', 'HEAD'], { capture: true });
  git(['fetch', '--quiet', 'origin', config.branch]);
  const nextHead = git(['rev-parse', `origin/${config.branch}`], { capture: true });
  const failedFile = `${config.targetDir}.failed-version`;

  if (readTrimmed(join(config.targetDir, '.deploy-version')) === nextHead) return 'current';
  // Without this, a broken commit would rebuild and restart on every run.
  if (!config.force && readTrimmed(failedFile) === nextHead) return 'skipped-failed';

  log(`Deploying ${nextHead.slice(0, 12)}.`);
  git(['checkout', '--', ...GENERATED_FILES]);
  const dirty = git(['status', '--porcelain'], { capture: true });
  if (dirty) throw new Error(`The build repository has local changes:\n${dirty}`);
  if (previousHead !== nextHead) git(['merge', '--ff-only', `origin/${config.branch}`]);

  try {
    build(config, run, previousHead, nextHead);
    const releaseDir = createRelease(config, nextHead);
    const backupDir = await activate(config, dependencies, releaseDir, nextHead);
    rmSync(failedFile, { force: true });
    pruneBackups(config);
    log(`Deployed ${nextHead.slice(0, 12)}. Previous release: ${backupDir}`);
    return 'deployed';
  } catch (error) {
    writeFileSync(failedFile, `${nextHead}\n`);
    throw error;
  }
}

function configFromEnv(env) {
  const list = (value) => value.split(/\s+/).filter(Boolean);
  return {
    repoUrl: env.DEPLOY_REPO_URL || 'https://github.com/tianyanzong/tarawing.git',
    repoDir: resolve(env.DEPLOY_REPO_DIR || '/var/www/tarawing-auto'),
    targetDir: resolve(env.DEPLOY_TARGET_DIR || '/var/www/tarawing'),
    branch: env.DEPLOY_BRANCH || 'main',
    pm2Apps: list(env.PM2_APPS || 'tarawing-server tarawing-client'),
    healthUrls: list(env.DEPLOY_HEALTH_URLS
      || 'http://127.0.0.1:3301/api/health http://127.0.0.1:3300/ http://127.0.0.1:3300/api/health'),
    healthAttempts: Number(env.DEPLOY_HEALTH_ATTEMPTS || 60),
    backupKeep: Math.max(2, Number(env.DEPLOY_BACKUP_KEEP || 5)),
    force: env.DEPLOY_FORCE === 'true',
  };
}

function runCommand(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: options.cwd,
    encoding: 'utf8',
    stdio: options.capture ? 'pipe' : 'inherit',
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    const detail = options.capture ? `: ${result.stderr?.trim()}` : '';
    throw new Error(`${command} ${args.join(' ')} failed with exit ${result.status}${detail}`);
  }
  return options.capture ? result.stdout.trim() : '';
}

async function isHealthy(url) {
  try {
    return (await fetch(url, { signal: AbortSignal.timeout(5000) })).ok;
  } catch {
    return false;
  }
}

function processIsAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/** Returns false while an earlier run is still working. */
function acquireLock(lockFile) {
  const owner = Number(readTrimmed(lockFile));
  if (owner > 0 && processIsAlive(owner)) return false;
  rmSync(lockFile, { force: true });
  writeFileSync(lockFile, `${process.pid}\n`, { flag: 'wx', mode: 0o600 });
  return true;
}

async function main() {
  const lockFile = process.env.DEPLOY_LOCK_FILE || '/tmp/tarawing-auto-deploy.lock';
  if (!acquireLock(lockFile)) return;
  const log = (message) => console.log(`[${new Date().toISOString()}] ${message}`);
  try {
    await deploy(configFromEnv(process.env), {
      run: runCommand,
      isHealthy,
      sleep: (ms) => new Promise((done) => setTimeout(done, ms)),
      log,
    });
  } catch (error) {
    log(`Deployment failed: ${error.stack || error}`);
    process.exitCode = 1;
  } finally {
    rmSync(lockFile, { force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
