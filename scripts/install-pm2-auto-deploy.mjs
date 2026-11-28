#!/usr/bin/env node
// One-time server setup: adds the cron job that runs pm2-auto-deploy.mjs.

import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const MARKER = '# tarawing-auto-deploy';

export function buildCronLine({ repoDir, targetDir, branch, nodePath, logPath, intervalMinutes }) {
  return [
    `*/${intervalMinutes} * * * *`,
    `cd ${repoDir} &&`,
    '/usr/bin/env PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin',
    `DEPLOY_REPO_DIR=${repoDir}`,
    `DEPLOY_TARGET_DIR=${targetDir}`,
    `DEPLOY_BRANCH=${branch}`,
    `${nodePath} ${repoDir}/scripts/pm2-auto-deploy.mjs`,
    `>> ${logPath} 2>&1`,
    MARKER,
  ].join(' ');
}

/** Replaces only this project's line; every other line is kept as it was. */
export function mergeCrontab(existing, line) {
  const kept = existing.split(/\r?\n/).filter((entry) => !entry.endsWith(MARKER));
  while (kept.length && kept[kept.length - 1] === '') kept.pop();
  return `${[...kept, line].join('\n')}\n`;
}

function readCrontab() {
  const result = spawnSync('crontab', ['-l'], { encoding: 'utf8' });
  if (result.status === 0) return result.stdout;
  // Any other failure must not be mistaken for "empty", which would erase jobs.
  if (/no crontab for/i.test(result.stderr || '')) return '';
  throw new Error(`Could not read the crontab: ${result.stderr || result.error}`);
}

function main() {
  const repoDir = resolve(process.env.DEPLOY_REPO_DIR || '/var/www/tarawing-auto');
  const logPath = process.env.DEPLOY_LOG_FILE || join(homedir(), '.pm2', 'logs', 'tarawing-auto-deploy.log');
  const line = buildCronLine({
    repoDir,
    targetDir: resolve(process.env.DEPLOY_TARGET_DIR || '/var/www/tarawing'),
    branch: process.env.DEPLOY_BRANCH || 'main',
    nodePath: process.execPath,
    logPath,
    intervalMinutes: Math.max(1, Number(process.env.DEPLOY_INTERVAL_MINUTES || 2)),
  });

  mkdirSync(dirname(logPath), { recursive: true });
  const existing = readCrontab();
  const backup = join(homedir(), `crontab.backup-${new Date().toISOString().replace(/\D/g, '')}`);
  writeFileSync(backup, existing, { mode: 0o600 });
  const next = join(tmpdir(), `tarawing-cron-${process.pid}`);
  writeFileSync(next, mergeCrontab(existing, line), { mode: 0o600 });
  try {
    const result = spawnSync('crontab', [next], { stdio: 'inherit' });
    if (result.status !== 0) throw new Error('Could not install the crontab.');
  } finally {
    rmSync(next, { force: true });
  }
  console.log(`Installed. Previous crontab saved to ${backup}\nLog: ${logPath}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
